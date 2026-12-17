/**
 * Parse ESV `/v3/passage/html/` poetry structure into layout lines.
 *
 * API shape (fixtures / Crossway):
 *   <p class="block-indent">
 *     <span class="begin-line-group"></span>
 *     <span class="line"><b class="verse-num">1&nbsp;</b>…</span><br />
 *     <span class="indent line">…</span><br />
 *   </p>
 *
 * esv.org Reading skin often uses:
 *   <p class="line">…</p> / <p class="line indent">…</p>
 *
 * Indent levels: 0 = line, 1 = indent line, 2 = declares (far inset).
 */

import type { FormattedLine } from "../util/passage-format";

export function parseEsvHtmlToLines(html: string): FormattedLine[] {
  const cleaned = html
    .replace(/<div\b[^>]*\bclass="[^"]*\bfootnotes\b[^"]*"[^>]*>[\s\S]*$/i, "")
    .replace(/<p>\s*\(<a\b[^>]*\bclass="[^"]*\bcopyright\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, "")
    .replace(/\r\n/g, "\n");

  const out: FormattedLine[] = [];
  // Tokenize tags + text (same idea as Crossway HTML stream parsers).
  const tokens = cleaned.match(/<[^>]+>|[^<]+/g) ?? [];

  let pendingIndent = 0;
  let inPoetry = false;
  let inVerseNum = false;
  let inSkipHead = false;
  let verseNumBuf = "";
  let lineBuf = "";
  let lineHasContent = false;
  let pendingVerse: number | null = null;

  const classList = (tag: string): string[] => {
    const m = /\bclass="([^"]*)"/i.exec(tag);
    return m ? m[1]!.split(/\s+/).filter(Boolean) : [];
  };

  const flushLine = () => {
    const text = tidy(lineBuf);
    if (!lineHasContent && !text && pendingVerse == null) {
      lineBuf = "";
      return;
    }
    let body = text;
    if (pendingVerse != null) {
      body = `[${pendingVerse}] ${body}`.trim();
      pendingVerse = null;
    }
    out.push({ text: body, indent: inPoetry ? pendingIndent : 0 });
    lineBuf = "";
    lineHasContent = false;
    pendingIndent = inPoetry ? 0 : 0;
  };

  const appendText = (raw: string) => {
    const t = decodeEntities(raw);
    if (inSkipHead) return;
    if (inVerseNum) {
      verseNumBuf += t;
      return;
    }
    if (!t) return;
    // Skip solitary padding nbsp runs that only encode indent (already in class).
    if (/^[\s\u00a0]+$/.test(t) && !lineHasContent) return;
    lineBuf += t.replace(/\u00a0/g, " ");
    lineHasContent = true;
  };

  for (const token of tokens) {
    if (token[0] !== "<") {
      appendText(token);
      continue;
    }

    const close = /^<\//.test(token);
    const name = /^<\/?\s*([a-z0-9]+)/i.exec(token)?.[1]?.toLowerCase() ?? "";
    const cls = close ? [] : classList(token);

    if (name === "br") {
      flushLine();
      continue;
    }

    if (name === "h3" || name === "h4") {
      if (!close) {
        flushLine();
        inSkipHead = true;
      } else {
        inSkipHead = false;
      }
      continue;
    }

    if (name === "b") {
      if (!close && (cls.includes("verse-num") || cls.includes("chapter-num"))) {
        inVerseNum = true;
        verseNumBuf = "";
      } else if (close && inVerseNum) {
        inVerseNum = false;
        // "23:1" / "1" / "1:1" → verse number is the last integer group.
        const parts = verseNumBuf.match(/\d+/g);
        const n = parts?.length ? Number(parts[parts.length - 1]) : NaN;
        if (Number.isFinite(n) && n > 0) pendingVerse = n;
        verseNumBuf = "";
      }
      continue;
    }

    if (name === "span") {
      if (!close) {
        if (cls.includes("begin-line-group")) {
          inPoetry = true;
          if (out.length && out[out.length - 1]!.text !== "") {
            out.push({ text: "", indent: 0 });
          }
        } else if (cls.includes("end-line-group")) {
          flushLine();
          inPoetry = false;
          pendingIndent = 0;
        } else if (cls.includes("line")) {
          flushLine();
          inPoetry = true;
          if (cls.includes("declares")) pendingIndent = 2;
          else if (cls.includes("indent")) pendingIndent = 1;
          else pendingIndent = 0;
        } else if (cls.includes("indent") && !cls.includes("line")) {
          // rare
          pendingIndent = 1;
        }
      }
      continue;
    }

    if (name === "p") {
      if (!close) {
        flushLine();
        if (cls.includes("block-indent")) {
          inPoetry = true;
          pendingIndent = 0;
        } else if (cls.includes("line")) {
          inPoetry = true;
          if (cls.includes("indent")) pendingIndent = 1;
          else pendingIndent = 0;
        } else {
          inPoetry = false;
          pendingIndent = 0;
          // Prose paragraph break
          if (out.length && out[out.length - 1]!.text !== "") {
            out.push({ text: "", indent: 0 });
          }
        }
      } else {
        flushLine();
        if (cls.includes("block-indent") || inPoetry) {
          // keep poetry until end-line-group if present; p close ends p.line
          if (!cleaned.includes("begin-line-group")) {
            // p.line style: each p is one line
          }
        }
      }
      continue;
    }
  }

  flushLine();
  return collapseExtraBlanks(out);
}

