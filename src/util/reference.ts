import { bookFromCanonical, resolveBookName } from "./books";

export interface ParsedReference {
  raw: string;
  /** Best-effort book name (aliases expanded); prefer ESV canonical after fetch. */
  book: string;
  chapter: number;
  /** Inclusive verse start, if the user cited verses. */
  verseStart?: number;
  /** Inclusive verse end (defaults to verseStart). */
  verseEnd?: number;
  /** ESV `q` for the whole chapter, e.g. "Romans 8" / "Galatians 2". */
  chapterQuery: string;
  /** Display title for the chapter file, e.g. "Romans 8". */
  chapterTitle: string;
  /** True when the input already named a whole chapter (no :verses). */
  wholeChapter: boolean;
}

/** Short help for settings / modal (iPad-friendly formats). */
export const REFERENCE_INPUT_HELP =
  "Accepted: John 3:16 · Romans 8:1-4 · romans 8 1-4 · romans 8 1 4 · gal 2 20 · Psalm 23. Lists: Genesis 1:1-5; Romans 8:1-4, Psalm 23 (comma or semicolon). Spaces OK instead of : and - (Pencil / floating keyboard). Paths still use ESV canonical book names.";

/**
 * Parse a user reference into book / chapter / optional verse range.
 * Colons and hyphens are optional: `romans 8 1 4` ≡ `Romans 8:1-4`.
 * Multi-chapter spans are rejected (fetch one chapter at a time).
 */
export function parseReference(input: string): ParsedReference | null {
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return null;

  // Book (optional leading digit + words) then a numeric citation tail.
  const m = raw.match(
    /^((?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+(\d[\d\s.:\-–—]*)$/i,
  );
  if (!m) return null;

  const book = resolveBookName(m[1] ?? "");
  if (!book) return null;

  const nums = (m[2] ?? "")
    .replace(/[.:]/g, " ")
    .replace(/[-–—]/g, " ")
    .trim()
    .split(/\s+/)
    .map((t) => Number(t))
    .filter((n) => Number.isFinite(n));

  if (nums.length < 1 || nums.length > 3) return null;

  const chapter = nums[0]!;
  if (!Number.isFinite(chapter) || chapter < 1) return null;

  let verseStart: number | undefined;
  let verseEnd: number | undefined;
  if (nums.length >= 2) {
    verseStart = nums[1];
    if (!Number.isFinite(verseStart) || verseStart! < 1) return null;
    verseEnd = nums.length === 3 ? nums[2] : verseStart;
    if (
      verseEnd === undefined ||
      !Number.isFinite(verseEnd) ||
      verseEnd < verseStart!
    ) {
      return null;
    }
  }

  const chapterTitle = `${book} ${chapter}`;
  return {
    raw,
    book,
    chapter,
    verseStart,
    verseEnd,
    chapterQuery: chapterTitle,
    chapterTitle,
    wholeChapter: verseStart === undefined,
  };
}

/** Disciple’s Journal / Local Bible Ref path stem: `Genesis 1`. */
export function chapterFileName(book: string, chapter: number): string {
  return `${book} ${chapter}.md`;
}

export function chapterFilePath(
  rootFolder: string,
  book: string,
  chapter: number,
): string {
  return `${rootFolder.replace(/^\/+|\/+$/g, "")}/${book}/${book} ${chapter}.md`;
}

/**
 * Pull `[n]…` verse blocks from ESV passage text.
 * If start/end omitted, returns the whole passage trimmed.
 */
export function extractVerseRange(
  passage: string,
  verseStart?: number,
  verseEnd?: number,
): string {
  const text = passage.trim();
  if (verseStart === undefined) return text;

  const end = verseEnd ?? verseStart;
  const re = /\[(\d+)\]/g;
  const indices: { n: number; index: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    indices.push({ n: Number(m[1]), index: m.index });
  }
  if (indices.length === 0) return text;

  const parts: string[] = [];
  for (let i = 0; i < indices.length; i++) {
    const cur = indices[i]!;
    if (cur.n < verseStart || cur.n > end) continue;
    const next = indices[i + 1];
    const chunk = text.slice(cur.index, next ? next.index : text.length).trim();
    if (chunk) parts.push(chunk);
  }
  return parts.length > 0 ? parts.join("\n\n") : text;
}

/**
 * Slide / PDF title from ESV canonical book + cited verses.
 * Never use typed shorthand for the book segment.
 */
export function slideTitle(
  parsed: ParsedReference,
  esvCanonical: string,
): string {
  const book = bookFromCanonical(esvCanonical) || parsed.book;
  if (parsed.verseStart === undefined) return `${book} ${parsed.chapter}`;
  if (parsed.verseEnd === undefined || parsed.verseEnd === parsed.verseStart) {
    return `${book} ${parsed.chapter}:${parsed.verseStart}`;
  }
  return `${book} ${parsed.chapter}:${parsed.verseStart}-${parsed.verseEnd}`;
}

/** Rewrite a parsed ref so book/chapterTitle/chapterQuery match ESV canonical. */
export function withCanonicalBook(
  parsed: ParsedReference,
  esvCanonical: string,
): ParsedReference {
  const book = bookFromCanonical(esvCanonical) || parsed.book;
  const chapterTitle = `${book} ${parsed.chapter}`;
  return {
    ...parsed,
    book,
    chapterTitle,
    chapterQuery: chapterTitle,
  };
}
