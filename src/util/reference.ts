export interface ParsedReference {
  raw: string;
  book: string;
  chapter: number;
  /** Inclusive verse start, if the user cited verses. */
  verseStart?: number;
  /** Inclusive verse end (defaults to verseStart). */
  verseEnd?: number;
  /** ESV `q` for the whole chapter, e.g. "Romans 8". */
  chapterQuery: string;
  /** Display title for the chapter file, e.g. "Romans 8". */
  chapterTitle: string;
  /** True when the input already named a whole chapter (no :verses). */
  wholeChapter: boolean;
}

/**
 * Parse a user reference into book / chapter / optional verse range.
 * Supports `John 3:16`, `Romans 8:1-4`, `1 John 2:1–3`, `Psalm 23`.
 * Multi-chapter spans are rejected (fetch one chapter at a time).
 */
export function parseReference(input: string): ParsedReference | null {
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return null;

  // Book: optional leading digit + words (Song of Solomon, etc.)
  const m = raw.match(
    /^((?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+(\d+)(?:\s*:\s*(\d+)(?:\s*[-–—]\s*(\d+))?)?$/i,
  );
  if (!m) return null;

  const book = normalizeBookName(m[1] ?? "");
  const chapter = Number(m[2]);
  if (!book || !Number.isFinite(chapter) || chapter < 1) return null;

  const verseStart = m[3] !== undefined ? Number(m[3]) : undefined;
  const verseEnd =
    m[4] !== undefined ? Number(m[4]) : verseStart !== undefined ? verseStart : undefined;

  if (verseStart !== undefined && (!Number.isFinite(verseStart) || verseStart < 1)) {
    return null;
  }
  if (
    verseEnd !== undefined &&
    verseStart !== undefined &&
    (!Number.isFinite(verseEnd) || verseEnd < verseStart)
  ) {
    return null;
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

function normalizeBookName(book: string): string {
  const t = book.trim().replace(/\s+/g, " ");
  if (/^psalms?$/i.test(t)) return "Psalm";
  if (/^song of (songs|solomon)$/i.test(t)) return "Song of Solomon";
  return t.replace(/^(\d)\s*/, "$1 "); // "1John" already spaced by regex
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

/** Slide title: cited range when present, else chapter title. */
export function slideTitle(parsed: ParsedReference, canonicalFallback: string): string {
  if (parsed.verseStart === undefined) return parsed.chapterTitle;
  if (parsed.verseEnd === undefined || parsed.verseEnd === parsed.verseStart) {
    return `${parsed.book} ${parsed.chapter}:${parsed.verseStart}`;
  }
  return `${parsed.book} ${parsed.chapter}:${parsed.verseStart}-${parsed.verseEnd}`;
}
