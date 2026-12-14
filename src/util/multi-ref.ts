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
 * Filename prefix for Navigators-style / settings naming.
 * Day ≥1 → `{base}_Day-{N}_` (base defaults to "Navigators").
 * Else settings prefix with a trailing `_` when non-empty.
 */
export function buildStemPrefix(opts: {
  settingsPrefix?: string;
  day?: number | null;
}): string {
  const settings = (opts.settingsPrefix ?? "").trim().replace(/_+$/g, "");
  const day = opts.day;
  if (day != null && Number.isFinite(day) && day >= 1) {
    const base = settings || "Navigators";
    return `${base}_Day-${Math.floor(day)}_`;
  }
  return settings ? `${settings}_` : "";
}

/** Join pdfFolder + optional subfolder (no leading/trailing slashes). */
export function resolvePdfFolder(
  pdfFolder: string,
  subfolder?: string,
): string {
  const root = pdfFolder.replace(/^\/+|\/+$/g, "");
  const sub = (subfolder ?? "").replace(/^\/+|\/+$/g, "");
  if (!sub) return root;
  return `${root}/${sub}`;
}

/**
 * Stem for an all-together multi-ref PDF.
 * Prefer a day-only stem when Day is set; otherwise prefix + joined slugs.
 */
export function togetherPdfStem(opts: {
  titles: string[];
  settingsPrefix?: string;
  day?: number | null;
}): string {
  const prefix = buildStemPrefix({
    settingsPrefix: opts.settingsPrefix,
    day: opts.day,
  });
  const day = opts.day;
  if (day != null && Number.isFinite(day) && day >= 1) {
    // Drop trailing `_` for a clean Navigators_Day-N.pdf
    return prefix.replace(/_+$/g, "") || `Navigators_Day-${Math.floor(day)}`;
  }
  const joined = opts.titles
    .map((t) => slugifyReference(t))
    .filter(Boolean)
    .join("_");
  const stem = `${prefix}${joined}`;
  return stem.slice(0, 120) || "VerseSlides-batch";
}

/** Stem for one separate-slide PDF (prefix + citation slug). */
export function separatePdfStem(opts: {
  title: string;
  settingsPrefix?: string;
  day?: number | null;
}): string {
  const prefix = buildStemPrefix({
    settingsPrefix: opts.settingsPrefix,
    day: opts.day,
  });
  const slug = slugifyReference(opts.title);
  return `${prefix}${slug}`.slice(0, 120) || slug || "verse";
}
