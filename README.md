# Obsidian Verses

Obsidian companion for Aaron’s FineNotes sermon-capture path ([avr/obsidian-verses](https://github.com/avr/obsidian-verses)):

**Insert scripture passage** → type a reference → fetch **ESV** (default: **whole chapter**) → cache Disciple’s Journal–style Markdown → write a **one-page LATB PDF of the cited verses** → FineNotes **Insert PDF / drop**.

Target: **2–3 rapid refs during a sermon** (~under 5 seconds per slide once Obsidian/notebook are open).

## Paths

| Artifact | Default path | Notes |
| --- | --- | --- |
| Chapter Markdown | `ESV/{Book}/{Book} {chapter}.md` | e.g. `ESV/Genesis/Genesis 1.md` |
| PDF slide | `Attachments/VerseSlides/{Cited-slug}.pdf` | e.g. `Romans-8-1-4.pdf` — **cited range only**, not the whole chapter |

Install folder (Obsidian): `.obsidian/plugins/obsidian-verses/` (matches plugin `id`).

## How a request works

1. Parse `John 3:16` / `Romans 8:1-4` / `Psalm 23`.
2. Resolve chapter text, in order: **memory** → existing **`ESV/…/Book n.md`** → **ESV API** (`q=Book n` when “Fetch full chapter” is on).
3. Extract the cited verse range for the PDF (whole chapter if you typed `Psalm 23`).
4. Write/reuse the PDF; write the chapter file if missing (governor: ≤500 verses / ≤½ book, LRU eviction).
5. Open PDF; notice shows ms + source (`memory` / `chapter` / `ESV`).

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
- Keep the [Verse Slide Shortcut](https://github.com/avr) / Project shortcut docs as fallback.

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
| Chapter notes root | `ESV` |
| Write chapter Markdown | on |
| Fetch full chapter | **on** |
| Open PDF after write | on |
| Memory cache | 24 |

## Develop

```bash
npm install
npm test
npm run build
npm run dev
```

## License / ESV

MIT plugin. ESV via Crossway free API: personal/non-commercial; attribution on every PDF and chapter note; local store ≤500 verses or ½ of any book. No API keys in git.
