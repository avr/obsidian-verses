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

/** Book folder name from a canonical like "John 3:16" → "John". */
export function bookFromCanonical(canonical: string): string {
  const m = canonical.trim().match(/^((?:\d\s+)?[A-Za-z]+(?:\s+[A-Za-z]+)?)/);
  return m?.[1]?.trim() ?? "Unknown";
}
