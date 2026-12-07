import type { SlideBodyLayout } from "./style";

export type PdfFont = {
  widthOfTextAtSize: (t: string, s: number) => number;
};

/**
 * Prepare body text for wrapping according to layout mode.
 * ESV text usually arrives as `[n] …` blocks; biblical keeps internal newlines
 * (poetry / OT quote lines); verse-per-line forces one verse start per block;
 * paragraph collapses to flowing prose.
 */
export function preparePassageForLayout(
  passage: string,
  layout: SlideBodyLayout,
): string {
  const raw = passage.replace(/\r\n/g, "\n").trim();
  if (!raw) return "";

  if (layout === "paragraph") {
    return raw
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ");
  }

  // Split into verse-ish blocks on [n] markers while keeping remainder.
  const parts = raw.split(/(?=\[\d+\])/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return raw;

  if (layout === "verse-per-line") {
    return parts
      .map((block) =>
        block
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" "),
      )
      .join("\n");
  }

  // biblical: keep newlines inside each verse block (poetry / quote lines).
  return parts
    .map((block) =>
      block
        .split("\n")
        .map((l) => l.trimEnd())
        .join("\n")
        .trim(),
    )
    .join("\n");
}

export function wrapText(
  text: string,
  font: PdfFont,
  size: number,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const para of paragraphs) {
    if (para.trim() === "") {
      out.push("");
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        line = next;
      } else {
        if (line) out.push(line);
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          out.push(...hardWrap(word, font, size, maxWidth));
          line = "";
        } else {
          line = word;
        }
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function hardWrap(
  word: string,
  font: PdfFont,
  size: number,
  maxWidth: number,
): string[] {
  const chunks: string[] = [];
  let cur = "";
  for (const ch of word) {
    const next = cur + ch;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) cur = next;
    else {
      if (cur) chunks.push(cur);
      cur = ch;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function sanitizePdfText(s: string): string {
  return s
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}
