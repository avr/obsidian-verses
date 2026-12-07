/**
 * ESV passage/text footnote shape (confirmed from live API samples):
 *   inline:  `life,(1)` / `own,(2)`
 *   body:    `\n\nFootnotes\n\n(1) 1:4 Or *was not…*\n\n(2) 1:11 Greek…`
 */

export interface EsvFootnote {
  n: number;
  /** Definition text without the leading `(n) ` marker. */
  text: string;
}

export interface SplitFootnotesResult {
  /** Passage with the Footnotes section removed; inline `(n)` left as-is. */
  body: string;
  footnotes: EsvFootnote[];
}

/** Split ESV text into body + footnote definitions. */
export function splitEsvFootnotes(raw: string): SplitFootnotesResult {
  const parts = raw.split(/\n\nFootnotes\n\n/u);
  const body = (parts[0] ?? raw).replace(/\s+$/u, "");
  const section = parts[1];
  if (!section) return { body: body.trim(), footnotes: [] };

  const footnotes: EsvFootnote[] = [];
  const re = /\((\d+)\)\s+([\s\S]*?)(?=\(\d+\)\s+|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(section)) !== null) {
    const n = Number(m[1]);
    const text = (m[2] ?? "")
      .replace(/\(ESV\)\s*$/u, "")
      .replace(/\s+/g, " ")
      .trim();
    if (Number.isFinite(n) && text) footnotes.push({ n, text });
  }
  return { body: body.trim(), footnotes };
}

/**
 * Replace ESV `(n)` callouts with Local Bible Ref / markdown-webp `[^ref_n]`.
 * Only replaces markers that have a matching definition.
 */
export function toLocalBibleRefFootnoteMarks(
  text: string,
  footnotes: EsvFootnote[],
): string {
  if (!footnotes.length) return text;
  const known = new Set(footnotes.map((f) => f.n));
  return text.replace(/\((\d+)\)/g, (full, digits: string) => {
    const n = Number(digits);
    return known.has(n) ? `[^ref_${n}]` : full;
  });
}

/** Markdown footnote definitions (`[^ref_n]: …`). */
export function formatFootnoteDefinitions(footnotes: EsvFootnote[]): string {
  if (!footnotes.length) return "";
  return footnotes
    .slice()
    .sort((a, b) => a.n - b.n)
    .map((f) => `[^ref_${f.n}]: ${f.text}`)
    .join("\n");
}

/** Strip footnote callouts/defs so PDF slides stay clean. */
export function stripFootnotesForPdf(text: string): string {
  return text
    .split(/\n\nFootnotes\n\n/u)[0]!
    .replace(/\[\^ref_\d+\]/g, "")
    .replace(/\(\d+\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
