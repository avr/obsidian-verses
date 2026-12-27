import {
  chapterRangeTitle,
  MAX_CHAPTER_RANGE,
  parseChapterRange,
  parseReference,
} from "./reference";
import { slugifyReference } from "./slug";

export type BatchSlideMode = "separate" | "together";

/** Split a typed list on commas / semicolons; trim empties. Never splits on `-`. */
export function splitReferenceList(input: string): string[] {
  return input
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface ParsedReferenceList {
  /**
   * Trimmed reference strings that parse.
   * Chapter ranges stay one citation (`Nahum 1-3`), not one ref per chapter.
   */
  refs: string[];
  /** Human messages for pieces that did not parse. */
  errors: string[];
}

/**
 * One list token → one insert citation.
 * `Nahum 1-3` / `Genesis 1–2` stay one ref (one continuous PDF).
 * Verse cites (`John 18:28-40`) stay one ref. Hyphen is never a list separator.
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
    return { refs: [chapterRangeTitle(range)] };
  }

  if (parseReference(trimmed)) return { refs: [trimmed] };
  return { refs: [], error: `Could not parse “${trimmed}”.` };
}

/**
 * Split and validate a comma/semicolon-separated reference list.
 * Chapter ranges (`Nahum 1-3`) remain one citation each.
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
 * Return cleaned editor selection for ReferenceModal prefill when the whole
 * selection parses cleanly as one or more Bible references; otherwise "".
 */
export function prefillReferenceFromSelection(
  selection: string | null | undefined,
): string {
  if (!selection) return "";
  const cleaned = selection.trim().replace(/\s+/g, " ");
  if (!cleaned || cleaned.length > 200) return "";
  const parsed = parseReferenceList(cleaned);
  return parsed.refs.length > 0 && parsed.errors.length === 0 ? cleaned : "";
}

/**
 * Normalize a freeform Plan day value (`002`, `234`, `01-01`, `10-15`).
 * Empty → null. Strips path separators so day stays one filename segment.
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
 * With Plan day: `{pdfFolder}/{planDaySubfolder?}` (day is the filename, not a folder).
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
  if (!sub) return root;
  return `${root}/${sub}`;
}

/** Filename stem when Plan day is set (`002` → `002.pdf`). */
export function planDayPdfStem(day: string): string {
  const normalized = normalizePlanDay(day);
  return (normalized ?? "day").slice(0, 120);
}

/**
 * Stem for an all-together multi-ref PDF.
 * Plan day set → day value; else joined citation slugs.
 */
export function togetherPdfStem(opts: {
  titles: string[];
  day?: string | null;
}): string {
  const day = normalizePlanDay(opts.day);
  if (day) return planDayPdfStem(day);
  const joined = opts.titles
    .map((t) => slugifyReference(t))
    .filter(Boolean)
    .join("_");
  return joined.slice(0, 120) || "VerseSlides-batch";
}

/**
 * Stem for one separate-slide PDF.
 * Single ref with Plan day → day value (`002.pdf`).
 * Multi-ref separate batch with Plan day → `{day}-{citation-slug}` so siblings
 * don't collide on Insert or overwrite each other on Regenerate.
 * Without Plan day → citation slug.
 */
export function separatePdfStem(opts: {
  title: string;
  day?: string | null;
  multi?: boolean;
}): string {
  const day = normalizePlanDay(opts.day);
  const slug = slugifyReference(opts.title);
  if (day) {
    const dayStem = planDayPdfStem(day);
    if (opts.multi && slug) return `${dayStem}-${slug}`.slice(0, 120);
    return dayStem;
  }
  return slug.slice(0, 120) || "verse";
}
