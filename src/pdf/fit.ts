import {
  DEFAULT_BODY_SIZE,
  LINE_GAP,
  MAX_BODY_SIZE,
  MAX_TITLE_SIZE,
  MIN_BODY_SIZE,
  MIN_TITLE_SIZE,
  TITLE_BODY_RATIO,
  type SlideBodyLayout,
  type SlideStyle,
} from "./style";
import {
  preparePassageForLayout,
  sanitizePdfText,
  wrapText,
  type PdfFont,
} from "./layout";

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
  titleSize: number;
  /** Wrapped lines for the whole passage at bodySize. */
  lines: string[];
  /** How many body lines fit in the content box at this size. */
  linesPerPage: number;
  pageCount: number;
  /** True when auto-fit shrank/grew vs default. */
  fitted: boolean;
}

export function titleSizeForBody(bodySize: number): number {
  return Math.min(
    MAX_TITLE_SIZE,
    Math.max(MIN_TITLE_SIZE, Math.round(bodySize * TITLE_BODY_RATIO)),
  );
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

export function planSlideFit(opts: {
  passage: string;
  style: SlideStyle;
  bodyFont: PdfFont;
  geo: FitPageGeometry;
  layout?: SlideBodyLayout;
}): FitPlan {
  const layout = opts.layout ?? opts.style.bodyLayout;
  const prepared = preparePassageForLayout(
    sanitizePdfText(opts.passage),
    layout,
  );
  const maxWidth = opts.geo.width - opts.geo.marginX * 2;

  const measure = (bodySize: number) => {
    const titleSize = titleSizeForBody(bodySize);
    const lines = wrapText(prepared, opts.bodyFont, bodySize, maxWidth);
    // Empty lines still consume vertical space.
    const lineCount = Math.max(1, lines.length);
    const perPage = linesPerPageAt(opts.geo, bodySize, titleSize);
    const pageCount = Math.max(1, Math.ceil(lineCount / perPage));
    return { bodySize, titleSize, lines, linesPerPage: perPage, pageCount };
  };

  if (!opts.style.autoFit) {
    const fixed = measure(DEFAULT_BODY_SIZE);
    return { ...fixed, fitted: false };
  }

  // Prefer a single page at the largest readable size.
  let bestSingle: ReturnType<typeof measure> | null = null;
  for (let size = MAX_BODY_SIZE; size >= MIN_BODY_SIZE; size -= 0.5) {
    const plan = measure(size);
    if (plan.pageCount === 1) {
      bestSingle = plan;
      break;
    }
  }
  if (bestSingle) {
    return { ...bestSingle, fitted: true };
  }

  // Full chapter (e.g. Hebrews 1) may need multiple pages at minimum size —
  // never silently truncate later verses.
  const multi = measure(MIN_BODY_SIZE);
  return { ...multi, fitted: true };
}

/** Split wrapped lines into page chunks (no silent drop). */
export function paginateLines(
  lines: string[],
  linesPerPage: number,
): string[][] {
  const per = Math.max(1, linesPerPage);
  if (lines.length === 0) return [[""]];
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += per) {
    pages.push(lines.slice(i, i + per));
  }
  return pages.length ? pages : [[""]];
}
