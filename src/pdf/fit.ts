import {
  COLUMN_GAP,
  DEFAULT_BODY_SIZE,
  FIXED_TITLE_SIZE,
  LINE_GAP,
  MAX_BODY_SIZE,
  MAX_CPL,
  MIN_BODY_SIZE,
  MIN_CPL,
  TARGET_CPL,
  normalizeColumns,
  type SlideBodyLayout,
  type SlideColumns,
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
  /** Optional right margin override (note-space presets). Defaults to marginX. */
  marginRight?: number;
  marginTop: number;
  marginBottom: number;
  /** Vertical space reserved under the body for footer + rule. */
  footerReserve: number;
}

export interface ColumnMetrics {
  columns: SlideColumns;
  gap: number;
  columnWidth: number;
  contentWidth: number;
}

export interface FitPlan {
  bodySize: number;
  /** Always FIXED_TITLE_SIZE — does not scale with body. */
  titleSize: number;
  /** Wrapped lines for the whole passage at bodySize. */
  lines: WrappedLine[];
  /** How many body lines fit in one column at this size. */
  linesPerColumn: number;
  /** linesPerColumn × columns — total body lines that fit on one page. */
  linesPerPage: number;
  pageCount: number;
  /** Estimated characters per line in one column at bodySize. */
  cpl: number;
  columns: SlideColumns;
  columnWidth: number;
  columnGap: number;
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

/** Content width and per-column measure for Bible-style columns. */
export function columnMetrics(
  geo: FitPageGeometry,
  columns: number,
): ColumnMetrics {
  const cols = normalizeColumns(columns);
  const marginRight = geo.marginRight ?? geo.marginX;
  const contentWidth = Math.max(40, geo.width - geo.marginX - marginRight);
  const gap = cols > 1 ? COLUMN_GAP : 0;
  const columnWidth = Math.max(
    40,
    (contentWidth - gap * (cols - 1)) / cols,
  );
  return { columns: cols, gap, columnWidth, contentWidth };
}

/** Reference single-column content width on standard landscape letter (792 - 96). */
const STANDARD_LANDSCAPE_CONTENT_WIDTH = 696;

/**
 * Scale CPL targets for multi-column measures so 2-col stays Bible-readable
 * (~50 CPL) instead of chasing full-page 100 CPL with tiny type.
 */
export function cplTargetsForColumns(columns: number): {
  target: number;
  min: number;
  max: number;
} {
  const cols = normalizeColumns(columns);
  if (cols === 1) {
    return { target: TARGET_CPL, min: MIN_CPL, max: MAX_CPL };
  }
  return {
    target: Math.max(40, Math.round(TARGET_CPL / cols)),
    min: Math.max(32, Math.round(MIN_CPL / cols)),
    max: Math.max(55, Math.round(MAX_CPL / cols)),
  };
}

/**
 * Scale CPL targets proportionally to the actual column width so portrait
 * pages and wide right-hand note margins keep readable type size instead of
 * shrinking to chase 100 CPL in a narrow column.
 */
export function cplTargetsForMeasure(
  columns: number,
  columnWidth: number,
): {
  target: number;
  min: number;
  max: number;
} {
  const cols = normalizeColumns(columns);
  const ratio = Math.min(1, Math.max(0.25, columnWidth / STANDARD_LANDSCAPE_CONTENT_WIDTH));
  if (cols === 1 && ratio >= 0.98) {
    return { target: TARGET_CPL, min: MIN_CPL, max: MAX_CPL };
  }
  return {
    target: Math.max(34, Math.round(TARGET_CPL * ratio)),
    min: Math.max(28, Math.round(MIN_CPL * ratio)),
    max: Math.max(44, Math.round(MAX_CPL * ratio)),
  };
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
 * Baseline size near target CPL for the column measure.
 * Short passages may grow larger from here to fill vertical space.
 */
export function bodySizeForTargetCpl(
  font: PdfFont,
  maxWidth: number,
  columns: number = 1,
): number {
  const targets = cplTargetsForMeasure(columns, maxWidth);
  let best = DEFAULT_BODY_SIZE;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let size = MIN_BODY_SIZE; size <= MAX_BODY_SIZE + 1e-9; size += 0.5) {
    const cpl = estimateCpl(font, size, maxWidth);
    let score = Math.abs(cpl - targets.target);
    if (cpl >= targets.min && cpl <= targets.max) score -= 500;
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
  /** Poetry books only — hanging verse gutter. Default false (prose flush). */
  hangingGutter?: boolean;
}): FitPlan {
  const layout = opts.layout ?? opts.style.bodyLayout;
  const titleSize = FIXED_TITLE_SIZE;
  const cols = normalizeColumns(opts.style.columns);
  const metrics = columnMetrics(opts.geo, cols);
  const maxWidth = metrics.columnWidth;
  const targets = cplTargetsForMeasure(cols, maxWidth);
  const passage = stripMarkdownArtifacts(opts.passage);
  const hangingGutter = opts.hangingGutter === true;

  const measure = (bodySize: number) => {
    const lines = wrapPassageForPdf(passage, layout, opts.bodyFont, bodySize, maxWidth, {
      shapedLines: opts.shapedLines,
      hangingGutter,
    });
    const lineCount = Math.max(1, lines.length);
    const perColumn = linesPerPageAt(opts.geo, bodySize, titleSize);
    const perPage = perColumn * cols;
    const pageCount = Math.max(1, Math.ceil(lineCount / perPage));
    const cpl = estimateCpl(opts.bodyFont, bodySize, maxWidth);
    return {
      bodySize,
      titleSize,
      lines,
      linesPerColumn: perColumn,
      linesPerPage: perPage,
      pageCount,
      cpl,
      columns: cols,
      columnWidth: metrics.columnWidth,
      columnGap: metrics.gap,
    };
  };

  if (!opts.style.autoFit) {
    const fixed = measure(DEFAULT_BODY_SIZE);
    return { ...fixed, fitted: false };
  }

  // 1) CPL baseline for the column measure.
  const baseSize = bodySizeForTargetCpl(opts.bodyFont, maxWidth, cols);
  let best = measure(baseSize);

  // 2) Short passages: grow body to fill the slide while staying on one page
  //    and keeping CPL ≥ min for this column count.
  if (best.pageCount === 1) {
    for (let size = baseSize + 0.5; size <= MAX_BODY_SIZE + 1e-9; size += 0.5) {
      const plan = measure(size);
      if (plan.pageCount > 1) break;
      if (plan.cpl < targets.min) break;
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
