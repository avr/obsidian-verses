import { parseReference } from "./reference";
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
  /** Trimmed reference strings that parse. */
  refs: string[];
  /** Human messages for pieces that did not parse. */
  errors: string[];
}

/**
 * Split and validate a comma/semicolon-separated reference list.
 * Single refs (no separators) still go through parseReference.
 */
export function parseReferenceList(input: string): ParsedReferenceList {
  const parts = splitReferenceList(input);
  if (parts.length === 0) {
    return { refs: [], errors: ["Reference is empty."] };
  }
  const refs: string[] = [];
  const errors: string[] = [];
  for (const part of parts) {
    if (parseReference(part)) refs.push(part);
    else errors.push(`Could not parse “${part}”.`);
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
