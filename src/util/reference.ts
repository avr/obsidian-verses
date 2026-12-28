import { bookFromCanonical, isSingleChapterBook, resolveBookName } from "./books";
import { formatChapterMarker, type FormattedLine } from "./passage-format";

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

/**
 * Book + inclusive chapter span from `Genesis 1-2` or cross-chapter verse range
 * such as `Genesis 1:26-2:3` / `Matthew 5:1-7:29`.
 */
export interface ChapterRange {
  raw: string;
  book: string;
  chapterStart: number;
  chapterEnd: number;
  /** Inclusive start verse in `chapterStart`, when citing a cross-chapter verse span. */
  verseStart?: number;
  /** Inclusive end verse in `chapterEnd`, when citing a cross-chapter verse span. */
  verseEnd?: number;
}

/** Short help for settings / modal (iPad-friendly formats). */
export const REFERENCE_INPUT_HELP =
  "Accepted: John 3:16 · Romans 8:1-4 · romans 8 1-4 · romans 8 1 4 · gal 2 20 · Psalm 23 · Nahum 1-3 · Genesis 1:26-2:3 (one continuous multi-chapter PDF; hyphen / en / em dash) · Jude 24. Lists: Nahum 1-3, Psalm 1, Matthew 1:1-17 (comma or semicolon — not hyphen). Spaces OK instead of : and - for verses (Pencil / floating keyboard). Paths still use ESV canonical book names.";

/** Max chapters in one `Book N-M` token (Navigators days are small). */
export const MAX_CHAPTER_RANGE = 50;

/** ASCII hyphen, en dash, em dash — accepted in chapter and verse spans. */
export const RANGE_DASH = "[-–—]";

