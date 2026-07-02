# der·die·das

A tiny always-on-top sticky note that tells you the gender of a German noun the moment you type it. `der`, `die`, or `das`, with no tab-switching, no dictionary site, and no ads. It sits in the corner of your screen while you write and gets out of the way when you don't need it.

It also does verbs (Präsens conjugation, Perfekt auxiliary, case government), because once you're learning German you end up wanting both.

![the note](src/icon.png)

## Why this exists

I got tired of alt-tabbing to a dictionary every time I wasn't sure whether it was *der* or *das Regal*. Half the time I knew the word perfectly well and just couldn't remember the article, which is the one part of a German noun you can't guess reliably. So this is deliberately small: one input box, one answer, always within reach. Think of it as a Post-it note that happens to know 100k+ words.

## Features

- **Instant article lookup.** Start typing a noun and the article appears, colour-coded: blue for *der*, pink for *die*, green for *das*. Plurals are shown too.
- **Verbs, not just nouns.** Type an infinitive and you get the present-tense conjugation, the Perfekt auxiliary (`hat`/`ist` + Partizip), and which case the verb takes.
- **Forgot the umlaut? It still works.** Type `buro` and it'll correct you to **das Büro**; `madchen` → **das Mädchen**, `tur` → **die Tür**. Dropping the dots is the single most common thing you do on an English keyboard, so the lookup treats `ü` and `u` as the same letter when it has to.
- **Typo tolerance.** If you fat-finger a word, it suggests the closest matches ("Meintest du…?") within a couple of edits.
- **Prefix autocomplete.** A short list of matching words drops down as you type; click one or arrow-key down and hit Enter.
- **Light and dark themes.** Toggles with the 🌙/☀️ button and remembers your choice.
- **Stays where you put it.** Pin it on top, drag it by the title bar, resize it, and the position and size are remembered between launches.
- **Lives in the tray.** Closing the note just hides it. Click the tray icon or press **Ctrl+Alt+D** to bring it back.

## Getting started

You'll need [Node.js](https://nodejs.org/) (which comes with npm).

```bash
npm install
npm start
```

That launches the note in development mode. It'll pop up in the top-left-ish and you can drag it wherever suits you.

## Building a Windows app

```bash
npm run dist
```

This uses [electron-builder](https://www.electron.build/) to produce both a portable `.exe` and an NSIS installer under `dist/`. The word lists ship alongside the binary as extra resources, so the packaged app doesn't need anything else installed.

## Using it

| Action | How |
| --- | --- |
| Look up a word | Just type it |
| Accept a suggestion | Click it, or ↑/↓ then **Enter** / **Tab** |
| Clear the input | **Esc** |
| Toggle theme | 🌙 / ☀️ button |
| Pin / unpin on top | 📌 button |
| Hide the note | ✕ button (it goes to the tray, it doesn't quit) |
| Show it again | Tray icon, or **Ctrl+Alt+D** from anywhere |
| Quit for real | Right-click the tray icon → Quit |

Nouns are capitalised in German and verb infinitives aren't, so if a word happens to exist as both, the note uses your capitalisation as the tie-breaker. Type `Essen` for **das Essen**, `essen` for the verb.

## How the lookup works

Nothing clever, just fast. On startup the two CSV files are read into a pair of maps keyed by a normalised form of each word. "Normalised" here means lowercased and with umlauts written out the way Germans type them on an ASCII keyboard (`ä → ae`, `ß → ss`, and so on), so `Buero` finds `Büro` for free.

Three things happen on every keystroke, in order of confidence:

1. **Exact match** against that normalised key.
2. **Flattened match.** A second index where umlauts collapse to their base letter (`ü → u`). This is what catches `buro → Büro`. It only indexes words that actually contain an umlaut, so it never gets in the way of ordinary words.
3. **Fuzzy match.** A bounded Levenshtein distance (≤2, or ≤1 for very short words) over the combined key list, used only when the first two come up empty, to power the "did you mean" hint.

Autocomplete is a binary search over the sorted key list for the prefix, so it stays instant even with a large dictionary.

## Project layout

```
main.js            Electron main process (window, tray, global shortcut, IPC)
preload.js         The thin, safe bridge exposed to the page (contextIsolation on)
lookup.js          All the dictionary logic; no Electron dependency, easy to test
src/
  index.html       The note's markup
  renderer.js      UI: input handling, rendering, theme + pin, keyboard nav
  style.css        The sticky-note look (paper texture, peel corner, theming)
  icon.png/.ico    App icon
data/
  german-nouns.csv lemma, gender (m/f/n), plural
  german-verbs.csv infinitive, case, auxiliary, Partizip, ich/du/er forms
```

`lookup.js` is intentionally free of any Electron imports. It's plain Node, so you can `require` it in a script or a test and exercise the whole matching pipeline without spinning up a window.

## A note on the data

The word lists are plain CSV with a header row. Nouns need at least a lemma and a gender (`m`, `f`, or `n`); the plural is optional. Verbs need all seven columns. Malformed or duplicate rows are skipped quietly on load rather than crashing the app, so you can extend or swap the lists without being precious about formatting. Drop a new CSV in `data/` with the same columns and you're done.

## License

MIT.
