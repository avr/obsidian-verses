import { normalizePath, type App, TFile } from "obsidian";
import type { CachedVerseNote } from "./governor";
import { planCacheInsert } from "./governor";
import { ESV_ATTRIBUTION } from "../util/attribution";
import {
  chapterFilePath,
  type ParsedReference,
} from "../util/reference";
import { formatPassageForMarkdown } from "../util/passage-format";
import { stripMarkdownArtifacts } from "../util/strip-md";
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
  // Local Bible Ref uses `version: ESV`; older notes used `translation: ESV`.
  if (!/(?:^|\n)(?:version|translation):\s*ESV\b/i.test(fm)) return null;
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
  // Local Bible Ref: ignore everything after the first horizontal rule (nav / footnotes / attribution).
  const beforeHr = body.replace(/\n---\n[\s\S]*$/u, "");
  const withoutChrome = stripMarkdownArtifacts(beforeHr)
    .replace(/\*\*\d+\*\*\s*/g, "") // bold chapter numbers (**8**)
    .trim();
  if (!withoutChrome) return null;
  // Reverse MD poetry blockquotes + <sup>n</sup> / legacy Unicode → `[n]` for PDF.
  const passage = withoutChrome
    .split("\n")
    .map((line) => {
      const row = line.startsWith("> ")
        ? `    ${line.slice(2)}`
        : line.startsWith(">")
          ? `    ${line.slice(1).trimStart()}`
          : line;
      return restoreBracketVerses(row);
    })
    .join("\n");
  const cleaned = stripMarkdownArtifacts(passage).replace(/\*\*\d+\*\*\s*/g, "").trim();
  if (!cleaned) return null;
  const book = (m ? pick(m[1] ?? "", "book") : undefined) ?? parsed.book;
  const chapter =
    Number(m ? pick(m[1] ?? "", "chapter") : "") || parsed.chapter;
  const canonical = `${book} ${chapter}`;
  return { path, passage: cleaned, canonical };
}

/**
 * Write Local Bible Ref–compatible chapter file:
 * `{folder}/{Book}/{Book} {chapter}.md` e.g. `Bibles/ESV/Galatians/Galatians 2.md`.
 * `parsed.book` must already be the ESV canonical English name.
 * Re-insert always rewrites the body to the current format.
 */
export async function writeCappedChapterNote(
  app: App,
  folder: string,
  parsed: ParsedReference,
  chapter: EsvPassage,
): Promise<WriteChapterNoteResult> {
  const path = normalizePath(chapterFilePath(folder, parsed.book, parsed.chapter));
  const verseCount = estimateVerseCount(chapter.canonical, chapter.passage);

  const body = chapterNoteBody(parsed, chapter, verseCount);

  const existingFile = app.vault.getAbstractFileByPath(path);
  if (existingFile instanceof TFile) {
    // Always rewrite so Local Bible Ref / layout fixes apply on re-insert.
    await app.vault.modify(existingFile, body);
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

  await app.vault.create(path, body);
  return { path, evicted: plan.evict };
}

/**
 * Local Bible Ref frontmatter + body (see markdown-webp examples).
 * Extra keys (`fetched`, `verse_count`, `source`) are ignored by LBR and used for our cache governor.
 */
function chapterNoteBody(
  parsed: ParsedReference,
  chapter: EsvPassage,
  verseCount: number,
): string {
  const formatted = formatPassageForMarkdown(chapter.passage, parsed.chapter);
  return `---
version: ESV
book: ${yamlScalar(parsed.book)}
chapter: ${parsed.chapter}
source: api.esv.org
fetched: ${new Date(chapter.fetchedAt).toISOString()}
verse_count: ${verseCount}
---

${formatted}

---

${ESV_ATTRIBUTION}
`;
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

/** Quote only when YAML needs it (spaces, special chars). */
function yamlScalar(s: string): string {
  if (/^[\w.-]+$/u.test(s)) return s;
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

const SUPER_TO_DIGIT: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
};

/**
 * Turn Local Bible Ref `<sup>n</sup>` and legacy Unicode superscripts
 * back into `[n]` for the PDF pipeline.
 */
function restoreBracketVerses(text: string): string {
  return text
    .replace(/<sup>\s*(\d+)\s*<\/sup>/gi, "[$1]")
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => {
      const digits = [...run].map((ch) => SUPER_TO_DIGIT[ch] ?? "").join("");
      return digits ? `[${digits}]` : run;
    });
}
