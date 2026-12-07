/**
 * Cross-references exist only on `/v3/passage/html/` (`include-crossrefs=true`).
 * HTML shape (from esv.org / API):
 *   <sup class="crossref"><a … data-passage="Romans 5:18" title="ch. 5:18">a</a></sup>
 * Text endpoint has no crossref param — omit cleanly when HTML is unavailable.
 */

import { resolveBookName } from "../util/books";

export interface EsvCrossref {
  /** Verse number within the chapter (from data-ref). */
  verse: number;
  /** Full passage strings from data-passage (may be several). */
  passages: string[];
}

/** Parse verse → crossref passages from ESV HTML. */
export function parseEsvHtmlCrossrefs(html: string): EsvCrossref[] {
  const out: EsvCrossref[] = [];
  const verseRe =
    /<span\b[^>]*\bclass="[^"]*\bverse\b[^"]*"[^>]*\bdata-ref="(\d+)"[^>]*>([\s\S]*?)<\/span>/gi;
  let vm: RegExpExecArray | null;
  while ((vm = verseRe.exec(html)) !== null) {
    const dataRef = Number(vm[1]);
    const inner = vm[2] ?? "";
    if (!Number.isFinite(dataRef)) continue;
    const verse = dataRef % 1000;
    if (verse < 1) continue;

    const passages: string[] = [];
    const xrefRe =
      /<sup\b[^>]*\bclass="[^"]*\bcrossref\b[^"]*"[^>]*>[\s\S]*?<a\b[^>]*\bdata-passage="([^"]+)"[^>]*>/gi;
    let xm: RegExpExecArray | null;
    while ((xm = xrefRe.exec(inner)) !== null) {
      for (const part of (xm[1] ?? "").split(/;\s*/)) {
        const p = part.trim();
        if (p) passages.push(p);
      }
    }
    if (passages.length) out.push({ verse, passages });
  }
  return out;
}

/**
 * Append `[^ref_N]` after the line that introduces `<sup>verse</sup>`,
 * and return new footnote definition lines linking to chapter files.
 * Numbering continues after `startAt` (usually last footnote n + 1).
 */
export function applyCrossrefsToMarkdown(
  md: string,
  crossrefs: EsvCrossref[],
  startAt: number,
): { md: string; definitions: string[] } {
  if (!crossrefs.length) return { md, definitions: [] };

  let next = Math.max(1, startAt);
  const definitions: string[] = [];
  let result = md;

  // One marker per verse (first occurrence of that verse's <sup>).
  const byVerse = new Map<number, string[]>();
  for (const cr of crossrefs) {
    const list = byVerse.get(cr.verse) ?? [];
    for (const p of cr.passages) {
      if (!list.includes(p)) list.push(p);
    }
    byVerse.set(cr.verse, list);
  }

  for (const [verse, passages] of [...byVerse.entries()].sort(
    (a, b) => a[0] - b[0],
  )) {
    const id = next++;
    const marker = `[^ref_${id}]`;
    const sup = `<sup>${verse}</sup>`;
    const idx = result.indexOf(sup);
    if (idx === -1) continue;

    // Insert after the first sentence-ish chunk on that verse's line.
    const lineStart = result.lastIndexOf("\n", idx) + 1;
    let lineEnd = result.indexOf("\n", idx);
    if (lineEnd === -1) lineEnd = result.length;
    const line = result.slice(lineStart, lineEnd);
    if (line.includes(marker)) continue;
    const inserted = `${line} ${marker}`;
    result = result.slice(0, lineStart) + inserted + result.slice(lineEnd);

    const links = passages
      .map((p) => markdownLinkForPassage(p))
      .filter(Boolean);
    if (links.length) {
      definitions.push(`[^ref_${id}]: ${links.join("; ")}`);
    }
  }

  return { md: result, definitions };
}

/** `Romans 5:18` → `[Romans 5:18](../Romans/Romans%205.md)` when parseable. */
export function markdownLinkForPassage(passage: string): string | null {
  const m = passage
    .trim()
    .match(
      /^((?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+(\d+)(?::\d+(?:[–-]\d+)?)?/i,
    );
  if (!m) return null;
  const book = resolveBookName(m[1] ?? "");
  if (!book) return null;
  const chapter = Number(m[2]);
  if (!Number.isFinite(chapter) || chapter < 1) return null;
  const file = `${book} ${chapter}.md`.replace(/ /g, "%20");
  const label = passage.trim();
  return `[${label}](../${book}/${file})`;
}
