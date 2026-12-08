import { describe, expect, it } from "vitest";
import {
  biblicalHasInlineVerses,
  flushProseVerseStarts,
  formatPassageForMarkdown,
  indentLevelFromLeadingSpaces,
  linesForBiblical,
  linesForVersePerLine,
  mostlyPoetryLines,
  prependChapterNumber,
} from "../src/util/passage-format";

const romans8Snippet = `[1] There is therefore now no condemnation for those who are in Christ Jesus. [2] For the law of the Spirit of life has set you free in Christ Jesus from the law of sin and death.

[9] You, however, are not in the flesh but in the Spirit, if in fact the Spirit of God dwells in you.

[36] As it is written,
    "For your sake we are being killed all the day long;
    we are regarded as sheep to be slaughtered."
[37] No, in all these things we are more than conquerors through him who loved us.`;

describe("indentLevelFromLeadingSpaces", () => {
  it("treats paragraph first-line (2 spaces) as flush", () => {
    expect(indentLevelFromLeadingSpaces(0)).toBe(0);
    expect(indentLevelFromLeadingSpaces(2)).toBe(0);
  });

  it("maps poetry spaces to capped levels", () => {
    expect(indentLevelFromLeadingSpaces(4)).toBe(1);
    expect(indentLevelFromLeadingSpaces(8)).toBe(2);
    expect(indentLevelFromLeadingSpaces(40)).toBe(2);
  });
});

describe("biblical vs verse-per-line", () => {
  it("biblical keeps multiple verses in one paragraph line", () => {
    const lines = linesForBiblical(romans8Snippet);
    expect(biblicalHasInlineVerses(romans8Snippet)).toBe(true);
    const firstProse = lines.find((l) => l.text.includes("[1]"));
    expect(firstProse?.text).toContain("[2]");
    expect(firstProse?.indent).toBe(0);
  });

  it("biblical marks poetry with modest indent, not raw 40-space gutter", () => {
    const lines = linesForBiblical(romans8Snippet);
    const poetry = lines.filter((l) => l.text.includes("For your sake"));
    expect(poetry.length).toBeGreaterThan(0);
    expect(poetry[0]!.indent).toBe(1);
    expect(poetry.every((l) => l.indent <= 2)).toBe(true);
  });

  it("flushes ESV leftover poetry spaces on prose verse starts after a quote", () => {
    // Crossway text API often leaves 4 spaces on [37] after the v36 citation.
    const sticky = `[1] There is therefore now no condemnation for those who are in Christ Jesus.

[31] What then shall we say to these things? If God is for us, who can be against us?
[36] As it is written,
    "For your sake we are being killed all the day long;
        we are regarded as sheep to be slaughtered."
    [37] No, in all these things we are more than conquerors through him who loved us.`;
    const raw = linesForBiblical(sticky);
    expect(raw.find((l) => l.text.includes("[37]"))?.indent).toBe(1);
    expect(mostlyPoetryLines(raw)).toBe(false);
    const flushed = flushProseVerseStarts(raw);
    expect(flushed.find((l) => l.text.includes("[37]"))?.indent).toBe(0);
    expect(flushed.find((l) => l.text.includes("For your sake"))?.indent).toBe(
      1,
    );

    const md = formatPassageForMarkdown(sticky, 8);
    expect(md).toMatch(/^ {2}"For your sake/m);
    expect(md).toMatch(/^<sup>37<\/sup> /m);
    expect(md).not.toMatch(/^ {2}<sup>37<\/sup>/m);
  });

  it("verse-per-line forces one verse start per line", () => {
    const lines = linesForVersePerLine(romans8Snippet);
    const withMarkers = lines.filter((l) => /\[\d+\]/.test(l.text));
    expect(withMarkers.length).toBeGreaterThanOrEqual(4);
    for (const line of withMarkers) {
      expect((line.text.match(/\[\d+\]/g) ?? []).length).toBe(1);
      expect(line.indent).toBe(0);
    }
  });
});

describe("formatPassageForMarkdown (Local Bible Ref)", () => {
  it("uses <sup>n</sup>, 2-space poetry indent, and bold chapter number", () => {
    const md = formatPassageForMarkdown(romans8Snippet, 8);
    expect(md.startsWith("**8** ")).toBe(true);
    expect(md).toContain("<sup>1</sup> There is therefore");
    expect(md).toContain("<sup>2</sup> For the law");
    expect(md).toMatch(/^ {2}"For your sake/m);
    expect(md.split("\n").every((l) => !/^ {4}/.test(l))).toBe(true);
    expect(md.split("\n").every((l) => !/^\s*>/.test(l))).toBe(true);
    expect(md).not.toContain("[1]");
    expect(md).not.toContain("¹");
  });

  it("does not first-line-indent prose paragraphs with spaces", () => {
    const md = formatPassageForMarkdown(
      `  [9] You, however, are not in the flesh but in the Spirit.\n\n  [12] So then, brothers, we are debtors.`,
      8,
    );
    expect(md).toMatch(/^\*\*8\*\* <sup>9<\/sup>/);
    expect(md).not.toMatch(/^  </m);
    expect(md).not.toContain("[9]");
  });

  it("prepends chapter number on poetry lines (plain indent + legacy quotes)", () => {
    expect(prependChapterNumber("<sup>1</sup> The LORD", 23)).toBe(
      "**23** <sup>1</sup> The LORD",
    );
    expect(prependChapterNumber("  <sup>1</sup> The LORD", 23)).toBe(
      "  **23** <sup>1</sup> The LORD",
    );
    expect(prependChapterNumber("> <sup>1</sup> The LORD", 23)).toBe(
      "> **23** <sup>1</sup> The LORD",
    );
  });
});