const BOOK_AND_TAIL =
  /^((?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+(\d[\d\s.:\-–—]*)$/i;

const CROSS_CHAPTER_VERSE_TAIL = new RegExp(
  `^(\\d+)\\s*[:.]\\s*(\\d+)\\s*${RANGE_DASH}\\s*(\\d+)\\s*[:.]\\s*(\\d+)\\s*$`,
);

/**
 * True when the numeric tail is a chapter span (`1-2`), not a verse cite.
 * Colon / period → verse. Hyphen/en/em dash with no colon → chapter range.
 * Space-only (`1 2`) stays a verse cite for iPad (`gal 2 20`).
 */
export function isChapterRangeTail(tail: string): boolean {
  const t = tail.trim();
  if (!t || /[:.]/.test(t)) return false;
  return new RegExp(`^\\d+\\s*${RANGE_DASH}\\s*\\d+\\s*$`).test(t);
}

/**
 * Parse `Genesis 1-2` / `Nahum 1–3` / `1 John 1—3` or cross-chapter verse ranges
 * like `Genesis 1:26-2:3` / `Matthew 5:1-7:29` as an inclusive chapter span.
 * Returns null for single-chapter verse citations (`John 18:28-40`) and whole single chapters.
 */
export function parseChapterRange(input: string): ChapterRange | null {
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return null;

  const m = raw.match(BOOK_AND_TAIL);
  if (!m) return null;

  const book = resolveBookName(m[1] ?? "");
  if (!book || isSingleChapterBook(book)) return null;

  const tail = (m[2] ?? "").trim();

  const cross = tail.match(CROSS_CHAPTER_VERSE_TAIL);
  if (cross) {
    const chapterStart = Number(cross[1]);
    const verseStart = Number(cross[2]);
    const chapterEnd = Number(cross[3]);
    const verseEnd = Number(cross[4]);
    if (
      !Number.isFinite(chapterStart) ||
      !Number.isFinite(chapterEnd) ||
      !Number.isFinite(verseStart) ||
      !Number.isFinite(verseEnd) ||
      chapterStart < 1 ||
      chapterEnd <= chapterStart ||
      verseStart < 1 ||
      verseEnd < 1
    ) {
      return null;
    }
    return { raw, book, chapterStart, chapterEnd, verseStart, verseEnd };
  }

  if (!isChapterRangeTail(tail)) return null;

  const parts = tail.split(/[-–—]/).map((s) => s.trim());
  if (parts.length !== 2) return null;
  const chapterStart = Number(parts[0]);
  const chapterEnd = Number(parts[1]);
  if (
    !Number.isFinite(chapterStart) ||
    !Number.isFinite(chapterEnd) ||
    chapterStart < 1 ||
    chapterEnd < chapterStart
  ) {
    return null;
  }

  return { raw, book, chapterStart, chapterEnd };
}

/** Citation / PDF title for a chapter span, e.g. `Nahum 1-3` or `Genesis 1:26-2:3`. */
export function chapterRangeTitle(range: ChapterRange): string {
  if (range.verseStart != null && range.verseEnd != null) {
    return `${range.book} ${range.chapterStart}:${range.verseStart}-${range.chapterEnd}:${range.verseEnd}`;
  }
  return `${range.book} ${range.chapterStart}-${range.chapterEnd}`;
}

/**
 * Verse bounds to extract for a single chapter inside a `ChapterRange`.
 * Whole-chapter ranges and middle chapters return `{}` (keep full chapter).
 */
export function chapterVerseSlice(
  range: ChapterRange,
  chapter: number,
): { verseStart?: number; verseEnd?: number } {
  if (range.verseStart == null && range.verseEnd == null) return {};
  if (chapter === range.chapterStart) {
    return {
      verseStart: range.verseStart,
      verseEnd: Number.POSITIVE_INFINITY,
    };
  }
  if (chapter === range.chapterEnd) {
    return {
      verseStart: 1,
      verseEnd: range.verseEnd,
    };
  }
  return {};
}

/** Expand a chapter range into whole-chapter reference strings (fetch/cache). */
export function expandChapterRange(range: ChapterRange): string[] {
  const refs: string[] = [];
  for (let c = range.chapterStart; c <= range.chapterEnd; c++) {
    refs.push(`${range.book} ${c}`);
  }
  return refs;
}

/**
 * Join whole-chapter slide bodies into one continuous passage.
 * Blank line between chapters only — no per-verse blank lines invented.
 */
export function joinChapterPassages(passages: string[]): string {
  return passages
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Combine per-chapter slide bodies for a chapter-range PDF.
 *
 * Poetry-fidelity `shapedLines` are used only when every chapter has them.
 * If any chapter is passage-only (HTML miss / cache without poetry shape),
 * fall back to the joined passage — otherwise the PDF would silently keep
 * only the shaped chapter(s) (e.g. title "Nahum 1-3" but body = Nahum 3).
 */
export function combineChapterRangeBodies(
  parts: Array<{
    chapter?: number;
    passage: string;
    shapedLines?: FormattedLine[];
  }>,
): {
  passage: string;
  shapedLines?: FormattedLine[];
} {
  if (parts.length === 0) return { passage: "" };
  const labelChapters =
    parts.length > 1 && parts.every((p) => p.chapter != null && p.chapter > 0);
  const passage = joinChapterPassages(
    parts.map((p) => {
      const body = p.passage.trim();
      if (!body) return "";
      return labelChapters && p.chapter != null
        ? `${formatChapterMarker(p.chapter)}\n${body}`
        : body;
    }),
  );

  const allShaped = parts.every((p) => (p.shapedLines?.length ?? 0) > 0);
  if (!allShaped) {
    return { passage, shapedLines: undefined };
  }

  const shapedLines: FormattedLine[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (i > 0) shapedLines.push({ text: "", indent: 0 });
    if (labelChapters && part.chapter != null) {
      shapedLines.push({ text: "", indent: 0, chapterHeading: part.chapter });
    }
    shapedLines.push(...part.shapedLines!);
  }
  return { passage, shapedLines };
}

/**
 * Parse a user reference into book / chapter / optional verse range.
 * Colons and hyphens are optional for verses: `romans 8 1 4` ≡ `Romans 8:1-4`.
 * Hyphen chapter spans (`Genesis 1-2`) are not verse cites — use parseChapterRange.
 * Single-chapter fetch only; multi-chapter spans stay one citation at the list layer.
 */
export function parseReference(input: string): ParsedReference | null {
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return null;

  const m = raw.match(BOOK_AND_TAIL);
  if (!m) {
    if (isSingleChapterBook(raw)) {
      const book = resolveBookName(raw);
      const chapterTitle = `${book} 1`;
      return {
        raw,
        book,
        chapter: 1,
        chapterQuery: chapterTitle,
        chapterTitle,
        wholeChapter: true,
      };
    }
    return null;
  }

  const book = resolveBookName(m[1] ?? "");
  if (!book) return null;

  const singleChapter = isSingleChapterBook(book);
  const tail = (m[2] ?? "").trim();

  // Do not treat `1-2` as chapter 1 verse 2 on multi-chapter books — that is a
  // chapter range. On single-chapter books (Jude 1-4, Philemon 4-7), a dash
  // tail is always a verse range in chapter 1.
  if (isChapterRangeTail(tail) && !singleChapter) return null;

  let chapter: number;
  let verseStart: number | undefined;
  let verseEnd: number | undefined;

  if (/[:.]/.test(tail)) {
    // Same-chapter repeated form (`8:1-8:4`); cross-chapter spans go to parseChapterRange.
    const cross = tail.match(CROSS_CHAPTER_VERSE_TAIL);
    if (cross) {
      const c1 = Number(cross[1]);
      const c2 = Number(cross[3]);
      if (c1 !== c2) return null;
      chapter = c1;
      verseStart = Number(cross[2]);
      verseEnd = Number(cross[4]);
    } else {
      // Explicit verse citation: `8:1-4`, `3:16`, `1.2-3`
      const verseMatch = tail.match(
        /^(\d+)\s*[:.]\s*(\d+)(?:\s*[-–—]\s*(\d+))?\s*$/,
      );
      if (!verseMatch) return null;
      chapter = Number(verseMatch[1]);
      verseStart = Number(verseMatch[2]);
      verseEnd = verseMatch[3] !== undefined ? Number(verseMatch[3]) : verseStart;
    }
  } else if (singleChapter && isChapterRangeTail(tail)) {
    const parts = tail.split(/[-–—]/).map((s) => Number(s.trim()));
    if (parts.length !== 2) return null;
    chapter = 1;
    verseStart = parts[0];
    verseEnd = parts[1];
  } else {
    // Whole chapter, or iPad spaces: `23` | `8 1` | `8 1 4` | `8 1-4`
    const nums = tail
      .replace(/[-–—]/g, " ")
      .trim()
      .split(/\s+/)
      .map((t) => Number(t))
      .filter((n) => Number.isFinite(n));

    if (nums.length < 1 || nums.length > 3) return null;
    if (singleChapter && nums[0]! > 1) {
      // Single-chapter shorthand: `Jude 24` → Jude 1:24, `Jude 4 7` → Jude 1:4-7.
      if (nums.length > 2) return null;
      chapter = 1;
      verseStart = nums[0];
      verseEnd = nums.length === 2 ? nums[1] : verseStart;
    } else {
      chapter = nums[0]!;
      if (nums.length >= 2) {
        verseStart = nums[1];
        verseEnd = nums.length === 3 ? nums[2] : verseStart;
      }
    }
  }

  if (!Number.isFinite(chapter) || chapter < 1) return null;
  if (singleChapter && chapter > 1) return null;
  if (verseStart !== undefined) {
    if (!Number.isFinite(verseStart) || verseStart < 1) return null;
    if (
      verseEnd === undefined ||
      !Number.isFinite(verseEnd) ||
      verseEnd < verseStart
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
 * Pull a verse span from ESV passage text, keeping the original paragraph
 * and poetry breaks between those verses.
 *
 * A slide that cites `John 18:28-40` or `Job 36:16-33` must not invent a
 * blank line before every `[n]`. Whole chapters already skip this cut.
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

  const first = indices.find((v) => v.n >= verseStart && v.n <= end);
  if (!first) return text;
  // Keep poetry spaces on the first included line (`    [16] …`). Do not
  // walk back into the previous verse's words (`… Jesus, [17] …`).
  let start = first.index;
  let i = start;
  while (i > 0 && (text[i - 1] === " " || text[i - 1] === "\t")) i--;
  if (i === 0 || text[i - 1] === "\n") start = i;
  const after = indices.find((v) => v.index > first.index && v.n > end);
  return text
    .slice(start, after ? after.index : text.length)
    .replace(/^\n+/, "")
    .trimEnd();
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
