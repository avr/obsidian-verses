import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ESV_ATTRIBUTION } from "../util/attribution";

export interface SlidePdfInput {
  canonical: string;
  passage: string;
  /** Landscape letter-ish for note room; default true. */
  landscape?: boolean;
}

const PAGE_W = 792; // landscape letter
const PAGE_H = 612;
const MARGIN_X = 56;
const MARGIN_TOP = 48;
const MARGIN_BOTTOM = 72;
const TITLE_SIZE = 22;
const BODY_SIZE = 18;
const FOOTER_SIZE = 8;
const LINE_GAP = 1.55;

const PAPER = rgb(247 / 255, 244 / 255, 239 / 255);
const INK = rgb(26 / 255, 26 / 255, 26 / 255);
const RULE = rgb(200 / 255, 192 / 255, 180 / 255);
const MUTED = rgb(85 / 255, 85 / 255, 85 / 255);

/** Build a one-page LATB-style PDF (serif, warm paper, attribution footer). */
export async function buildVerseSlidePdf(input: SlidePdfInput): Promise<Uint8Array> {
  const landscape = input.landscape !== false;
  const width = landscape ? PAGE_W : PAGE_H;
  const height = landscape ? PAGE_H : PAGE_W;

  const doc = await PDFDocument.create();
  const page = doc.addPage([width, height]);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 0, y: 0, width, height, color: PAPER });

  const title = sanitizePdfText(input.canonical);
  page.drawText(title, {
    x: MARGIN_X,
    y: height - MARGIN_TOP - TITLE_SIZE,
    size: TITLE_SIZE,
    font: serifBold,
    color: INK,
  });

  const ruleY = height - MARGIN_TOP - TITLE_SIZE - 14;
  page.drawLine({
    start: { x: MARGIN_X, y: ruleY },
    end: { x: width - MARGIN_X, y: ruleY },
    thickness: 1,
    color: RULE,
  });

  const maxWidth = width - MARGIN_X * 2;
  const bodyTop = ruleY - 28;
  const bodyBottom = MARGIN_BOTTOM + 36;
  const lines = wrapText(sanitizePdfText(input.passage), serif, BODY_SIZE, maxWidth);
  const lineHeight = BODY_SIZE * LINE_GAP;
  let y = bodyTop;
  for (const line of lines) {
    if (y - lineHeight < bodyBottom) break;
    page.drawText(line, {
      x: MARGIN_X,
      y: y - BODY_SIZE,
      size: BODY_SIZE,
      font: serif,
      color: INK,
    });
    y -= lineHeight;
  }

  const footerLines = wrapText(ESV_ATTRIBUTION, sans, FOOTER_SIZE, maxWidth);
  const footerTop = MARGIN_BOTTOM - 8;
  page.drawLine({
    start: { x: MARGIN_X, y: footerTop + 18 },
    end: { x: width - MARGIN_X, y: footerTop + 18 },
    thickness: 0.75,
    color: RULE,
  });
  let fy = footerTop + 6;
  for (const line of footerLines.slice(0, 3)) {
    page.drawText(line, {
      x: MARGIN_X,
      y: fy - FOOTER_SIZE,
      size: FOOTER_SIZE,
      font: sans,
      color: MUTED,
    });
    fy -= FOOTER_SIZE * 1.35;
  }

  return doc.save();
}

function sanitizePdfText(s: string): string {
  // WinAnsi-safe-ish: drop characters StandardFonts can't encode.
  return s
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

function wrapText(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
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
  font: { widthOfTextAtSize: (t: string, s: number) => number },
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
