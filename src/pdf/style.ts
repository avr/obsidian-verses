/** PDF slide appearance (plugin settings → generator). */

export type SlideFontFamily = "serif" | "sans";
export type SlideBodyLayout = "verse-per-line" | "paragraph" | "biblical";

export interface SlideStyle {
  /** Grow/shrink body text to fill most of the page (default on). */
  autoFit: boolean;
  fontFamily: SlideFontFamily;
  /** LATB-like all-caps title. */
  titleAllCaps: boolean;
  bodyLayout: SlideBodyLayout;
  /** Hex colors `#rrggbb`. */
  backgroundColor: string;
  textColor: string;
}

export const DEFAULT_SLIDE_STYLE: SlideStyle = {
  autoFit: true,
  fontFamily: "serif",
  titleAllCaps: true,
  bodyLayout: "biblical",
  backgroundColor: "#f7f4ef",
  textColor: "#1a1a1a",
};

export const MIN_BODY_SIZE = 9;
export const MAX_BODY_SIZE = 36;
export const DEFAULT_BODY_SIZE = 18;
export const TITLE_BODY_RATIO = 1.15;
export const MIN_TITLE_SIZE = 12;
export const MAX_TITLE_SIZE = 28;
export const LINE_GAP = 1.35;
export const FOOTER_SIZE = 8;

export function parseHexColor(
  hex: string,
  fallback: { r: number; g: number; b: number },
): { r: number; g: number; b: number } {
  const m = hex.trim().match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return fallback;
  const n = Number.parseInt(m[1]!, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

export function normalizeSlideStyle(
  partial?: Partial<SlideStyle> | null,
): SlideStyle {
  const s = { ...DEFAULT_SLIDE_STYLE, ...(partial ?? {}) };
  if (s.fontFamily !== "serif" && s.fontFamily !== "sans") s.fontFamily = "serif";
  if (
    s.bodyLayout !== "verse-per-line" &&
    s.bodyLayout !== "paragraph" &&
    s.bodyLayout !== "biblical"
  ) {
    s.bodyLayout = "biblical";
  }
  if (typeof s.autoFit !== "boolean") s.autoFit = true;
  if (typeof s.titleAllCaps !== "boolean") s.titleAllCaps = true;
  if (!/^#?[0-9a-fA-F]{6}$/.test(s.backgroundColor.trim())) {
    s.backgroundColor = DEFAULT_SLIDE_STYLE.backgroundColor;
  } else if (!s.backgroundColor.startsWith("#")) {
    s.backgroundColor = `#${s.backgroundColor}`;
  }
  if (!/^#?[0-9a-fA-F]{6}$/.test(s.textColor.trim())) {
    s.textColor = DEFAULT_SLIDE_STYLE.textColor;
  } else if (!s.textColor.startsWith("#")) {
    s.textColor = `#${s.textColor}`;
  }
  return s;
}
