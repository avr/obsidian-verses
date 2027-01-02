# Verse Slides

Obsidian companion for Aaron’s FineNotes sermon-capture path ([avr/obsidian-verses](https://github.com/avr/obsidian-verses)):

**Insert scripture** (⌘⇧V / Ctrl+Shift+V, ribbon, or Command Palette) → type a reference (or a **comma/semicolon list**) → fetch **ESV** (default: **whole chapter**) → cache **Local Bible Ref** chapter Markdown under `Bibles/ESV` → write **LATB PDF** slide(s) → FineNotes **Insert PDF / drop**. Multi-ref: **Separate** (one PDF per ref) or **All together** (one combined PDF). Optional dialog **Plan** (None, Navigators, F260 Foundations / NT / OT / OT+NT) and **Day** fill the reference list and **Plan day** after a day is picked. Plan day (freeform: `002`, `01-01`, `12-3`, …) → `{pdfFolder}/{Subfolder for plan days}/{day}.pdf`; blank Plan day keeps default citation naming in the PDF folder.

Plugin **id** (BRAT / install folder): `obsidian-verses`. User-facing name: **Verse Slides**.

Target: **2–3 rapid refs during a sermon** (~under 5 seconds per slide once Obsidian/notebook are open).

## Paths

| Artifact | Default path | Notes |
| --- | --- | --- |
| Chapter Markdown (Local Bible Ref) | `Bibles/ESV/{Book}/{Book} {chapter}.md` | `<sup>n</sup>` marks; e.g. `Bibles/ESV/Galatians/Galatians 2.md` — **Book** from ESV `canonical` |
| PDF slide | `Attachments/VerseSlides/{Cited-slug}.pdf` | e.g. `Galatians-2-20.pdf` — **cited range only**, full book name |

Install folder (Obsidian): `.obsidian/plugins/obsidian-verses/` (matches plugin `id`).

## How a request works

1. Parse `John 3:16` / `Romans 8:1-4` / `romans 8 1 4` / `gal 2 20` / `Psalm 23` / `Nahum 1-3` (same-book chapter range; hyphen / en / em dash), or a list `Nahum 1-3, Psalm 1, Matthew 1:1-17` (comma/semicolon separators only — `-` is never a list split; spaces OK instead of `:`/`-` for verses; aliases expand for cache lookup). The dialog starts blank for paste and sermons. **Plan** remembers the last choice; **Day** fills the reference and Plan day only after a reading is picked. Navigators uses month + reading 1–25 (today on the 1st–25th). F260 uses week 1–52 and reading 1–5 and does not guess today. F260 OT+NT uses the same week and reading: OT citations, then the NT chapter. Plan day is the Navigators reading number (`17`) or F260 `week-reading` (`12-3`).
2. Resolve chapter text, in order: **memory** → existing **`Bibles/ESV/…/Book n.md`** → **ESV API** (`q=Book n` when “Fetch full chapter” is on). Chapter ranges fetch each chapter, then flow into one slide body.
3. Re-derive **book folder + PDF title** from ESV **`canonical`** (so `gal` never becomes a folder). Chapter ranges keep one title (`Nahum 1-3`).
4. Extract the cited verse range for the PDF (whole chapter if you typed `Psalm 23`; whole span if you typed `Nahum 1-3`).
5. **Insert** creates the **LATB PDF** when missing, or writes a **new versioned file** (`Galatians-2-20-2.pdf`, then `-3`, …) when one already exists — prior FineNotes markup stays untouched. **Regenerate** (confirm) replaces the **original** unsuffixed PDF after slide-setting changes (including **Columns**). Multi-ref **Separate** writes one PDF per citation (`Nahum 1-3` → one continuous multi-page PDF titled `Nahum 1-3`, not three slides; long OT chapters may still multi-page); **All together** merges each citation’s pages into one file. Settings **font / layout / colors** always apply on multi-ref; dialog **Columns** overrides columns only. **PDF path:** citation slug under Settings **PDF folder** (e.g. `Nahum-1-3.pdf`); when dialog **Plan day** is filled → `{pdfFolder}/{Subfolder for plan days}/{day}.pdf` (freeform day: `002`, `01-01`, …). Blank Plan day ignores the plan subfolder. Chapter Markdown still refreshes to **Local Bible Ref** format on either path. PDF hanging verse gutters apply only on poetry books; prose stays flush left.
6. Open PDF; notice shows ms + source (and the path just written). Copy/Reveal last PDF point at that path.

Same-chapter follow-ups skip the network once the chapter file (or memory) is warm — that is the pew win for 2–3 refs. Compatible with [Local Bible Ref](https://github.com/c4mpbellsoup/local-bible-ref) / Disciple’s Journal paths (`Bibles/ESV/…`).

## Install on iPad

### Copy build

```bash
npm install && npm run build
```

Copy `main.js`, `manifest.json`, `styles.css` →  
`YourVault/.obsidian/plugins/obsidian-verses/` → sync → enable **Verse Slides** → Settings → **Set / replace** ESV key ([api.esv.org](https://api.esv.org), **per device**).

### BRAT

BRAT → Add beta plugin → `https://github.com/avr/obsidian-verses` → enable → set key.

If you previously installed under `bible-notes-scripture-insert`, remove that folder and use `obsidian-verses` so the plugin id matches.

## FineNotes pew tips

- Obsidian foreground; Auto-Lock **off** (FineNotes audio stops when Obsidian hides/locks).
- Pre-warm sermon chapters before service (one insert each).
- Short citations on the PDF; chapter text lives in Markdown for cross-refs.
- After insert: **Insert PDF → From vault**, or **drop** the PDF onto the open notebook. Commands **Copy last PDF path** / **Reveal last PDF** help on iPad.
- FineNotes 3.x **PDF tabs** (“Keep beside notebook”) and opt-in **Import PDF with notes space** reduce layout friction *after* the PDF exists — there is still **no public URI/API** for another plugin to inject a PDF into the active notebook in one tap.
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
| Subfolder for plan days | _(empty)_ — used only when dialog Plan day is filled; e.g. `bible reading/HEAR` + day `002` → `…/VerseSlides/bible reading/HEAR/002.pdf` |
| Multi-ref slides | **Separate** (dialog can choose All together) |
| Chapter notes root | `Bibles/ESV` |
| Write chapter Markdown | on |
| Fetch full chapter | **on** |
| Poetry layout fidelity | **off** (text-API approximation; on = ESV HTML `line` / `indent-line` → 2-space MD indents + poetry-book PDF hanging gutter) |
| Show ESV copyright on PDF | **on** (footer; off reclaims space — chapter MD still attributes) |
| Insert vs Regenerate | **Insert** writes `-2`/`-3`… if the PDF exists; **Regenerate** overwrites the original (confirm) |
| Insert scripture hotkey | **Mod+Shift+V** (⌘⇧V / Ctrl+Shift+V) |
| Open PDF after write | on |
| Memory cache | 24 |
| PDF auto-fit / font / title caps / layout / columns / colors | on / serif / caps / biblical / **1** / warm paper |

## Develop

```bash
npm install
npm test
npm run build
```

MIT.
