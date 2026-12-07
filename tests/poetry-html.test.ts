import { describe, expect, it } from "vitest";
import {
  extractShapedVerseRange,
  formatShapedLinesForMarkdown,
  parseEsvHtmlToLines,
  shapedLinesFromMarkdownPoetry,
  shapedLinesToPassage,
} from "../src/esv/poetry-html";
import { wrapPassageForPdf } from "../src/pdf/layout";
import { toLocalBibleRefVerseMarks } from "../src/util/verse-marks";

const PSALM_API_HTML = `
<h4 class="psalm-title">A Psalm of David.</h4>
<p class="block-indent"><span class="begin-line-group"></span>
<span class="line"><b class="chapter-num" id="v19023001-1">23:1&nbsp;</b>&nbsp;&nbsp;The LORD is my shepherd; I shall not want.</span><br />
<span class="indent line">&nbsp;&nbsp;&nbsp;&nbsp;He makes me lie down in green pastures.</span><br />
<span class="line">He leads me beside still waters.</span><br />
<span class="indent line"><b class="verse-num inline" id="v19023003-1">3&nbsp;</b>&nbsp;&nbsp;He restores my soul.</span><br />
<span class="end-line-group"></span></p>
`;

describe("parseEsvHtmlToLines", () => {
  it("reads line vs indent-line levels from API HTML", () => {
    const lines = parseEsvHtmlToLines(PSALM_API_HTML);
    const nonempty = lines.filter((l) => l.text);
    expect(nonempty.length).toBeGreaterThanOrEqual(4);
    expect(nonempty.every((l) => !/A Psalm of David/.test(l.text))).toBe(true);
    const first = nonempty.find((l) => /^\[1\]/.test(l.text));
    expect(first).toBeTruthy();
    expect(first!.indent).toBe(0);
    expect(first!.text).toContain("shepherd");
    expect(nonempty.some((l) => l.indent === 1 && /green pastures/.test(l.text))).toBe(
      true,
    );
  });

  it("round-trips to passage + nested markdown", () => {
    const lines = parseEsvHtmlToLines(PSALM_API_HTML);
    const passage = shapedLinesToPassage(lines);
    expect(passage).toContain("[1]");
    expect(passage).toMatch(/^\[1\]/m);
    expect(passage).toMatch(/^ {4}He makes/m);

    const md = formatShapedLinesForMarkdown(
      lines,
      23,
      toLocalBibleRefVerseMarks,
    );
    expect(md).toContain("> **23**");
    expect(md).toContain(">> ");
    const back = shapedLinesFromMarkdownPoetry(md);
    expect(back).not.toBeNull();
    expect(back!.some((l) => l.indent === 1)).toBe(true);
  });

  it("extracts a verse range from shaped lines", () => {
    const lines = parseEsvHtmlToLines(PSALM_API_HTML);
    const range = extractShapedVerseRange(lines, 1, 1);
    expect(range.every((l) => !/^\[3\]/.test(l.text))).toBe(true);
    expect(range.some((l) => /shepherd/.test(l.text))).toBe(true);
  });

  it("feeds PDF wrap with distinct indent px", () => {
    const lines = parseEsvHtmlToLines(PSALM_API_HTML);
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.5 * s,
    };
    const wrapped = wrapPassageForPdf(
      shapedLinesToPassage(lines),
      "biblical",
      font,
      14,
      400,
      lines,
    );
    const indents = new Set(wrapped.map((l) => l.indentPx));
    expect(indents.has(0)).toBe(true);
    expect([...indents].some((n) => n > 0)).toBe(true);
  });
});
