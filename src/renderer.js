const input = document.getElementById("word");
const resultEl = document.getElementById("result");
const hintEl = document.getElementById("hint");
const suggestEl = document.getElementById("suggest");
const pinBtn = document.getElementById("pin");
const closeBtn = document.getElementById("close");
const themeBtn = document.getElementById("theme");

const artClass = { m: "art-m", f: "art-f", n: "art-n" };
const caseClass = { Nom: "case-nom", Akk: "case-akk", Dat: "case-dat", "Akk+Dat": "case-ad" };

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

// The word to fill the input with when a suggestion is accepted.
function entryWord(e) {
  return e.type === "verb" ? e.infinitive : e.noun;
}

// Compact inline label for suggestion / prefix list + "Meintest du" hint.
function renderInline(e) {
  if (e.type === "verb") {
    return `<span class="verb">${escapeHtml(e.infinitive)}</span> <span class="badge ${caseClass[e.case]}">${e.case}</span>`;
  }
  return `<span class="${artClass[e.gender]}">${e.article}</span> <span class="noun">${escapeHtml(e.noun)}</span>`;
}

// Full result card.
function renderCard(e) {
  if (e.type === "verb") {
    const p = e.praesens;
    const perfAux = e.aux === "sein" ? "ist" : "hat";
    const row = (label, form) => `<span class="pl">${label}</span><span class="pf">${escapeHtml(form || "–")}</span>`;
    return `
      <div class="verb-head">
        <span class="verb">${escapeHtml(e.infinitive)}</span>
        <span class="badge ${caseClass[e.case]}">${e.case}</span>
      </div>
      <div class="perfekt">Perfekt: ${perfAux} ${escapeHtml(e.partizip || "")}</div>
      <div class="praesens">
        ${row("ich", p.ich)}${row("du", p.du)}${row("er/sie/es", p.er)}
        ${row("wir", p.wir)}${row("sie/Sie", p.sie)}
      </div>`;
  }
  let html = `<span class="${artClass[e.gender]}">${e.article}</span> <span class="noun">${escapeHtml(e.noun)}</span>`;
  if (e.plural) {
    html += `<div class="plural">Plural: <span class="art-f">die</span> ${escapeHtml(e.plural)}</div>`;
  }
  return html;
}

function clear() {
  resultEl.innerHTML = "";
  hintEl.innerHTML = "";
  suggestEl.innerHTML = "";
}

function accept(noun) {
  input.value = noun;
  run();
  input.focus();
}

let selIndex = -1;

function render(data) {
  clear();
  selIndex = -1;

  if (data.match) {
    resultEl.innerHTML = renderCard(data.match);
  } else if (data.suggestions.length) {
    const s = data.suggestions[0];
    resultEl.innerHTML = `<span class="unknown">?</span>`;
    hintEl.innerHTML = `Meintest du <span class="did">${renderInline(s)}</span>?`;
    hintEl.querySelector(".did").onclick = () => accept(entryWord(s));
  } else {
    resultEl.innerHTML = `<span class="unknown">?</span>`;
  }

  // Prefix autocomplete dropdown
  for (const e of data.prefix) {
    const li = document.createElement("li");
    li.innerHTML = renderInline(e);
    li.onclick = () => accept(entryWord(e));
    suggestEl.appendChild(li);
  }
}

async function run() {
  const w = input.value.trim();
  if (!w) return clear();
  const data = await window.api.lookup(w);
  render(data);
}

let t = null;
input.addEventListener("input", () => {
  clearTimeout(t);
  t = setTimeout(run, 90);
});

// Keyboard nav over suggestions
input.addEventListener("keydown", (ev) => {
  const items = [...suggestEl.querySelectorAll("li")];
  if (ev.key === "ArrowDown" && items.length) {
    ev.preventDefault();
    selIndex = Math.min(selIndex + 1, items.length - 1);
  } else if (ev.key === "ArrowUp" && items.length) {
    ev.preventDefault();
    selIndex = Math.max(selIndex - 1, 0);
  } else if ((ev.key === "Enter" || ev.key === "Tab") && selIndex >= 0 && items[selIndex]) {
    ev.preventDefault();
    items[selIndex].click();
    return;
  } else if (ev.key === "Escape") {
    input.value = "";
    clear();
    return;
  } else {
    return;
  }
  items.forEach((li, i) => li.classList.toggle("sel", i === selIndex));
});

let pinned = true;
pinBtn.classList.add("active");
pinBtn.onclick = () => {
  pinned = !pinned;
  pinBtn.classList.toggle("active", pinned);
  window.api.togglePin(pinned);
};

closeBtn.onclick = () => window.api.close();

// Theme toggle, persisted to localStorage. The inline script in index.html
// paints dark early (html.preload-dark) to avoid a flash; once we're live we
// drop that class and let body.dark be the single source of truth.
function applyTheme(dark) {
  document.documentElement.classList.remove("preload-dark");
  document.body.classList.toggle("dark", dark);
  themeBtn.textContent = dark ? "☀️" : "🌙";
  themeBtn.title = dark ? "Light theme" : "Dark theme";
}
let dark = localStorage.getItem("theme") === "dark";
applyTheme(dark);
themeBtn.onclick = () => {
  dark = !dark;
  localStorage.setItem("theme", dark ? "dark" : "light");
  applyTheme(dark);
};

input.focus();
