import {
  DEFAULT_BODY_SIZE,
  FIXED_TITLE_SIZE,
  LINE_GAP,
  MAX_BODY_SIZE,
  MAX_CPL,
  MIN_BODY_SIZE,
  MIN_CPL,
  TARGET_CPL,
  type SlideBodyLayout,
  type SlideStyle,
} from "./style";
import {
  wrapPassageForPdf,
  type PdfFont,
  type WrappedLine,
} from "./layout";
import type { FormattedLine } from "../util/passage-format";
import { stripMarkdownArtifacts } from "../util/strip-md";

export interface FitPageGeometry {
  width: number;
  height: number;
  marginX: number;
  marginTop: number;
  marginBottom: number;
  /** Vertical space reserved under the body for footer + rule. */
  footerReserve: number;
}

export interface FitPlan {
  bodySize: number;
  /** Always FIXED_TITLE_SIZE — does not scale with body. */
  titleSize: number;
  /** Wrapped lines for the whole passage at bodySize. */
  lines: WrappedLine[];
  /** How many body lines fit in the content box at this size. */
  linesPerPage: number;
  pageCount: number;
  /** Estimated characters per line at bodySize. */
  cpl: number;
  /** True when auto-fit chose a size. */
  fitted: boolean;
}

export function contentBoxHeight(
  geo: FitPageGeometry,
  titleSize: number,
): number {
  // Title block + rule + gap below rule ≈ titleSize + 14 + 28
  const titleBlock = titleSize + 42;
  const top = geo.marginTop + titleBlock;
  const bottom = geo.marginBottom + geo.footerReserve;
  return Math.max(0, geo.height - top - bottom);
}

export function linesPerPageAt(
  geo: FitPageGeometry,
  bodySize: number,
  titleSize: number,
): number {
  const box = contentBoxHeight(geo, titleSize);
  const lineHeight = bodySize * LINE_GAP;
  if (lineHeight <= 0) return 0;
  return Math.max(1, Math.floor(box / lineHeight));
}

/** Estimate characters that fit on one line at this size. */
export function estimateCpl(
  font: PdfFont,
  bodySize: number,
  maxWidth: number,
): number {
  const sample =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789";
  const avg = font.widthOfTextAtSize(sample, bodySize) / sample.length;
  if (!(avg > 0)) return TARGET_CPL;
  return maxWidth / avg;
}

/**
 * Baseline size near TARGET_CPL (80–120 preferred).
 * Short passages may grow larger from here to fill vertical space.
 */
export function bodySizeForTargetCpl(
  font: PdfFont,
  maxWidth: number,
): number {
  let best = DEFAULT_BODY_SIZE;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let size = MIN_BODY_SIZE; size <= MAX_BODY_SIZE + 1e-9; size += 0.5) {
    const cpl = estimateCpl(font, size, maxWidth);
    let score = Math.abs(cpl - TARGET_CPL);
    if (cpl >= MIN_CPL && cpl <= MAX_CPL) score -= 500;
    score += Math.abs(size - DEFAULT_BODY_SIZE) * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = size;
    }
  }
  return best;
}

export function planSlideFit(opts: {
  passage: string;
  style: SlideStyle;
  bodyFont: PdfFont;
  geo: FitPageGeometry;
  layout?: SlideBodyLayout;
  shapedLines?: FormattedLine[];
}): FitPlan {
  const layout = opts.layout ?? opts.style.bodyLayout;
  const titleSize = FIXED_TITLE_SIZE;
  const maxWidth = opts.geo.width - opts.geo.marginX * 2;
  const passage = stripMarkdownArtifacts(opts.passage);

  const measure = (bodySize: number) => {
    const lines = wrapPassageForPdf(
      passage,
      layout,
      opts.bodyFont,
      bodySize,
      maxWidth,
      opts.shapedLines,
    );
    const lineCount = Math.max(1, lines.length);
    const perPage = linesPerPageAt(opts.geo, bodySize, titleSize);
    const pageCount = Math.max(1, Math.ceil(lineCount / perPage));
    const cpl = estimateCpl(opts.bodyFont, bodySize, maxWidth);
    return {
      bodySize,
      titleSize,
      lines,
      linesPerPage: perPage,
      pageCount,
      cpl,
    };
  };

  if (!opts.style.autoFit) {
    const fixed = measure(DEFAULT_BODY_SIZE);
    return { ...fixed, fitted: false };
  }

  // 1) CPL baseline (~100) — comfortable line length for any passage length.
  const baseSize = bodySizeForTargetCpl(opts.bodyFont, maxWidth);
  let best = measure(baseSize);

  // 2) Short passages: grow body to fill the slide while staying on one page
  //    and keeping CPL ≥ MIN_CPL (don't stretch past readable width).
  if (best.pageCount === 1) {
    for (let size = baseSize + 0.5; size <= MAX_BODY_SIZE + 1e-9; size += 0.5) {
      const plan = measure(size);
      if (plan.pageCount > 1) break;
      if (plan.cpl < MIN_CPL) break;
      best = plan;
    }
  }

  return { ...best, fitted: true };
}

/** Split wrapped lines into page chunks (no silent drop). */
export function paginateLines(
  lines: WrappedLine[],
  linesPerPage: number,
): WrappedLine[][] {
  const per = Math.max(1, linesPerPage);
  const empty: WrappedLine = {
    text: "",
    runs: [{ kind: "text", text: "" }],
    indentPx: 0,
  };
  if (lines.length === 0) return [[empty]];
  const pages: WrappedLine[][] = [];
  for (let i = 0; i < lines.length; i += per) {
    pages.push(lines.slice(i, i + per));
  }
  return pages.length ? pages : [[empty]];
}
