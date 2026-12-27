import { normalizePath, type App, TFile } from "obsidian";
import type { CachedVerseNote } from "./governor";
import { planCacheInsert } from "./governor";
import { ESV_ATTRIBUTION } from "../util/attribution";
import { adjacentChapter } from "../util/books";
import {
  chapterFilePath,
  type ParsedReference,
} from "../util/reference";
import {
  formatPassageForMarkdown,
  peelFootnoteDefs,
  type FormattedLine,
} from "../util/passage-format";
import { stripMarkdownArtifacts } from "../util/strip-md";
import { estimateVerseCount } from "../util/verse-count";
import type { EsvPassage } from "../esv/client";
import { stripFootnotesForPdf } from "../esv/footnotes";
import {
  shapedLinesFromMarkdownPoetry,
  shapedLinesToPassage,
} from "../esv/poetry-html";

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
  const cached = app.metadataCache?.getFileCache(file);
  if (cached) {
    return cached.frontmatter
      ? verseMetaFromFrontmatter(file, cached.frontmatter)
      : null;
  }

  const text = await app.vault.read(file);
  const m = text.match(FRONTMATTER_RE);
  if (!m) return null;
  const fm = m[1] ?? "";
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

function verseMetaFromFrontmatter(
  file: TFile,
  fm: Record<string, unknown>,
): CachedVerseNote | null {
  const ver = String(fm.version ?? fm.translation ?? "").trim();
  if (!/^ESV$/i.test(ver)) return null;
  const book =
    (typeof fm.book === "string" && fm.book.trim()) ||
    file.path.split("/").at(-2) ||
    file.basename.replace(/\s+\d+$/, "");
  const verseCount = Number(fm.verse_count) || 1;
  const fetched = Date.parse(String(fm.fetched ?? "")) || file.stat.mtime;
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
): Promise<{
  path: string;
  passage: string;
  canonical: string;
  shapedLines?: FormattedLine[];
} | null> {
  const path = normalizePath(chapterFilePath(folder, parsed.book, parsed.chapter));
  const file = app.vault.getAbstractFileByPath(path);
  if (!(file instanceof TFile)) return null;
  const text = await app.vault.read(file);
  const m = text.match(FRONTMATTER_RE);
  const body = m ? text.slice(m[0].length) : text;
  // LBR / WEBP: ignore after first HR (nav / footnotes / attribution).
  const beforeHr = body.replace(/\n---\n[\s\S]*$/u, "");
  const withoutChrome = stripMarkdownArtifacts(beforeHr)
    .replace(/\*\*\d+\*\*\s*/g, "")
    .replace(/\[\^ref_\d+\]/g, "")
    .trim();
  if (!withoutChrome) return null;

  const fidelity = shapedLinesFromMarkdownPoetry(withoutChrome);
  let shapedLines: FormattedLine[] | undefined;
  let cleaned: string;
  if (fidelity?.length) {
    shapedLines = fidelity.map((l) => ({
      text: restoreBracketVerses(l.text),
      indent: l.indent,
    }));
    cleaned = stripFootnotesForPdf(shapedLinesToPassage(shapedLines));
  } else {
    const passage = withoutChrome
      .split("\n")
      .map((line) => {
        const row = line.startsWith(">>> ")
          ? `        ${line.slice(4)}`
          : line.startsWith(">> ")
            ? `    ${line.slice(3)}`
            : line.startsWith("> ")
              ? `    ${line.slice(2)}`
              : line.startsWith(">")
                ? `    ${line.slice(1).trimStart()}`
                : line;
        return restoreBracketVerses(row);
      })
      .join("\n");
    cleaned = stripFootnotesForPdf(
      stripMarkdownArtifacts(passage).replace(/\*\*\d+\*\*\s*/g, "").trim(),
    );
  }
  if (!cleaned) return null;
  const book = (m ? pick(m[1] ?? "", "book") : undefined) ?? parsed.book;
  const chapter =
    Number(m ? pick(m[1] ?? "", "chapter") : "") || parsed.chapter;
  const canonical = `${book} ${chapter}`;
  return { path, passage: cleaned, canonical, shapedLines };
}

/**
 * Write Local Bible Ref chapter file (plain indented poetry, `<sup>` marks).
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
 * markdown-webp shape:
 * frontmatter → body → --- → Previous/Next → [^ref_n] defs → attribution
 */
function chapterNoteBody(
  parsed: ParsedReference,
  chapter: EsvPassage,
  verseCount: number,
): string {
  const formatted = formatPassageForMarkdown(chapter.passage, {
    chapter: parsed.chapter,
    footnotes: chapter.footnotes ?? [],
    crossrefs: chapter.crossrefs ?? [],
    shapedLines: chapter.shapedLines,
  });
  const { body, definitions } = peelFootnoteDefs(formatted);
  const nav = navLinks(parsed.book, parsed.chapter);

  const parts = [
    `---`,
    `cssclasses: [verse-slides]`,
    `version: ESV`,
    `book: ${yamlScalar(parsed.book)}`,
    `chapter: ${parsed.chapter}`,
    `source: api.esv.org`,
    `fetched: ${new Date(chapter.fetchedAt).toISOString()}`,
    `verse_count: ${verseCount}`,
    `---`,
    ``,
    body,
    ``,
    `---`,
    ``,
  ];
  if (nav) {
    parts.push(nav, ``);
  }
  if (definitions) {
    parts.push(definitions, ``);
  }
  parts.push(ESV_ATTRIBUTION, ``);
  return parts.join("\n");
}

function navLinks(book: string, chapter: number): string {
  const prev = adjacentChapter(book, chapter, -1);
  const next = adjacentChapter(book, chapter, 1);
  const lines: string[] = [];
  if (prev) {
    const file = `${prev.book} ${prev.chapter}.md`.replace(/ /g, "%20");
    lines.push(`- [Previous](../${prev.book}/${file})`);
  }
  if (next) {
    const file = `${next.book} ${next.chapter}.md`.replace(/ /g, "%20");
    lines.push(`- [Next](../${next.book}/${file})`);
  }
  return lines.join("\n");
}

export async function ensureFolder(app: App, folder: string): Promise<void> {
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

function restoreBracketVerses(text: string): string {
  return text
    .replace(/<sup>\s*(\d+)\s*<\/sup>/gi, "[$1]")
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => {
      const digits = [...run].map((ch) => SUPER_TO_DIGIT[ch] ?? "").join("");
      return digits ? `[${digits}]` : run;
    });
}
