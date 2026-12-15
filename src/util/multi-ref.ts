import {
  expandChapterRange,
  MAX_CHAPTER_RANGE,
  parseChapterRange,
  parseReference,
} from "./reference";
import { slugifyReference } from "./slug";

export type BatchSlideMode = "separate" | "together";

/** Split a typed list on commas / semicolons; trim empties. */
export function splitReferenceList(input: string): string[] {
  return input
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface ParsedReferenceList {
  /** Trimmed reference strings that parse (chapter ranges already expanded). */
  refs: string[];
  /** Human messages for pieces that did not parse. */
  errors: string[];
}

/**
 * One list token → one or more insert refs.
 * `Genesis 1-2` expands to `Genesis 1`, `Genesis 2`; verse cites stay one ref.
 */
export function expandReferencePart(part: string): {
  refs: string[];
  error?: string;
} {
  const trimmed = part.trim();
  if (!trimmed) return { refs: [], error: "Empty reference." };

  const range = parseChapterRange(trimmed);
  if (range) {
    const span = range.chapterEnd - range.chapterStart + 1;
    if (span > MAX_CHAPTER_RANGE) {
      return {
        refs: [],
        error: `Chapter range “${trimmed}” is too long (max ${MAX_CHAPTER_RANGE}).`,
      };
    }
    return { refs: expandChapterRange(range) };
  }

  if (parseReference(trimmed)) return { refs: [trimmed] };
  return { refs: [], error: `Could not parse “${trimmed}”.` };
}

/**
 * Split and validate a comma/semicolon-separated reference list.
 * Chapter ranges (`Genesis 1-2`) expand to one whole-chapter ref per chapter.
 * Single refs (no separators) still go through the same path.
 */
export function parseReferenceList(input: string): ParsedReferenceList {
  const parts = splitReferenceList(input);
  if (parts.length === 0) {
    return { refs: [], errors: ["Reference is empty."] };
  }
  const refs: string[] = [];
  const errors: string[] = [];
  for (const part of parts) {
    const expanded = expandReferencePart(part);
    if (expanded.error) errors.push(expanded.error);
    else refs.push(...expanded.refs);
  }
  return { refs, errors };
}

export function normalizeBatchSlideMode(
  value: unknown,
): BatchSlideMode {
  return value === "together" ? "together" : "separate";
}

/**
 * Normalize a freeform Plan day value (`002`, `234`, `01-01`, `10-15`).
 * Empty → null. Strips path separators so day stays one folder segment.
 */
export function normalizePlanDay(value: unknown): string | null {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const day = raw
    .replace(/[/\\]+/g, "-")
    .replace(/^\.+|\.+$/g, "")
    .replace(/-+/g, "-")
    .trim();
  return day || null;
}

/**
 * PDF output folder.
 * With Plan day: `{pdfFolder}/{planDaySubfolder?}/{day}/`.
 * Without Plan day: `{pdfFolder}` only (plan subfolder ignored).
 */
export function resolvePdfFolder(
  pdfFolder: string,
  opts?: {
    planDaySubfolder?: string;
    day?: string | null;
  },
): string {
  const root = pdfFolder.replace(/^\/+|\/+$/g, "");
  const day = normalizePlanDay(opts?.day);
  if (!day) return root;
  const sub = (opts?.planDaySubfolder ?? "").replace(/^\/+|\/+$/g, "");
  if (!sub) return `${root}/${day}`;
  return `${root}/${sub}/${day}`;
}

/** Stem for an all-together multi-ref PDF (joined citation slugs). */
export function togetherPdfStem(opts: { titles: string[] }): string {
  const joined = opts.titles
    .map((t) => slugifyReference(t))
    .filter(Boolean)
    .join("_");
  return joined.slice(0, 120) || "VerseSlides-batch";
}

/** Stem for one separate-slide PDF (citation slug only). */
export function separatePdfStem(opts: { title: string }): string {
  const slug = slugifyReference(opts.title);
  return slug.slice(0, 120) || "verse";
}
