import { bookFromCanonical as bookFromCanonicalImpl } from "./books";

/** Safe vault file stem from a canonical reference like "Romans 8:1–4". */
export function slugifyReference(canonical: string): string {
  return canonical
    .normalize("NFKC")
    .replace(/[–—]/g, "-")
    .replace(/[:]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9._-]+/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);
}

/**
 * Next free citation PDF stem under Insert's versioning scheme:
 * unsuffixed first (`Galatians-2-20`), then `-2`, `-3`, … skipping taken names.
 * Regenerate always targets the unsuffixed original separately.
 */
export function nextCitationPdfStem(
  baseStem: string,
  isTaken: (stem: string) => boolean,
): string {
  const base = baseStem.trim();
  if (!base) throw new Error("Citation PDF stem is empty.");
  if (!isTaken(base)) return base;
  for (let n = 2; n < 10_000; n++) {
    const candidate = `${base}-${n}`;
    if (!isTaken(candidate)) return candidate;
  }
  throw new Error(`No free citation PDF name for ${base}`);
}

/** Book folder name from a canonical like "John 3:16" → "John". */
export function bookFromCanonical(canonical: string): string {
  return bookFromCanonicalImpl(canonical);
}
