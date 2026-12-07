import { toLatbVerseMarks } from "./verse-marks";

/**
 * Shared ESV passage normalization for PDF slides and chapter Markdown.
 *
 * ESV text API uses leading spaces for paragraph first-lines (default 2) and
 * poetry (default 4 per level, up to ~40 for “Declares…”). Drawing those
 * literally creates a huge left gutter; in Markdown, ≥4 spaces become a code
 * block. We keep structure, not raw space counts.
 */

export interface FormattedLine {
  /** Visible text without leading indent spaces. */
  text: string;
  /** Poetry / quote indent level (0 = prose flush left). */
  indent: number;
}

const MAX_INDENT_LEVEL = 2;

/** Map raw ESV leading spaces → capped poetry level (paragraph 2-space → 0). */
export function indentLevelFromLeadingSpaces(spaces: number): number {
  if (spaces < 4) return 0;
  return Math.min(MAX_INDENT_LEVEL, Math.max(1, Math.round(spaces / 4)));
}

/**
 * Biblical layout lines: keep ESV paragraph + poetry breaks (do **not** force
 * a newline before every [n]). Strip paragraph first-line indents; cap poetry.
 */
export function linesForBiblical(raw: string): FormattedLine[] {
  const lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const out: FormattedLine[] = [];
  for (const line of lines) {
    const trimmedEnd = line.replace(/[ \t]+$/g, "");
    if (trimmedEnd.trim() === "") {
      out.push({ text: "", indent: 0 });
      continue;
    }
    const m = trimmedEnd.match(/^([ \t]*)(.*)$/);
    const spaces = (m?.[1] ?? "").replace(/\t/g, "    ").length;
    const body = (m?.[2] ?? trimmedEnd).trimEnd();
    out.push({
      text: body,
      indent: indentLevelFromLeadingSpaces(spaces),
    });
  }
  return collapseExtraBlanks(out);
}

/**
 * Verse-per-line: each [n] block starts a new line; internal newlines collapse.
 * Distinct from biblical (which keeps prose verses flowing in paragraphs).
 */
export function linesForVersePerLine(raw: string): FormattedLine[] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const parts = normalized
    .split(/(?=\[\d+\])/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return linesForBiblical(normalized);
  }
  return parts.map((block) => ({
    text: block.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim(),
    indent: 0,
  }));
}

/** Paragraph: one flowing prose block (no poetry line breaks). */
export function linesForParagraph(raw: string): FormattedLine[] {
  const text = raw
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((l) => l.replace(/^[ \t]+/, "").trim())
    .filter(Boolean)
    .join(" ");
  return text ? [{ text, indent: 0 }] : [{ text: "", indent: 0 }];
}

export type BodyLayoutMode = "biblical" | "verse-per-line" | "paragraph";

export function linesForLayout(
  raw: string,
  layout: BodyLayoutMode,
): FormattedLine[] {
  if (layout === "verse-per-line") return linesForVersePerLine(raw);
  if (layout === "paragraph") return linesForParagraph(raw);
  return linesForBiblical(raw);
}

function collapseExtraBlanks(lines: FormattedLine[]): FormattedLine[] {
  const out: FormattedLine[] = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line.text === "") {
      blankRun += 1;
      if (blankRun === 1) out.push(line);
      continue;
    }
    blankRun = 0;
    out.push(line);
  }
  while (out.length && out[0]!.text === "") out.shift();
  while (out.length && out[out.length - 1]!.text === "") out.pop();
  return out;
}

/**
 * Chapter Markdown body: prose paragraphs + poetry as blockquotes
 * (avoids 4-space code fences and bogus first-line indents).
 * Verse markers use Unicode superscripts (LATB-like, no brackets).
 */
export function formatPassageForMarkdown(raw: string): string {
  const lines = linesForBiblical(raw);
  const out: string[] = [];
  let para: string[] = [];

  const flushPara = () => {
    if (para.length === 0) return;
    out.push(toLatbVerseMarks(para.join(" ")));
    para = [];
  };

  for (const line of lines) {
    if (line.text === "") {
      flushPara();
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    if (line.indent > 0) {
      flushPara();
      out.push(`> ${toLatbVerseMarks(line.text)}`);
      continue;
    }
    para.push(line.text);
  }
  flushPara();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** True when biblical layout keeps multiple verses in one paragraph (not verse-per-line). */
export function biblicalHasInlineVerses(raw: string): boolean {
  const lines = linesForBiblical(raw);
  return lines.some(
    (l) => (l.text.match(/\[\d+\]/g) ?? []).length >= 2,
  );
}
