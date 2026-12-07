import type { EsvCrossref } from "../esv/crossrefs";
import { applyCrossrefsToMarkdown } from "../esv/crossrefs";
import type { EsvFootnote } from "../esv/footnotes";
import {
  formatFootnoteDefinitions,
  toLocalBibleRefFootnoteMarks,
} from "../esv/footnotes";
import { formatShapedLinesForMarkdown } from "../esv/poetry-html";
import { toLocalBibleRefVerseMarks } from "./verse-marks";

/**
 * Shared ESV passage normalization for PDF slides and chapter Markdown.
 *
 * Chapter Markdown follows Local Bible Ref / markdown-webp
 * (Romans 8 + Psalms 18 raw samples):
 * - `<sup>n</sup>` verse marks
 * - poetry as continuous `>` lines (Psalms 18)
 * - `[^ref_n]` for ESV footnotes / crossrefs when present
 * PDF slides stay LATB (separate pipeline; still uses `[n]` runs).
 */

export interface FormattedLine {
  text: string;
  indent: number;
}

const MAX_INDENT_LEVEL = 2;

export function indentLevelFromLeadingSpaces(spaces: number): number {
  if (spaces < 4) return 0;
  return Math.min(MAX_INDENT_LEVEL, Math.max(1, Math.round(spaces / 4)));
}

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

export interface FormatMarkdownOptions {
  chapter?: number;
  footnotes?: EsvFootnote[];
  crossrefs?: EsvCrossref[];
  /** HTML poetry fidelity lines (`>` / `>>` / `>>>`). */
  shapedLines?: FormattedLine[];
}

/**
 * Local Bible Ref / markdown-webp chapter body.
 * Spec examples: Romans 8 (prose + quote block), Psalms 18 (all `>` poetry).
 * With shapedLines: esv.org-style half-line indents as nested blockquotes.
 */
export function formatPassageForMarkdown(
  raw: string,
  chapterOrOpts?: number | FormatMarkdownOptions,
): string {
  const opts: FormatMarkdownOptions =
    typeof chapterOrOpts === "number"
      ? { chapter: chapterOrOpts }
      : (chapterOrOpts ?? {});
  const footnotes = opts.footnotes ?? [];

  let md: string;
  if (opts.shapedLines?.length) {
    const marked = opts.shapedLines.map((l) => ({
      ...l,
      text: l.text
        ? toLocalBibleRefFootnoteMarks(l.text, footnotes)
        : l.text,
    }));
    md = formatShapedLinesForMarkdown(
      marked,
      opts.chapter,
      toLocalBibleRefVerseMarks,
    );
  } else {
    const withFootnoteMarks = toLocalBibleRefFootnoteMarks(raw, footnotes);
    const lines = linesForBiblical(withFootnoteMarks);
    const mostlyPoetry =
      lines.filter((l) => l.text).length > 0 &&
      lines.filter((l) => l.text && l.indent > 0).length >=
        lines.filter((l) => l.text).length * 0.75;

    const out: string[] = [];
    let para: string[] = [];

    const flushPara = () => {
      if (para.length === 0) return;
      const text = toLocalBibleRefVerseMarks(para.join(" "));
      out.push(mostlyPoetry ? `> ${text}` : text);
      para = [];
    };

    for (const line of lines) {
      if (line.text === "") {
        flushPara();
        if (out.length && out[out.length - 1] !== "") out.push("");
        continue;
      }
      if (line.indent > 0 || mostlyPoetry) {
        flushPara();
        out.push(`> ${toLocalBibleRefVerseMarks(line.text)}`);
        continue;
      }
      para.push(line.text);
    }
    flushPara();

    md = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (opts.chapter != null && Number.isFinite(opts.chapter) && opts.chapter > 0) {
      md = prependChapterNumber(md, opts.chapter);
    }
  }

  const startAt =
    footnotes.reduce((max, f) => Math.max(max, f.n), 0) + 1;
  const applied = applyCrossrefsToMarkdown(
    md,
    opts.crossrefs ?? [],
    startAt,
  );
  md = applied.md;

  // Nested poetry chapter number: also allow >> / >>> first lines.

  const defs = [
    ...formatFootnoteDefinitions(footnotes).split("\n").filter(Boolean),
    ...applied.definitions,
  ];
  if (defs.length) {
    md = `${md}\n\n__FOOTNOTE_DEFS__\n${defs.join("\n")}`;
  }
  return md;
}

/** Insert `**N** ` before the first verse mark (prose or first blockquote line). */
export function prependChapterNumber(md: string, chapter: number): string {
  const tag = `**${chapter}** `;
  if (md.startsWith(">>> ")) return `>>> ${tag}${md.slice(4)}`;
  if (md.startsWith(">> ")) return `>> ${tag}${md.slice(3)}`;
  if (md.startsWith("> ")) return `> ${tag}${md.slice(2)}`;
  return tag + md;
}

/** Pull footnote defs stashed by formatPassageForMarkdown. */
export function peelFootnoteDefs(md: string): {
  body: string;
  definitions: string;
} {
  const marker = "\n\n__FOOTNOTE_DEFS__\n";
  const i = md.indexOf(marker);
  if (i === -1) return { body: md, definitions: "" };
  return {
    body: md.slice(0, i).trim(),
    definitions: md.slice(i + marker.length).trim(),
  };
}

export function biblicalHasInlineVerses(raw: string): boolean {
  const lines = linesForBiblical(raw);
  return lines.some(
    (l) => (l.text.match(/\[\d+\]/g) ?? []).length >= 2,
  );
}
