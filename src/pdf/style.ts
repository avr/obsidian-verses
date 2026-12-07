/** PDF slide appearance (plugin settings → generator). */

export type SlideFontFamily = "serif" | "sans";
export type SlideBodyLayout = "verse-per-line" | "paragraph" | "biblical";

export interface SlideStyle {
  /** Grow/shrink body text targeting readable CPL (default on). */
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
/** Allow short citations (e.g. Psalm 23:1-4) to grow and fill the slide. */
export const MAX_BODY_SIZE = 32;
export const DEFAULT_BODY_SIZE = 14;
/** Fixed title size — secondary to body (~½ of former 22pt). */
export const FIXED_TITLE_SIZE = 11;
/** Target readable characters per line for auto-fit baseline. */
export const TARGET_CPL = 100;
/** Floor when growing short passages (wider glyphs → fewer CPL). */
export const MIN_CPL = 80;
export const MAX_CPL = 120;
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
