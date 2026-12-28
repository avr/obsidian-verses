/** PDF slide appearance (plugin settings → generator). */

export type SlideFontFamily = "serif" | "sans";
export type SlideBodyLayout = "verse-per-line" | "paragraph" | "biblical";
/** Bible-style columns on the citation PDF (1 default). */
export type SlideColumns = 1 | 2 | 3;
export type SlideOrientation = "landscape" | "portrait";
/**
 * Right-hand handwriting room on the PDF (for FineNotes Apple Pencil notes):
 * - standard: symmetrical margins (full page width for scripture)
 * - notes-right: ~35% right margin separated by a subtle guide rule
 * - half-notes: 50% right half reserved for handwriting notes
 */
export type SlideMarginPreset = "standard" | "notes-right" | "half-notes";

export interface SlideStyle {
  /** Grow/shrink body text targeting readable CPL (default on). */
  autoFit: boolean;
  fontFamily: SlideFontFamily;
  /** LATB-like all-caps title. */
  titleAllCaps: boolean;
  bodyLayout: SlideBodyLayout;
  /** Column count for body text (1–3). */
  columns: SlideColumns;
  /** Page orientation (landscape default). */
  orientation: SlideOrientation;
  /** Right-hand note-taking space preset (standard default). */
  marginPreset: SlideMarginPreset;
  /**
   * Draw the Crossway ESV copyright footer on citation PDFs (default on).
   * Off reclaims footer space for body text; chapter Markdown still attributes.
   */
  showCopyright: boolean;
  /** Hex colors `#rrggbb`. */
  backgroundColor: string;
  textColor: string;
}

export const DEFAULT_SLIDE_STYLE: SlideStyle = {
  autoFit: true,
  fontFamily: "serif",
  titleAllCaps: true,
  bodyLayout: "biblical",
  columns: 1,
  orientation: "landscape",
  marginPreset: "standard",
  showCopyright: true,
  backgroundColor: "#f7f4ef",
  textColor: "#1a1a1a",
};

export interface SlideColorPreset {
  id: string;
  label: string;
  backgroundColor: string;
  textColor: string;
}

export const SLIDE_COLOR_PRESETS: readonly SlideColorPreset[] = [
  {
    id: "warm-paper",
    label: "Warm paper",
    backgroundColor: "#f7f4ef",
    textColor: "#1a1a1a",
  },
  {
    id: "white",
    label: "Pure white",
    backgroundColor: "#ffffff",
    textColor: "#111111",
  },
  {
    id: "sepia",
    label: "Sepia",
    backgroundColor: "#f3ead8",
    textColor: "#2b2118",
  },
  {
    id: "dark",
    label: "Dark charcoal",
    backgroundColor: "#1a1a1a",
    textColor: "#f0f0f0",
  },
  {
    id: "oled",
    label: "Midnight black",
    backgroundColor: "#0e1116",
    textColor: "#e6edf3",
  },
];

export function matchColorPreset(
  backgroundColor: string,
  textColor: string,
): string {
  const bg = backgroundColor.trim().toLowerCase();
  const fg = textColor.trim().toLowerCase();
  const hit = SLIDE_COLOR_PRESETS.find(
    (p) =>
      p.backgroundColor.toLowerCase() === bg &&
      p.textColor.toLowerCase() === fg,
  );
  return hit ? hit.id : "custom";
}

/** Gap between columns in PDF points. */
export const COLUMN_GAP = 22;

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

export function normalizeColumns(value: unknown): SlideColumns {
  const n = typeof value === "number" ? value : Number(value);
  if (n === 2 || n === 3) return n;
  return 1;
}

export function normalizeOrientation(value: unknown): SlideOrientation {
  return value === "portrait" ? "portrait" : "landscape";
}

export function normalizeMarginPreset(value: unknown): SlideMarginPreset {
  if (value === "notes-right" || value === "half-notes") return value;
  return "standard";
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
  s.columns = normalizeColumns(s.columns);
  s.orientation = normalizeOrientation(s.orientation);
  s.marginPreset = normalizeMarginPreset(s.marginPreset);
  if (typeof s.autoFit !== "boolean") s.autoFit = true;
  if (typeof s.titleAllCaps !== "boolean") s.titleAllCaps = true;
  if (typeof s.showCopyright !== "boolean") s.showCopyright = true;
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
