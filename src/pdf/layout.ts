import type { SlideBodyLayout } from "./style";
import {
  linesForLayout,
  type FormattedLine,
} from "../util/passage-format";

export type PdfFont = {
  widthOfTextAtSize: (t: string, s: number) => number;
};

export interface WrappedLine {
  text: string;
  /** Extra left offset in PDF points for poetry / quotes. */
  indentPx: number;
}

/** Points of left inset per poetry indent level (modest — not raw ESV spaces). */
export const INDENT_PX_PER_LEVEL = 18;

/**
 * Prepare + wrap passage for PDF. Biblical keeps ESV paragraph/poetry
 * structure; verse-per-line forces one verse start per block.
 */
export function wrapPassageForPdf(
  passage: string,
  layout: SlideBodyLayout,
  font: PdfFont,
  size: number,
  maxWidth: number,
): WrappedLine[] {
  const prepared = linesForLayout(sanitizePdfText(passage), layout);
  const out: WrappedLine[] = [];
  for (const line of prepared) {
    if (line.text === "") {
      out.push({ text: "", indentPx: 0 });
      continue;
    }
    const indentPx = line.indent * INDENT_PX_PER_LEVEL;
    const width = Math.max(40, maxWidth - indentPx);
    const wrapped = wrapText(line.text, font, size, width);
    for (const w of wrapped) {
      out.push({ text: w, indentPx });
    }
  }
  return out;
}

/** @deprecated Prefer wrapPassageForPdf; kept for footer wrapping. */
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

export type { FormattedLine };
