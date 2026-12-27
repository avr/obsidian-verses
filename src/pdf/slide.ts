import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { ESV_ATTRIBUTION } from "../util/attribution";
import { isPoetryBook } from "../util/books";
import type { FormattedLine } from "../util/passage-format";
import {
  blendColor,
  lighterInk,
  VERSE_GAP_RATIO,
  VERSE_LIFT_RATIO,
  VERSE_SIZE_RATIO,
  type RgbColor,
  type TextRun,
} from "../util/verse-marks";
import { paginateLines, planSlideFit, type FitPageGeometry } from "./fit";
import {
  sanitizePdfText,
  VERSE_GUTTER_PX,
  wrapText,
  type WrappedLine,
} from "./layout";
import {
  DEFAULT_SLIDE_STYLE,
  FIXED_TITLE_SIZE,
  FOOTER_SIZE,
  LINE_GAP,
  normalizeSlideStyle,
  parseHexColor,
  type SlideMarginPreset,
  type SlideStyle,
} from "./style";

export interface SlidePdfInput {
  canonical: string;
  passage: string;
  /** Landscape letter-ish for note room; default true. */
  landscape?: boolean;
  style?: Partial<SlideStyle>;
  /** HTML poetry fidelity lines when available. */
  shapedLines?: FormattedLine[];
}

export interface SlidePdfResult {
  bytes: Uint8Array;
  pageCount: number;
  bodySize: number;
  titleSize: number;
  fitted: boolean;
  columns: number;
}

const PAGE_W = 792; // landscape letter
const PAGE_H = 612;
/**
 * Side margin. Poetry books also reserve VERSE_GUTTER_PX inside the column
 * so hanging verse numbers sit outside the half-line measure.
 */
const MARGIN_X = 48;
const MARGIN_TOP = 44;
/** Bottom margin when the ESV copyright footer is drawn. */
const MARGIN_BOTTOM_WITH_FOOTER = 68;
/** Bottom margin when copyright is hidden (more room for body). */
const MARGIN_BOTTOM_NO_FOOTER = 36;
const FOOTER_RESERVE = 36;

const FALLBACK_PAPER: RgbColor = { r: 247 / 255, g: 244 / 255, b: 239 / 255 };
const FALLBACK_INK: RgbColor = { r: 26 / 255, g: 26 / 255, b: 26 / 255 };

/**
 * Derive subtle rule, footer, and verse-number colors from the active paper
 * and ink so both light paper and dark-mode PDFs preserve readable contrast.
 */
export function slideChromeColors(
  paper: RgbColor,
  ink: RgbColor,
): { verse: RgbColor; muted: RgbColor; rule: RgbColor } {
  return {
    verse: lighterInk(ink, 0.45, paper),
    muted: blendColor(ink, paper, 0.35),
    rule: blendColor(paper, ink, 0.22),
  };
}

/**
 * Build a LATB-style verse PDF.
 * Title size is fixed across pages/passages. Body auto-fits.
 * Biblical layout preserves ESV paragraphs + modest poetry indent
 * (not verse-per-line). Hanging verse gutters apply only on poetry books
 * (Psalm and similar); prose (Romans, …) is flush left with inline verses.
 * Multi-column pages fill left → right, then next page.
 */
export async function buildVerseSlidePdf(
  input: SlidePdfInput,
): Promise<Uint8Array> {
  const result = await buildVerseSlidePdfDetailed(input);
  return result.bytes;
}

/** Right margin width for the active note-space preset. */
export function rightMarginForPreset(
  pageWidth: number,
  preset: SlideMarginPreset,
): number {
  if (preset === "notes-right") return Math.round(pageWidth * 0.35);
  if (preset === "half-notes") return Math.round(pageWidth * 0.5);
  return MARGIN_X;
}

