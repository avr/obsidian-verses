import { normalizePath, type App, TFile } from "obsidian";
import type { CachedVerseNote } from "./governor";
import { planCacheInsert } from "./governor";
import { ESV_ATTRIBUTION } from "../util/attribution";
import {
  chapterFilePath,
  type ParsedReference,
} from "../util/reference";
import { estimateVerseCount } from "../util/verse-count";
import type { EsvPassage } from "../esv/client";

const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---\n?/;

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
  const book =
    pick(fm, "book") ??
    file.path.split("/").at(-2) ??
    file.basename.replace(/\s+\d+$/, "");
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

export interface WriteChapterNoteResult {
  path: string;
  evicted: string[];
  skipped?: string;
  reused?: boolean;
}

/** Read an existing chapter note body (passage only), if present. */
export async function readChapterPassage(
  app: App,
  folder: string,
  parsed: ParsedReference,
): Promise<{ path: string; passage: string; canonical: string } | null> {
  const path = normalizePath(chapterFilePath(folder, parsed.book, parsed.chapter));
  const file = app.vault.getAbstractFileByPath(path);
  if (!(file instanceof TFile)) return null;
  const text = await app.vault.read(file);
  const m = text.match(FRONTMATTER_RE);
  const body = m ? text.slice(m[0].length) : text;
  const withoutFooter = body
    .replace(/\n---\n[\s\S]*$/u, "")
    .replace(/^#\s+.+\n+/u, "")
    .trim();
  if (!withoutFooter) return null;
  const canonical =
    (m ? pick(m[1] ?? "", "canonical") : undefined) ?? parsed.chapterTitle;
  return { path, passage: withoutFooter, canonical };
}

/**
 * Write Disciple’s Journal–style chapter file:
 * `{folder}/{Book}/{Book} {chapter}.md` e.g. `Bibles/ESV/Galatians/Galatians 2.md`.
 * `parsed.book` must already be the ESV canonical English name.
 * Stores the **full chapter** passage under Crossway cache caps.
 */
export async function writeCappedChapterNote(
  app: App,
  folder: string,
  parsed: ParsedReference,
  chapter: EsvPassage,
): Promise<WriteChapterNoteResult> {
  const path = normalizePath(chapterFilePath(folder, parsed.book, parsed.chapter));
  const verseCount = estimateVerseCount(chapter.canonical, chapter.passage);

  const existingFile = app.vault.getAbstractFileByPath(path);
  if (existingFile instanceof TFile) {
    return { path, evicted: [], reused: true };
  }

  const existing = await listCachedVerseNotes(app, folder);
  const plan = planCacheInsert(existing, {
    book: parsed.book,
    verseCount,
    path,
  });
  if (!plan.ok) {
    return { path, evicted: [], skipped: plan.reason };
  }

  for (const p of plan.evict) {
    const f = app.vault.getAbstractFileByPath(p);
    if (f) await app.vault.delete(f);
  }

  const dir = normalizePath(`${folder}/${parsed.book}`);
  await ensureFolder(app, dir);

  const chapterCanonical = `${parsed.book} ${parsed.chapter}`;
  const body = `---
reference: "${escapeYaml(parsed.raw)}"
canonical: "${escapeYaml(chapterCanonical)}"
book: "${escapeYaml(parsed.book)}"
chapter: ${parsed.chapter}
translation: ESV
source: api.esv.org
unit: chapter
fetched: ${new Date(chapter.fetchedAt).toISOString()}
verse_count: ${verseCount}
---

# ${chapterCanonical}

${chapter.passage.trim()}

---

${ESV_ATTRIBUTION}
`;

  await app.vault.create(path, body);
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
