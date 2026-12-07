# Bible Notes Scripture Insert

Obsidian companion plugin for Aaron’s FineNotes sermon-capture path: **Insert scripture passage** → type a verse reference → fetch **ESV** from `api.esv.org` → write a **one-page LATB-style PDF** into the vault → open it for FineNotes **Insert PDF / drop**.

Designed for **2–3 rapid refs during a sermon** (~under 5 seconds per slide once Obsidian and the notebook are open): memory cache, vault PDF reuse, minimal modal UI, no Share sheet.

## Features

- Command + ribbon: **Insert scripture passage**
- ESV API key in Obsidian **SecretStorage** (per device; never in synced `data.json`)
- One-page PDF (serif, warm paper, Crossway attribution footer) under `Attachments/VerseSlides/` (configurable)
- Optional capped Markdown notes under `Verses/ESV/` (≤500 verses / half a book, LRU eviction)
- Repeat references skip the network when the PDF (or memory cache) already exists

## Install on iPad (Obsidian Mobile)

### Option A — copy built files (fastest for MVP)

1. On a Mac/PC: `npm install && npm run build` in this repo.
2. In your vault, create  
   `.obsidian/plugins/bible-notes-scripture-insert/`
3. Copy these three files into that folder:
   - `main.js`
   - `manifest.json`
   - `styles.css`
4. Sync the vault to the iPad (Obsidian Sync / Syncthing / iCloud — your choice).
5. iPad Obsidian → **Settings → Community plugins** → enable **Bible Notes Scripture Insert** (turn off Restricted mode if needed).
6. Plugin settings → **Set / replace** → paste your free ESV key from [api.esv.org](https://api.esv.org) (**once per device**).

### Option B — BRAT

When the GitHub repo is public/private-accessible:

1. Install **BRAT** from Community plugins.
2. BRAT → **Add beta plugin** → paste the repo URL.
3. Enable the plugin; set the ESV key as above.

> **Repo note:** GitHub repo creation from this agent was blocked (integration rate limit / create permission). Until `avr/bible-notes-scripture-insert` or `novy-ventures/bible-notes-scripture-insert` exists, use Option A or point BRAT at your fork.

## FineNotes flow (pew)

1. Keep **Obsidian in the foreground** with FineNotes notebook already open (or ready).
2. Ribbon book icon **or** Command Palette → **Insert scripture passage**.
3. Type `Romans 8:1-4` → Enter / Insert.
4. Wait for the notice (`…ms`). PDF opens in a tab.
5. In FineNotes: **Insert PDF** (or drop the file) so the page becomes an **annotatable PDF backdrop** (not a locked JPG). Prefer FineNotes 3.1 “Room for notes” if you want space under the verse.
6. Ink with Pencil. Repeat for the next ref — repeats hit cache.

Keep the Shortcut (`docs/verse-slide-shortcut.md` in the Bible Notes Project) as a fallback if the plugin or network fails.

## Latency tips (target &lt;5s / slide)

| Tip | Why |
| --- | --- |
| Paste API key once (SecretStorage), don’t re-ask | Avoids modal friction |
| Keep Obsidian **foreground**; Auto-Lock **off** for the sermon | FineNotes stops audio when Obsidian hides/locks |
| Pre-warm common refs before service (run insert once) | Vault PDF + memory = sub-second reopen |
| Short refs (paragraph, not chapter) | Faster fetch + cleaner one-page PDF |
| Wi‑Fi / solid cellular | Cold ESV fetch is the long pole |
| No Share sheet | Plugin writes straight into the vault |

### Expected timing

| Path | Typical |
| --- | --- |
| Memory / existing vault PDF | **&lt;1s** (open file + notice) |
| Cold ESV fetch + PDF write (short ref) | **~1–4s** on good network |
| First-ever key/network permission | Longer; do before the sermon |

Unit tests on this machine measure PDF generation alone at well under 100ms for short passages; end-to-end pew time is dominated by network + Obsidian file I/O.

## Settings

| Setting | Default | Notes |
| --- | --- | --- |
| Secret name | `ESV API Key` | SecretStorage entry name |
| PDF folder | `Attachments/VerseSlides` | One PDF per canonical ref |
| Write Markdown verse notes | on | Personal cross-ref cache |
| Verse notes folder | `Verses/ESV` | Capped + attributed |
| Open PDF after write | on | One tap from FineNotes insert |
| Memory cache size | 24 | In-RAM LRU |

## ESV / Crossway rules (short)

- Personal / church / non-commercial free API use
- Attribution on every PDF and note (built in)
- Local store ≤ **500 verses** or **½ of any book**
- Do not publish or commit the API key
- Full offline ESV needs a formal Crossway license

## Develop

```bash
npm install
npm test
npm run build   # writes main.js
npm run dev     # watch rebuild
```

Copy `main.js`, `manifest.json`, `styles.css` into a vault’s `.obsidian/plugins/bible-notes-scripture-insert/`, reload Obsidian.

## License

MIT (companion plugin; separate from FineNotes GPL).
