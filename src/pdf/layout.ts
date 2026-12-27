import type { SlideBodyLayout } from "./style";
import {
  flushProseVerseStarts,
  linesForLayout,
  type FormattedLine,
} from "../util/passage-format";
import {
  parseRuns,
  VERSE_GAP_RATIO,
  VERSE_SIZE_RATIO,
  type TextRun,
} from "../util/verse-marks";

export type PdfFont = {
  widthOfTextAtSize: (t: string, s: number) => number;
};

export interface WrappedLine {
  /** Plain fallback (joined run text without brackets for tests). */
  text: string;
  runs: TextRun[];
  /** Extra left offset in PDF points for poetry / quotes (inside the text measure). */
  indentPx: number;
  /**
   * Reserved left gutter (poetry books only). Prose uses 0 so text is flush.
   * Set on every line in a hanging-gutter wrap so continuation lines align.
   */
  gutterPx?: number;
  /**
   * Verse number drawn in the left gutter (poetry books). Mid-line verses
   * and all prose verses stay inline superscript runs.
   */
  hangingVerse?: number;
  /** Chapter number drawn as a bold heading inside a chapter-range PDF. */
  chapterHeading?: number;
}

/** Points of left inset per poetry indent level (modest — not raw ESV spaces). */
export const INDENT_PX_PER_LEVEL = 18;

/**
 * Left gutter reserved for hanging verse numbers on poetry books so the
 * half-line measure left-aligns (numbers outside, not inline in the indent).
 * Unused for prose (Romans, …) — those stay flush with inline verses.
 */
export const VERSE_GUTTER_PX = 22;

function runWidth(run: TextRun, font: PdfFont, bodySize: number): number {
  if (run.kind === "verse") {
    const vs = bodySize * VERSE_SIZE_RATIO;
    return (
      font.widthOfTextAtSize(String(run.n), vs) + bodySize * VERSE_GAP_RATIO
    );
  }
  return font.widthOfTextAtSize(run.text, bodySize);
}

function runsWidth(runs: TextRun[], font: PdfFont, bodySize: number): number {
  return runs.reduce((sum, r) => sum + runWidth(r, font, bodySize), 0);
}

function runsToPlain(runs: TextRun[]): string {
  return runs
    .map((r) => (r.kind === "verse" ? String(r.n) : r.text))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Wrap a single logical line (already layout-prepared) into PDF lines,
 * measuring verse numbers at superscript size so wrap matches draw.
 */
export function wrapRuns(
  text: string,
  font: PdfFont,
  bodySize: number,
  maxWidth: number,
  indentPx: number,
): WrappedLine[] {
  const source = parseRuns(text);
  if (source.length === 1 && source[0]!.kind === "text" && source[0]!.text === "") {
    return [{ text: "", runs: [{ kind: "text", text: "" }], indentPx }];
  }

  // Expand text runs into words while keeping verse runs atomic.
  type Atom =
    | { kind: "verse"; n: number }
    | { kind: "word"; text: string }
    | { kind: "space" };

  const atoms: Atom[] = [];
  for (const run of source) {
    if (run.kind === "verse") {
      atoms.push({ kind: "verse", n: run.n });
      continue;
    }
    const parts = run.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) atoms.push({ kind: "space" });
      else atoms.push({ kind: "word", text: part });
    }
  }

  const lines: TextRun[][] = [[]];
  const push = (run: TextRun) => {
    lines[lines.length - 1]!.push(run);
  };
  const widthSoFar = () => runsWidth(lines[lines.length - 1]!, font, bodySize);

  for (const atom of atoms) {
    if (atom.kind === "space") {
      const cur = lines[lines.length - 1]!;
      if (cur.length === 0) continue;
      const last = cur[cur.length - 1]!;
      if (last.kind === "text") {
        if (!last.text.endsWith(" ")) last.text += " ";
      } else {
        push({ kind: "text", text: " " });
      }
      continue;
    }

    const nextRun: TextRun =
      atom.kind === "verse"
        ? { kind: "verse", n: atom.n }
        : { kind: "text", text: atom.text };
    const nextW = runWidth(nextRun, font, bodySize);
    const curW = widthSoFar();
    // Leading space width if we'd add a word after existing content
    const needBreak = curW > 0 && curW + nextW > maxWidth;

    if (needBreak) {
      // Trim trailing space on previous line
      const prev = lines[lines.length - 1]!;
      const last = prev[prev.length - 1];
      if (last?.kind === "text") last.text = last.text.replace(/\s+$/, "");
      if (last?.kind === "text" && last.text === "") prev.pop();
      lines.push([]);
    }

    if (nextRun.kind === "text") {
      const cur = lines[lines.length - 1]!;
      const last = cur[cur.length - 1];
      if (last?.kind === "text") last.text += nextRun.text;
      else push(nextRun);
    } else {
      push(nextRun);
    }
  }

  // Clean trailing spaces
  for (const line of lines) {
    const last = line[line.length - 1];
    if (last?.kind === "text") last.text = last.text.replace(/\s+$/, "");
    if (last?.kind === "text" && last.text === "") line.pop();
  }

  return lines
    .filter((line) => line.length > 0)
    .map((runs) => ({
      text: runsToPlain(runs),
      runs,
      indentPx,
    }));
}

