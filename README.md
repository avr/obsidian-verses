# Obsidian Verses

Obsidian companion for Aaron’s FineNotes sermon-capture path ([avr/obsidian-verses](https://github.com/avr/obsidian-verses)):

**Insert scripture passage** → type a reference → fetch **ESV** (default: **whole chapter**) → cache Disciple’s Journal–style Markdown → write a **one-page LATB PDF of the cited verses** → FineNotes **Insert PDF / drop**.

Target: **2–3 rapid refs during a sermon** (~under 5 seconds per slide once Obsidian/notebook are open).

## Paths

| Artifact | Default path | Notes |
| --- | --- | --- |
| Chapter Markdown | `Bibles/ESV/{Book}/{Book} {chapter}.md` | e.g. `Bibles/ESV/Galatians/Galatians 2.md` — **Book** always from ESV `canonical`, never typed `gal` |
| PDF slide | `Attachments/VerseSlides/{Cited-slug}.pdf` | e.g. `Galatians-2-20.pdf` — **cited range only**, full book name |

Install folder (Obsidian): `.obsidian/plugins/obsidian-verses/` (matches plugin `id`).

## How a request works

1. Parse `John 3:16` / `Romans 8:1-4` / `romans 8 1 4` / `gal 2 20` / `Psalm 23` (spaces OK instead of `:`/`-`; aliases expand for cache lookup).
2. Resolve chapter text, in order: **memory** → existing **`Bibles/ESV/…/Book n.md`** → **ESV API** (`q=Book n` when “Fetch full chapter” is on).
3. Re-derive **book folder + PDF title** from ESV **`canonical`** (so `gal` never becomes a folder).
4. Extract the cited verse range for the PDF (whole chapter if you typed `Psalm 23`).
5. Build the PDF with **auto-fit** (expand short / shrink long; multi-page at min size if needed — no silent verse drop); write the chapter file if missing (governor: ≤500 verses / ≤½ book, LRU eviction).
6. Open PDF; notice shows ms + source (`memory` / `chapter` / `ESV`) and page count when &gt;1.

Same-chapter follow-ups skip the network once the chapter file (or memory) is warm — that is the pew win for 2–3 refs.

## Install on iPad

### Copy build

```bash
npm install && npm run build
```

Copy `main.js`, `manifest.json`, `styles.css` →  
`YourVault/.obsidian/plugins/obsidian-verses/` → sync → enable **Obsidian Verses** → Settings → **Set / replace** ESV key ([api.esv.org](https://api.esv.org), **per device**).

### BRAT

BRAT → Add beta plugin → `https://github.com/avr/obsidian-verses` → enable → set key.

If you previously installed under `bible-notes-scripture-insert`, remove that folder and use `obsidian-verses` so the plugin id matches.

## FineNotes pew tips

- Obsidian foreground; Auto-Lock **off** (FineNotes audio stops when Obsidian hides/locks).
- Pre-warm sermon chapters before service (one insert each).
- Short citations on the PDF; chapter text lives in Markdown for cross-refs.
- After insert: **Insert PDF → From vault**, or **drop** the PDF onto the open notebook. Commands **Copy last verse PDF path** / **Reveal last verse PDF** help on iPad.
- FineNotes 3.x **PDF tabs** (“Keep beside notebook”) and opt-in **Import PDF with notes space** (Room-for-notes paper) reduce layout friction *after* the PDF exists — there is still **no public URI/API** for another plugin to inject a PDF into the active notebook in one tap.
- Keep the Project Verse Slide Shortcut docs as fallback.

## Latency

| Path | Expected |
| --- | --- |
| PDF generate only | ~2–26 ms (local bench) |
| Warm: memory / chapter file / existing PDF | **&lt;1 s** |
| Cold: first chapter fetch + PDF + chapter write | **~1–4 s** (network) |
| Pew target | **&lt;5 s / slide** |

Full-chapter download costs about one API call (same as a short range). Cost is paid **once per chapter**; later verses in that chapter are local. Cap growth: ~500 verses total (~a dozen typical NT chapters) before LRU drops older chapter files — not a whole Bible dump.

## Settings

| Setting | Default |
| --- | --- |
| Secret id (Keychain) | `esv-api-key` (lowercase + dashes; falls back to plugin settings on mobile) |
| PDF folder | `Attachments/VerseSlides` |
| Chapter notes root | `Bibles/ESV` |
| Write chapter Markdown | on |
| Fetch full chapter | **on** |
| Open PDF after write | on |
| Memory cache | 24 |
| PDF auto-fit / font / title caps / layout / colors | on / serif / caps / biblical / warm paper |

## Develop

```bash
npm install
npm test
npm run build
npm run dev
```

## License / ESV

MIT plugin. ESV via Crossway free API: personal/non-commercial; attribution on every PDF and chapter note; local store ≤500 verses or ½ of any book. No API keys in git.
