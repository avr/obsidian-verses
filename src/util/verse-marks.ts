/** LATB-style verse markers: no brackets, superscript look. */

const SUPER: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
};

export type TextRun =
  | { kind: "text"; text: string }
  | { kind: "verse"; n: number };

/** Split a line into body text and verse-number runs (`[12]` → verse 12). */
export function parseRuns(text: string): TextRun[] {
  const re = /\[(\d+)\]/g;
  const out: TextRun[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      out.push({ kind: "text", text: text.slice(last, m.index) });
    }
    out.push({ kind: "verse", n: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out.length ? out : [{ kind: "text", text }];
}

/** Unicode superscript digits for Markdown / plain display. */
export function unicodeSuperscript(n: number): string {
  return String(n)
    .split("")
    .map((d) => SUPER[d] ?? d)
    .join("");
}

/** Replace `[n]` with Unicode superscripts (LATB PDF / plain display). */
export function toLatbVerseMarks(text: string): string {
  return text.replace(/\[(\d+)\]/g, (_m, digits: string) =>
    unicodeSuperscript(Number(digits)),
  );
}

/**
 * Local Bible Ref verse marks: `<sup>n</sup>` (always HTML, never bare digits
 * or leftover `[n]` — Obsidian Live Preview was inconsistent when poetry used
 * nested `>>` blockquotes around mixed marks).
 * @see https://github.com/c4mpbellsoup/local-bible-ref#bible-markdown-format
 */
export function toLocalBibleRefVerseMarks(text: string): string {
  return text
    .replace(/<sup>\s*(\d+)\s*<\/sup>/gi, "<sup>$1</sup>")
    .replace(/\[(\d+)\]/g, (_m, digits: string) => `<sup>${digits}</sup>`);
}

/** Verse glyph size relative to body (LATB ~ half / slightly larger). */
export const VERSE_SIZE_RATIO = 0.58;
/** Raise verse baseline as a fraction of body size. */
export const VERSE_LIFT_RATIO = 0.42;
/** Gap after a verse number before body text. */
export const VERSE_GAP_RATIO = 0.12;

export type RgbColor = { r: number; g: number; b: number };

const WHITE: RgbColor = { r: 1, g: 1, b: 1 };

/** Linearly blend `from` toward `toward` by `amount` in [0, 1]. */
export function blendColor(
  from: RgbColor,
  toward: RgbColor,
  amount: number,
): RgbColor {
  const a = Math.min(1, Math.max(0, amount));
  return {
    r: from.r + (toward.r - from.r) * a,
    g: from.g + (toward.g - from.g) * a,
    b: from.b + (toward.b - from.b) * a,
  };
}

/** Blend ink toward paper (white by default) for a softer verse mark. */
export function lighterInk(
  ink: RgbColor,
  amount = 0.42,
  paper: RgbColor = WHITE,
): RgbColor {
  return blendColor(ink, paper, amount);
}