export async function buildVerseSlidePdfDetailed(
  input: SlidePdfInput,
): Promise<SlidePdfResult> {
  const style = normalizeSlideStyle(input.style ?? DEFAULT_SLIDE_STYLE);
  const showCopyright = style.showCopyright !== false;
  const marginBottom = showCopyright
    ? MARGIN_BOTTOM_WITH_FOOTER
    : MARGIN_BOTTOM_NO_FOOTER;
  const footerReserve = showCopyright ? FOOTER_RESERVE : 0;
  const landscape = input.landscape ?? style.orientation !== "portrait";
  const width = landscape ? PAGE_W : PAGE_H;
  const height = landscape ? PAGE_H : PAGE_W;
  const marginRight = rightMarginForPreset(width, style.marginPreset);
  const noteDividerX =
    style.marginPreset === "standard" ? null : width - marginRight + 16;

  const doc = await PDFDocument.create();
  const isSans = style.fontFamily === "sans";
  const bodyFont = await doc.embedFont(
    isSans ? StandardFonts.Helvetica : StandardFonts.TimesRoman,
  );
  const titleFont = await doc.embedFont(
    isSans ? StandardFonts.HelveticaBold : StandardFonts.TimesRomanBold,
  );
  const footerFont = isSans
    ? bodyFont
    : showCopyright
      ? await doc.embedFont(StandardFonts.Helvetica)
      : bodyFont;

  const geo: FitPageGeometry = {
    width,
    height,
    marginX: MARGIN_X,
    marginRight,
    marginTop: MARGIN_TOP,
    marginBottom,
    footerReserve,
  };

  const hangingGutter = isPoetryBook(input.canonical);
  const plan = planSlideFit({
    passage: input.passage,
    style,
    bodyFont,
    geo,
    shapedLines: input.shapedLines,
    hangingGutter,
  });
  const pages = paginateLines(plan.lines, plan.linesPerPage);

  const paper = parseHexColor(style.backgroundColor, FALLBACK_PAPER);
  const ink = parseHexColor(style.textColor, FALLBACK_INK);
  const chrome = slideChromeColors(paper, ink);
  const paperRgb = rgb(paper.r, paper.g, paper.b);
  const inkRgb = rgb(ink.r, ink.g, ink.b);
  const verseRgb = rgb(chrome.verse.r, chrome.verse.g, chrome.verse.b);
  const mutedRgb = rgb(chrome.muted.r, chrome.muted.g, chrome.muted.b);
  const ruleRgb = rgb(chrome.rule.r, chrome.rule.g, chrome.rule.b);

  let title = sanitizePdfText(input.canonical);
  if (style.titleAllCaps) title = title.toUpperCase();

  const contentWidth = width - MARGIN_X - marginRight;
  const lineHeight = plan.bodySize * LINE_GAP;
  const titleSize = FIXED_TITLE_SIZE;
  const columns = plan.columns;
  const columnWidth = plan.columnWidth;
  const columnGap = plan.columnGap;
  const linesPerColumn = plan.linesPerColumn;

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const page = doc.addPage([width, height]);
    drawPageChrome({
      page,
      width,
      height,
      title:
        pages.length > 1 ? `${title}  (${pageIndex + 1}/${pages.length})` : title,
      titleSize,
      titleFont,
      paperRgb,
      inkRgb,
      mutedRgb,
      ruleRgb,
      footerFont,
      maxWidth: contentWidth,
      showCopyright,
      marginBottom,
      noteDividerX,
    });

    const ruleY = height - MARGIN_TOP - titleSize - 14;
    const bodyTop = ruleY - 28;
    const bodyBottom = marginBottom + footerReserve;

    const pageLines = pages[pageIndex]!;
    for (let col = 0; col < columns; col++) {
      const start = col * linesPerColumn;
      const colLines = pageLines.slice(start, start + linesPerColumn);
      const colX = MARGIN_X + col * (columnWidth + columnGap);
      let y = bodyTop;

      if (col > 0) {
        const ruleX = colX - columnGap / 2;
        page.drawLine({
          start: { x: ruleX, y: bodyBottom },
          end: { x: ruleX, y: bodyTop },
          thickness: 0.6,
          color: ruleRgb,
        });
      }

      for (const line of colLines) {
        if (y - lineHeight < bodyBottom) break;
        if (
          line.text !== "" ||
          (line.runs?.length ?? 0) > 0 ||
          line.hangingVerse != null ||
          line.chapterHeading != null
        ) {
          drawBodyLine({
            page,
            line,
            colX,
            baseline: y - plan.bodySize,
            bodySize: plan.bodySize,
            bodyFont,
            titleFont,
            inkRgb,
            verseRgb,
          });
        }
        y -= lineHeight;
      }
    }
  }

  const bytes = await doc.save();
  return {
    bytes,
    pageCount: pages.length,
    bodySize: plan.bodySize,
    titleSize,
    fitted: plan.fitted,
    columns,
  };
}

/**
 * Draw one wrapped line. Poetry books: hanging verse in gutter + indent.
 * Prose: flush left, all verses inline.
 */
