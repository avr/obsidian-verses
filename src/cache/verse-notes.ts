import type { App, TFile } from "obsidian";
import { normalizePath } from "obsidian";
import type { CachedVerseNote } from "./governor";
import { planCacheInsert } from "./governor";
import { ESV_ATTRIBUTION } from "../util/attribution";
import { bookFromCanonical, slugifyReference } from "../util/slug";
import { estimateVerseCount } from "../util/verse-count";
import type { EsvPassage } from "../esv/client";

const FRONTMATTER_RE =
  /^---\n([\s\S]*?)\n---\n?/;

export async function listCachedVerseNotes(
  app: App,
  folder: string,
): Promise<CachedVerseNote[]> {
  const root = normalizePath(folder);
  const out: CachedVerseNote[] = [];
  for (const f of app.vault.getMarkdownFiles()) {
    if (!f.path.startsWith(root + "/") && f.path !== root) continue;
    if (!f.path.endsWith(".md")) continue;
    const meta = await readVerseMeta(app, f);
    if (meta) out.push(meta);
  }
  return out;
}

async function readVerseMeta(app: App, file: TFile): Promise<CachedVerseNote | null> {
  const text = await app.vault.read(file);
  const m = text.match(FRONTMATTER_RE);
  if (!m) return null;
  const fm = m[1] ?? "";
  if (!/translation:\s*ESV/i.test(fm)) return null;
  const book = pick(fm, "book") ?? bookFromCanonical(pick(fm, "canonical") ?? file.basename);
  const verseCount = Number(pick(fm, "verse_count") ?? "1") || 1;
  const fetched = Date.parse(pick(fm, "fetched") ?? "") || file.stat.mtime;
  return {
    path: file.path,
    book,
    verseCount,
    fetchedMs: fetched,
  };
}

function pick(fm: string, key: string): string | undefined {
  const re = new RegExp(`^${key}:\\s*(.+)$`, "mi");
  const m = fm.match(re);
  return m?.[1]?.trim().replace(/^["']|["']$/g, "");
}

export interface WriteVerseNoteResult {
  path: string;
  evicted: string[];
  skipped?: string;
}

export async function writeCappedVerseNote(
  app: App,
  folder: string,
  passage: EsvPassage,
): Promise<WriteVerseNoteResult> {
  const book = bookFromCanonical(passage.canonical);
  const slug = slugifyReference(passage.canonical);
  const dir = normalizePath(`${folder}/${book}`);
  const path = normalizePath(`${dir}/${slug}.md`);
  const verseCount = estimateVerseCount(passage.canonical, passage.passage);

  const existing = await listCachedVerseNotes(app, folder);
  const plan = planCacheInsert(existing, { book, verseCount, path });
  if (!plan.ok) {
    return { path, evicted: [], skipped: plan.reason };
  }

  for (const p of plan.evict) {
    const f = app.vault.getAbstractFileByPath(p);
    if (f) await app.vault.delete(f);
  }

  await ensureFolder(app, dir);

  const body = `---
reference: "${escapeYaml(passage.query)}"
canonical: "${escapeYaml(passage.canonical)}"
book: "${escapeYaml(book)}"
translation: ESV
source: api.esv.org
fetched: ${new Date(passage.fetchedAt).toISOString()}
verse_count: ${verseCount}
---

# ${passage.canonical}

${passage.passage.trim()}

---

${ESV_ATTRIBUTION}
`;

  const existingFile = app.vault.getAbstractFileByPath(path);
  if (existingFile && "extension" in existingFile) {
    await app.vault.modify(existingFile as TFile, body);
  } else {
    await app.vault.create(path, body);
  }

  return { path, evicted: plan.evict };
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  const parts = normalizePath(folder).split("/").filter(Boolean);
  let cur = "";
  for (const part of parts) {
    cur = cur ? `${cur}/${part}` : part;
    const existing = app.vault.getAbstractFileByPath(cur);
    if (!existing) {
      await app.vault.createFolder(cur);
    }
  }
}

function escapeYaml(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
