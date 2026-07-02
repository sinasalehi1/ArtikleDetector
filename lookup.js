const fs = require("fs");
const path = require("path");

let nouns = null; // Map<key, {noun, genus, plural}>
let verbs = null; // Map<key, {infinitive, case, aux, partizip, ich, du, er}>
let keys = null;  // combined sorted keys for prefix/fuzzy
let loose = null; // Map<flattenedKey, Set<key>> — for dropped-umlaut typing

const ARTICLE = { m: "der", f: "die", n: "das" };

// Resolve a data file in dev (data/) and packaged (resources/) alike.
function dataPath(file) {
  const candidates = [
    path.join(__dirname, "data", file),
    process.resourcesPath ? path.join(process.resourcesPath, "data", file) : null,
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return candidates[0];
}

// German-aware normalization: lowercase, trim, unify umlaut spellings.
// This is the "correct" fold — how Germans actually write umlauts on an
// ASCII keyboard (ä→ae, ü→ue …), so "Buero" finds "Büro".
function norm(s) {
  return (s || "")
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
}

// Lazy fold: umlauts collapse to their base letter (ä→a, ü→u …). This is what
// learners type when they just drop the dots — "buro" for "Büro", "madchen"
// for "Mädchen". Run it on both the query and the base form so they meet.
function flatten(s) {
  return (s || "")
    .trim()
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss");
}

function load() {
  if (nouns) return;
  nouns = new Map();
  verbs = new Map();

  // Nouns: lemma,genus,plural
  for (const line of fs.readFileSync(dataPath("german-nouns.csv"), "utf8").split(/\r?\n/).slice(1)) {
    if (!line) continue;
    const p = line.split(",");
    if (p.length < 2 || !ARTICLE[p[1]]) continue;
    const k = norm(p[0]);
    if (!nouns.has(k)) nouns.set(k, { noun: p[0], genus: p[1], plural: p[2] || "" });
  }

  // Verbs: infinitive,case,aux,partizip,ich,du,er
  for (const line of fs.readFileSync(dataPath("german-verbs.csv"), "utf8").split(/\r?\n/).slice(1)) {
    if (!line) continue;
    const p = line.split(",");
    if (p.length < 7) continue;
    const k = norm(p[0]);
    if (!verbs.has(k)) verbs.set(k, {
      infinitive: p[0], case: p[1], aux: p[2], partizip: p[3], ich: p[4], du: p[5], er: p[6],
    });
  }

  keys = Array.from(new Set([...nouns.keys(), ...verbs.keys()])).sort();

  // Flattened index, built from the original spelling so the umlaut survives
  // into the base form. Only words that actually contain an umlaut are worth
  // indexing — everything else is already reachable by exact/fuzzy match.
  loose = new Map();
  const addLoose = (word, key) => {
    const f = flatten(word);
    if (f === norm(word)) return; // no umlaut → nothing gained
    if (!loose.has(f)) loose.set(f, new Set());
    loose.get(f).add(key);
  };
  for (const [k, v] of nouns) addLoose(v.noun, k);
  for (const [k, v] of verbs) addLoose(v.infinitive, k);
}

function nounEntry(k) {
  const e = nouns.get(k);
  if (!e) return null;
  return { type: "noun", noun: e.noun, gender: e.genus, article: ARTICLE[e.genus], plural: e.plural || "" };
}

function verbEntry(k) {
  const e = verbs.get(k);
  if (!e) return null;
  const inf = e.infinitive;
  return {
    type: "verb",
    infinitive: inf,
    case: e.case,
    aux: e.aux,
    partizip: e.partizip,
    praesens: { ich: e.ich, du: e.du, er: e.er, wir: inf, sie: inf },
  };
}

// Resolve a key to a display entry for suggestion/prefix lists.
function resolve(k, preferVerb) {
  if (preferVerb) return verbEntry(k) || nounEntry(k);
  return nounEntry(k) || verbEntry(k);
}

// Iterative Levenshtein, bail out once min row exceeds max.
function editDistance(a, b, max) {
  const al = a.length, bl = b.length;
  if (Math.abs(al - bl) > max) return max + 1;
  let prev = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    let cur = [i];
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[bl];
}

// Prefix autocomplete via binary search on sorted combined keys.
function prefixMatches(pfx, limit) {
  const out = [];
  let lo = 0, hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid] < pfx) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < keys.length && out.length < limit; i++) {
    if (!keys[i].startsWith(pfx)) break;
    if (keys[i] === pfx) continue;
    out.push(resolve(keys[i]));
  }
  return out;
}

// Fuzzy candidates within edit distance <= 2, near the word's length.
function fuzzyMatches(k, limit) {
  const max = k.length <= 4 ? 1 : 2;
  const scored = [];
  for (const key of keys) {
    if (Math.abs(key.length - k.length) > max) continue;
    const d = editDistance(k, key, max);
    if (d <= max) scored.push([d, key]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].length - b[1].length);
  return scored.slice(0, limit).map(([, key]) => resolve(key));
}

// Main API. Returns { match, suggestions, prefix }.
// `match` is a noun OR verb entry (tagged by .type).
function lookup(word) {
  load();
  const raw = (word || "").trim();
  const k = norm(raw);
  if (!k) return { match: null, suggestions: [], prefix: [] };

  const n = nounEntry(k);
  const v = verbEntry(k);
  // German nouns are capitalized, verb infinitives lowercase — use as tiebreaker.
  const capitalized = raw[0] === raw[0].toUpperCase() && raw[0] !== raw[0].toLowerCase();
  let match = null;
  if (n && v) match = capitalized ? n : v;
  else match = n || v;

  // No exact hit? Before falling back to fuzzy, try the flattened index — this
  // catches the common "dropped the umlaut" case (buro → das Büro) and we can
  // correct it with confidence rather than guessing.
  let suggestions = [];
  if (!match) {
    const hits = loose.get(flatten(raw));
    if (hits && hits.size) {
      const [first, ...rest] = hits;
      match = resolve(first, !capitalized);
      suggestions = rest.map((key) => resolve(key, !capitalized));
    }
  }

  // Still nothing solid — offer the closest typos.
  if (!match) suggestions = fuzzyMatches(k, 3);

  const prefix = prefixMatches(k, 6);
  return { match, suggestions, prefix };
}

module.exports = { lookup, load };