/** Encode shaped lines as ESV-like text (`[n]` + leading spaces) for shared pipelines. */
export function shapedLinesToPassage(lines: FormattedLine[]): string {
  return lines
    .map((l) => {
      if (l.text === "") return "";
      const pad = l.indent > 0 ? " ".repeat(l.indent * 4) : "";
      return `${pad}${l.text}`;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Chapter-MD poetry pad. CommonMark treats 4+ leading U+0020 as a code block
 * (Romans 8 quote after v36 rendered monospace in 0.3.11). Use 2 ASCII spaces
 * for level 1; deeper levels add NBSP so we never start with 4+ U+0020.
 * No `>` blockquotes (orange quote rail).
 */
export function markdownPoetryPad(indent: number): string {
  if (indent <= 0) return "";
  if (indent === 1) return "  ";
  return "  " + "\u00a0".repeat((indent - 1) * 2);
}

/** Parse leading poetry pad from chapter MD (2-space, NBSP, or legacy 4-space). */
export function indentFromMarkdownPad(pad: string): number {
  if (!pad) return 0;
  const normalized = pad.replace(/\t/g, "    ");
  const ascii = (normalized.match(/ /g) ?? []).length;
  const nbsp = (normalized.match(/\u00a0/g) ?? []).length;
  if (nbsp > 0) {
    if (ascii === 2) return Math.min(2, 1 + Math.max(1, Math.round(nbsp / 2)));
    if (ascii === 0) return Math.min(2, Math.max(1, Math.round(nbsp / 2)));
  }
  if (ascii >= 4) {
    // Legacy 0.3.11: 4 ASCII spaces per half-line.
    return Math.min(2, Math.max(1, Math.round(ascii / 4)));
  }
  if (ascii >= 2) return Math.min(2, Math.max(1, Math.round(ascii / 2)));
  return 0;
}

/**
 * Markdown fidelity: plain indented poetry without code blocks or blockquotes.
 * Local Bible Ref still reads verses via `<sup>`.
 */
export function formatShapedLinesForMarkdown(
  lines: FormattedLine[],
  chapter?: number,
  toSup: (text: string) => string = (t) => t,
): string {
  const out: string[] = [];
  let first = true;
  for (const line of lines) {
    if (line.text === "") {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    let text = toSup(line.text);
    if (first && chapter != null && chapter > 0) {
      text = `**${chapter}** ${text}`;
      first = false;
    }
    out.push(`${markdownPoetryPad(line.indent)}${text}`);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Reverse chapter MD poetry into shaped lines.
 * Accepts 2-space / NBSP indents (current), legacy 4-space, and `>` / `>>` caches.
 */
export function shapedLinesFromMarkdownPoetry(body: string): FormattedLine[] | null {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const out: FormattedLine[] = [];
  let sawNested = false;
  let sawQuote = false;
  let sawSpaceIndent = false;
  for (const line of lines) {
    if (/^[ \t]*$/.test(line)) {
      out.push({ text: "", indent: 0 });
      continue;
    }
    if (line.startsWith(">>> ")) {
      sawNested = true;
      sawQuote = true;
      out.push({ text: line.slice(4), indent: 2 });
    } else if (line.startsWith(">> ")) {
      sawNested = true;
      sawQuote = true;
      out.push({ text: line.slice(3), indent: 1 });
    } else if (line.startsWith("> ")) {
      sawQuote = true;
      out.push({ text: line.slice(2), indent: 0 });
    } else if (line.startsWith(">")) {
      sawQuote = true;
      out.push({ text: line.slice(1).trimStart(), indent: 0 });
    } else {
      const m = line.match(/^([ \t\u00a0]*)(.*)$/);
      const indent = indentFromMarkdownPad(m?.[1] ?? "");
      if (indent > 0) sawSpaceIndent = true;
      if (indent >= 1) sawNested = true;
      out.push({ text: (m?.[2] ?? line).trimEnd(), indent });
    }
  }
  // HTML-fidelity when nested half-lines exist (space indent or legacy quotes).
  if (sawQuote && sawNested) return collapseExtraBlanks(out);
  if (sawSpaceIndent && sawNested) return collapseExtraBlanks(out);
  return null;
}

/**
 * Keep shaped lines that belong to verses in [start, end].
 * A line can hold several `[n]` markers (one ESV paragraph) or none
 * (poetry half-line continuing the previous verse). Do not drop a paragraph
 * whose first marker is mid-line, and do not keep a verse past `end`.
 */
export function extractShapedVerseRange(
  lines: FormattedLine[],
  verseStart?: number,
  verseEnd?: number,
): FormattedLine[] {
  if (verseStart === undefined) return lines;
  const end = verseEnd ?? verseStart;
  const out: FormattedLine[] = [];
  let current: number | null = null;
  let seen = false;

  for (const line of lines) {
    const markers = [...line.text.matchAll(/\[(\d+)\]/g)].map((m) =>
      Number(m[1]),
    );
    if (markers.length === 0) {
      if (!seen || current == null || current < verseStart || current > end) {
        continue;
      }
      out.push(line);
      continue;
    }

    const inRange = markers.filter((n) => n >= verseStart && n <= end);
    if (inRange.length === 0) {
      const last = markers[markers.length - 1]!;
      if ((seen && last > end) || (!seen && markers[0]! > end)) break;
      current = last;
      continue;
    }

    // Words before the first in-range marker belong to the previous verse.
    // Keep them when that verse is already in range (John 19:24's
    // "So the soldiers did these things," before [25]). Drop them when the
    // slide starts at this marker (John 19:17 drops the tail of v16).
    let text = line.text;
    if (current == null || current < verseStart) {
      const startAt = text.indexOf(`[${inRange[0]}]`);
      if (startAt > 0) text = text.slice(startAt);
    }
    const over = markers.find((n) => n > end);
    if (over != null) {
      const cut = text.indexOf(`[${over}]`);
      if (cut >= 0) text = text.slice(0, cut);
    }
    text = text.trim();
    seen = true;
    current = inRange[inRange.length - 1]!;
    if (text) out.push({ ...line, text });
    if (over != null) break;
  }

  while (out.length && out[0]!.text === "") out.shift();
  while (out.length && out[out.length - 1]!.text === "") out.pop();
  return out;
}

function tidy(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) =>
      String.fromCodePoint(Number.parseInt(h, 16)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function collapseExtraBlanks(lines: FormattedLine[]): FormattedLine[] {
  const out: FormattedLine[] = [];
  let blank = 0;
  for (const line of lines) {
    if (line.text === "") {
      blank += 1;
      if (blank === 1) out.push(line);
      continue;
    }
    blank = 0;
    out.push(line);
  }
  while (out.length && out[0]!.text === "") out.shift();
  while (out.length && out[out.length - 1]!.text === "") out.pop();
  return out;
}
