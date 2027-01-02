import {
  CHAPTER_COUNTS,
  resolveBookName,
  type CanonicalBook,
} from "../util/books";

/** Last verse of chapters that F260 cites as an open-ended span (`Exodus 13:17-14`). */
const LAST_VERSE: Record<string, number> = {
  "Exodus 14": 31,
};

const RANGE_DASH = /[-–—]/;
const BOOK_PREFIX =
  /^((?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+(.+)$/;

function canonicalBook(raw: string): string | null {
  const resolved = resolveBookName(raw);
  if (resolved in CHAPTER_COUNTS) return resolved;
  return null;
}

function lastVerse(book: string, chapter: number): number | null {
  return LAST_VERSE[`${book} ${chapter}`] ?? null;
}

function chapterCount(book: string): number {
  return CHAPTER_COUNTS[book as CanonicalBook] ?? 0;
}

/**
 * Expand a same-book tail into one citation the current parser accepts.
 * Chapter ranges stay one citation (`Nahum 1-3`).
 */
export function normalizeCitationTail(book: string, tail: string): string {
  const t = tail.trim().replace(/\s+/g, " ");
  const span = t.match(
    new RegExp(
      `^(\\d+)(?:\\s*:\\s*(\\d+))?\\s*${RANGE_DASH.source}\\s*(\\d+)(?:\\s*:\\s*(\\d+))?$`,
    ),
  );
  if (span) {
    const c1 = Number(span[1]);
    const v1 = span[2] != null ? Number(span[2]) : null;
    const right = Number(span[3]);
    const v2 = span[4] != null ? Number(span[4]) : null;

    // Same-chapter verse range: `25:19-34`.
    if (v1 != null && v2 == null && right >= v1) {
      return `${book} ${c1}:${v1}-${right}`;
    }

    const c2 = right;
    if (c2 > c1) {
      if (v1 == null && v2 == null) return `${book} ${c1}-${c2}`;
      const startVerse = v1 ?? 1;
      const endVerse = v2 ?? lastVerse(book, c2);
      if (endVerse == null) {
        throw new Error(
          `Need last verse for ${book} ${c2} to rewrite “${book} ${tail}”.`,
        );
      }
      return `${book} ${c1}:${startVerse}-${c2}:${endVerse}`;
    }
  }
  return `${book} ${t}`.replace(/\s+/g, " ").trim();
}

function splitTopLevel(line: string): string[] {
  return line
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function looksLikeBookPiece(piece: string): boolean {
  const m = piece.match(BOOK_PREFIX);
  if (!m) {
    return canonicalBook(piece) != null;
  }
  return canonicalBook(m[1] ?? "") != null;
}

/**
 * Rewrite one F260 sheet line into citations the Insert dialog can split and parse.
 * `Genesis 33, 35` → `Genesis 33`, `Genesis 35`.
 * `Nahum 1-3` stays one citation.
 */
export function rewriteF260Reading(line: string): string[] {
  const raw = line
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+[–—-]\s+/g, " – ");
  if (!raw) return [];

  const cross = raw.match(
    /^(.+?)\s+[–—-]\s+((?:\d\s+)?[A-Za-z].*)$/,
  );
  if (cross && looksLikeBookPiece(cross[1] ?? "") && looksLikeBookPiece(cross[2] ?? "")) {
    const leftBook = (cross[1] ?? "").match(BOOK_PREFIX)?.[1];
    const rightBook = (cross[2] ?? "").match(BOOK_PREFIX)?.[1] ?? cross[2];
    if (
      leftBook &&
      rightBook &&
      canonicalBook(leftBook) &&
      canonicalBook(rightBook) &&
      canonicalBook(leftBook) !== canonicalBook(rightBook)
    ) {
      return [
        ...rewriteF260Reading(cross[1] ?? ""),
        ...rewriteF260Reading(cross[2] ?? ""),
      ];
    }
  }

  const parts = splitTopLevel(raw);
  const out: string[] = [];
  let book: string | null = null;

  for (const part of parts) {
    const named = part.match(BOOK_PREFIX);
    if (named && canonicalBook(named[1] ?? "")) {
      book = canonicalBook(named[1] ?? "");
      const tail = (named[2] ?? "").trim();
      out.push(normalizeCitationTail(book!, tail));
      continue;
    }

    if (canonicalBook(part)) {
      book = canonicalBook(part);
      out.push(book!);
      continue;
    }

    if (!book) {
      throw new Error(`Could not rewrite F260 reading “${line}” at “${part}”.`);
    }

    // Bare number after a verse cite is the next chapter (`2 Samuel 3:1, 5`).
    if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && n <= chapterCount(book)) {
        out.push(`${book} ${n}`);
        continue;
      }
    }

    out.push(normalizeCitationTail(book, part));
  }

  return out;
}

export function joinPlanCitations(
  citations: readonly string[],
  separator: ", " | "; " = ", ",
): string {
  return citations.join(separator);
}