export interface WrapPassageOptions {
  shapedLines?: FormattedLine[];
  /**
   * Poetry books only: peel leading `[n]` into a hanging gutter and reserve
   * VERSE_GUTTER_PX. Prose (default) keeps verses inline and flush left.
   */
  hangingGutter?: boolean;
}

/**
 * Prepare + wrap passage for PDF. Biblical keeps ESV paragraph/poetry
 * structure; verse-per-line forces one verse start per block.
 * With hangingGutter (poetry books): leading `[n]` → gutter; mid-line stay
 * inline. Without (prose): all verses stay inline; text flush to column.
 */
export function wrapPassageForPdf(
  passage: string,
  layout: SlideBodyLayout,
  font: PdfFont,
  size: number,
  maxWidth: number,
  shapedLinesOrOpts?: FormattedLine[] | WrapPassageOptions,
): WrappedLine[] {
  const opts: WrapPassageOptions = Array.isArray(shapedLinesOrOpts)
    ? { shapedLines: shapedLinesOrOpts }
    : (shapedLinesOrOpts ?? {});
  const hanging = opts.hangingGutter === true;
  const gutterPx = hanging ? VERSE_GUTTER_PX : 0;
  const rawPrepared =
    opts.shapedLines?.length ?
      opts.shapedLines.map((l) => ({
        text: sanitizePdfText(l.text),
        indent: l.indent,
        chapterHeading: l.chapterHeading,
      }))
    : linesForLayout(sanitizePdfText(passage), layout);
  // Prose slides: drop leftover poetry spaces on verse starts after a quote
  // (Romans 8:37). Poetry books keep hanging-gutter half-line indents.
  const prepared = hanging
    ? rawPrepared
    : flushProseVerseStarts(rawPrepared);
  const out: WrappedLine[] = [];
  const textMeasure = Math.max(40, maxWidth - gutterPx);
  for (const line of prepared) {
    if (line.chapterHeading != null) {
      const label = `Chapter ${line.chapterHeading}`;
      out.push({
        text: label,
        runs: [{ kind: "text", text: label }],
        indentPx: 0,
        gutterPx,
        chapterHeading: line.chapterHeading,
      });
      continue;
    }
    if (line.text === "") {
      out.push({
        text: "",
        runs: [{ kind: "text", text: "" }],
        indentPx: 0,
        gutterPx,
      });
      continue;
    }
    const indentPx = line.indent * INDENT_PX_PER_LEVEL;
    const width = Math.max(40, textMeasure - indentPx);
    if (hanging) {
      const peeled = peelLeadingVerse(line.text);
      const wrapped = wrapRuns(peeled.body, font, size, width, indentPx);
      for (const w of wrapped) w.gutterPx = gutterPx;
      if (wrapped.length && peeled.verse != null) {
        wrapped[0]!.hangingVerse = peeled.verse;
      }
      out.push(...wrapped);
    } else {
      const wrapped = wrapRuns(line.text, font, size, width, indentPx);
      for (const w of wrapped) w.gutterPx = 0;
      out.push(...wrapped);
    }
  }
  return out;
}

/** Pull a leading `[n]` off a logical line for the hanging gutter. */
export function peelLeadingVerse(text: string): {
  verse: number | null;
  body: string;
} {
  const m = /^\[(\d+)\]\s*/.exec(text);
  if (!m) return { verse: null, body: text };
  return { verse: Number(m[1]), body: text.slice(m[0].length) };
}

/** Footer / chrome wrapping (plain text, no verse runs). */
export function wrapText(
  text: string,
  font: PdfFont,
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
  font: PdfFont,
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

export function sanitizePdfText(s: string): string {
  return s
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

export type { FormattedLine };
