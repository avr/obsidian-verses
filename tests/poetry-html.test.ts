import { describe, expect, it } from "vitest";
import {
  extractShapedVerseRange,
  formatShapedLinesForMarkdown,
  parseEsvHtmlToLines,
  shapedLinesFromMarkdownPoetry,
  shapedLinesToPassage,
} from "../src/esv/poetry-html";
import { peelLeadingVerse, wrapPassageForPdf } from "../src/pdf/layout";
import { extractVerseRange } from "../src/util/reference";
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

  it("emits 2-space indented markdown (no blockquotes / code pads) and round-trips", () => {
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
    expect(md).toContain("**23**");
    expect(md).toContain("<sup>1</sup>");
    expect(md).toContain("<sup>3</sup>");
    expect(md.split("\n").every((l) => !/^\s*>/.test(l))).toBe(true);
    expect(md.split("\n").every((l) => !/^ {4}/.test(l))).toBe(true);
    expect(md).toMatch(/^ {2}\S/m);
    const back = shapedLinesFromMarkdownPoetry(md);
    expect(back).not.toBeNull();
    expect(back!.some((l) => l.indent === 1)).toBe(true);
  });

  it("still reads legacy > / >> and 4-space poetry caches", () => {
    const legacy = `> **23** <sup>1</sup> The LORD is my shepherd.
>> He makes me lie down in green pastures.
> <sup>2</sup> He leads me beside still waters.`;
    const back = shapedLinesFromMarkdownPoetry(legacy);
    expect(back).not.toBeNull();
    expect(back!.some((l) => l.indent === 1)).toBe(true);
    expect(back!.some((l) => /shepherd/.test(l.text))).toBe(true);

    const fourSpace = `**23** <sup>1</sup> The LORD is my shepherd.
    He makes me lie down in green pastures.`;
    const fromFour = shapedLinesFromMarkdownPoetry(fourSpace);
    expect(fromFour).not.toBeNull();
    expect(fromFour!.some((l) => l.indent === 1)).toBe(true);
  });

  it("extracts a verse range from shaped lines", () => {
    const lines = parseEsvHtmlToLines(PSALM_API_HTML);
    const range = extractShapedVerseRange(lines, 1, 1);
    expect(range.every((l) => !/^\[3\]/.test(l.text))).toBe(true);
    expect(range.some((l) => /shepherd/.test(l.text))).toBe(true);
    expect(range.some((l) => /green pastures/.test(l.text))).toBe(true);
  });

  it("keeps a prose paragraph whose verse marker is mid-line", () => {
    const lines = [
      { text: "[16] So he delivered him over to them to be crucified.", indent: 0 },
      { text: "", indent: 0 },
      {
        text: "So they took Jesus, [17] and he went out. [18] There they crucified him. [22] What I have written I have written.",
        indent: 0,
      },
      { text: "", indent: 0 },
      {
        text: '[23] When the soldiers had crucified Jesus. [24] so they said, "Let us not tear it."',
        indent: 0,
      },
      { text: '"They divided my garments among them,', indent: 1 },
      { text: 'and for my clothing they cast lots."', indent: 1 },
      { text: "", indent: 0 },
      {
        text: "So the soldiers did these things, [25] but standing by the cross. [27] Then he said to the disciple.",
        indent: 1,
      },
      { text: "[28] After this, Jesus knew that all was now finished.", indent: 0 },
    ];
    const range = extractShapedVerseRange(lines, 17, 27);
    expect(range.some((l) => /\[16\]/.test(l.text))).toBe(false);
    expect(range.some((l) => /\[28\]/.test(l.text))).toBe(false);
    expect(range[0]?.text.startsWith("[17] and he went out")).toBe(true);
    expect(range[0]?.text).toContain("[22]");
    expect(range.some((l) => /They divided/.test(l.text) && l.indent === 1)).toBe(
      true,
    );
    const soldiers = range.find((l) => /soldiers did these things/.test(l.text));
    expect(soldiers?.text.startsWith("So the soldiers")).toBe(true);
    expect(soldiers?.text).toContain("[25]");
    expect(soldiers?.text).toContain("[27]");
  });

  it("feeds PDF wrap with hanging gutter + distinct indent px (poetry)", () => {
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
      { shapedLines: lines, hangingGutter: true },
    );
    const indents = new Set(wrapped.map((l) => l.indentPx));
    expect(indents.has(0)).toBe(true);
    expect([...indents].some((n) => n > 0)).toBe(true);
    expect(wrapped.every((l) => (l.gutterPx ?? 0) > 0)).toBe(true);
    expect(wrapped.some((l) => l.hangingVerse === 1)).toBe(true);
    expect(wrapped.some((l) => l.hangingVerse === 3)).toBe(true);
    // Hanging verse is outside runs — body text should not start with a verse run.
    const first = wrapped.find((l) => l.hangingVerse === 1);
    expect(first!.runs[0]?.kind).toBe("text");
    expect(first!.text).toContain("shepherd");
  });

  it("lays out a prose verse range as paragraphs, not one block per verse", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.45 * s,
    };
    const john = `[28] Then they led Jesus from the house of Caiaphas. [29] So Pilate went outside to them. [30] They answered him.

[33] So Pilate entered his headquarters again. [34] Jesus answered.`;
    const ranged = extractVerseRange(john, 28, 30);
    const wrapped = wrapPassageForPdf(ranged, "biblical", font, 13, 5000, {
      hangingGutter: false,
    });
    expect(wrapped.some((l) => l.text === "")).toBe(false);
    expect(wrapped.some((l) => l.text.includes("28") && l.text.includes("30"))).toBe(
      true,
    );
    expect(wrapped.every((l) => (l.gutterPx ?? 0) === 0)).toBe(true);
    expect(wrapped.every((l) => l.hangingVerse == null)).toBe(true);
  });

  it("keeps Job range couplets together and hangs verse numbers", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.45 * s,
    };
    const job = `[16] He also allured you out of distress
    into a broad place where there was no cramping.

[17] "But you are full of the judgment on the wicked;
    judgment and justice seize you.
[18] Beware lest wrath entice you into scoffing.`;
    const wrapped = wrapPassageForPdf(
      extractVerseRange(job, 16, 18),
      "biblical",
      font,
      14,
      5000,
      { hangingGutter: true },
    );
    const blanks = wrapped.filter((l) => l.text === "").length;
    expect(blanks).toBe(1);
    expect(wrapped.some((l) => l.hangingVerse === 16)).toBe(true);
    expect(wrapped.some((l) => l.hangingVerse === 17)).toBe(true);
    expect(wrapped.some((l) => l.hangingVerse === 18)).toBe(true);
    expect(wrapped.every((l) => (l.gutterPx ?? 0) > 0)).toBe(true);
    const v17 = wrapped.findIndex((l) => l.hangingVerse === 17);
    const v18 = wrapped.findIndex((l) => l.hangingVerse === 18);
    const between = wrapped.slice(v17 + 1, v18);
    expect(between.some((l) => l.text === "")).toBe(false);
  });

  it("flushes John prose after an in-chapter quote, quote lines stay indented", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.45 * s,
    };
    const john = `[24] so they said, "Let us not tear it." This was to fulfill the Scripture which says,

    "They divided my garments among them,
        and for my clothing they cast lots."

    So the soldiers did these things, [25] but standing by the cross. [26] When Jesus saw his mother.`;
    const wrapped = wrapPassageForPdf(
      extractVerseRange(john, 24, 26),
      "biblical",
      font,
      14,
      5000,
      { hangingGutter: false },
    );
    const quote = wrapped.find((l) => l.text.includes("divided"));
    const soldiers = wrapped.find((l) => l.text.includes("soldiers"));
    expect(quote?.indentPx).toBeGreaterThan(0);
    expect(soldiers?.indentPx).toBe(0);
    expect(soldiers?.text).toContain("25");
    expect(soldiers?.text).toContain("26");
    expect(wrapped.every((l) => (l.gutterPx ?? 0) === 0)).toBe(true);
  });

  it("peels leading verse for the gutter", () => {
    expect(peelLeadingVerse("[12] Hello")).toEqual({
      verse: 12,
      body: "Hello",
    });
    expect(peelLeadingVerse("No marker")).toEqual({
      verse: null,
      body: "No marker",
    });
  });
});