function drawBodyLine(opts: {
  page: PDFPage;
  line: WrappedLine;
  colX: number;
  baseline: number;
  bodySize: number;
  bodyFont: PDFFont;
  titleFont: PDFFont;
  inkRgb: ReturnType<typeof rgb>;
  verseRgb: ReturnType<typeof rgb>;
}): void {
  const gutter =
    opts.line.gutterPx ??
    (opts.line.hangingVerse != null ? VERSE_GUTTER_PX : 0);

  if (opts.line.chapterHeading != null) {
    const label = opts.line.text || `Chapter ${opts.line.chapterHeading}`;
    opts.page.drawText(label, {
      x: opts.colX + gutter,
      y: opts.baseline,
      size: Math.max(10, opts.bodySize * 0.95),
      font: opts.titleFont,
      color: opts.inkRgb,
    });
    return;
  }

  const runs: TextRun[] =
    opts.line.runs?.length
      ? opts.line.runs
      : [{ kind: "text", text: opts.line.text }];
  const verseSize = opts.bodySize * VERSE_SIZE_RATIO;
  const verseLift = opts.bodySize * VERSE_LIFT_RATIO;
  const verseGap = opts.bodySize * VERSE_GAP_RATIO;
  const textOrigin = opts.colX + gutter + opts.line.indentPx;

  if (opts.line.hangingVerse != null && gutter > 0) {
    const label = String(opts.line.hangingVerse);
    const numW = opts.bodyFont.widthOfTextAtSize(label, verseSize);
    // Right-align in the gutter so numbers sit just outside the text column.
    const numX = Math.max(
      opts.colX,
      opts.colX + gutter - numW - Math.max(2, verseGap),
    );
    opts.page.drawText(label, {
      x: numX,
      y: opts.baseline + verseLift,
      size: verseSize,
      font: opts.bodyFont,
      color: opts.verseRgb,
    });
  }

  let x = textOrigin;
  for (const run of runs) {
    if (run.kind === "verse") {
      const label = String(run.n);
      opts.page.drawText(label, {
        x,
        y: opts.baseline + verseLift,
        size: verseSize,
        font: opts.bodyFont,
        color: opts.verseRgb,
      });
      x += opts.bodyFont.widthOfTextAtSize(label, verseSize) + verseGap;
      continue;
    }
    if (!run.text) continue;
    opts.page.drawText(run.text, {
      x,
      y: opts.baseline,
      size: opts.bodySize,
      font: opts.bodyFont,
      color: opts.inkRgb,
    });
    x += opts.bodyFont.widthOfTextAtSize(run.text, opts.bodySize);
  }
}

function drawPageChrome(opts: {
  page: PDFPage;
  width: number;
  height: number;
  title: string;
  titleSize: number;
  titleFont: PDFFont;
  paperRgb: ReturnType<typeof rgb>;
  inkRgb: ReturnType<typeof rgb>;
  mutedRgb: ReturnType<typeof rgb>;
  ruleRgb: ReturnType<typeof rgb>;
  footerFont: PDFFont;
  maxWidth: number;
  showCopyright: boolean;
  marginBottom: number;
  noteDividerX: number | null;
}): void {
  const { page, width, height } = opts;
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: opts.paperRgb,
  });

  page.drawText(opts.title, {
    x: MARGIN_X,
    y: height - MARGIN_TOP - opts.titleSize,
    size: opts.titleSize,
    font: opts.titleFont,
    color: opts.inkRgb,
  });

  const ruleY = height - MARGIN_TOP - opts.titleSize - 14;
  page.drawLine({
    start: { x: MARGIN_X, y: ruleY },
    end: { x: width - MARGIN_X, y: ruleY },
    thickness: 1,
    color: opts.ruleRgb,
  });

  if (opts.noteDividerX != null) {
    page.drawLine({
      start: { x: opts.noteDividerX, y: MARGIN_BOTTOM_NO_FOOTER },
      end: { x: opts.noteDividerX, y: ruleY - 12 },
      thickness: 0.75,
      color: opts.ruleRgb,
    });
  }

  if (!opts.showCopyright) return;

  const footerLines = wrapText(
    ESV_ATTRIBUTION,
    opts.footerFont,
    FOOTER_SIZE,
    opts.maxWidth,
  );
  const footerTop = opts.marginBottom - 8;
  page.drawLine({
    start: { x: MARGIN_X, y: footerTop + 18 },
    end: { x: MARGIN_X + opts.maxWidth, y: footerTop + 18 },
    thickness: 0.75,
    color: opts.ruleRgb,
  });
  let fy = footerTop + 6;
  for (const line of footerLines.slice(0, 3)) {
    page.drawText(line, {
      x: MARGIN_X,
      y: fy - FOOTER_SIZE,
      size: FOOTER_SIZE,
      font: opts.footerFont,
      color: opts.mutedRgb,
    });
    fy -= FOOTER_SIZE * 1.35;
  }
}
