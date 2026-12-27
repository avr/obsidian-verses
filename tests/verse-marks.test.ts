import { describe, expect, it } from "vitest";
import { wrapPassageForPdf } from "../src/pdf/layout";
import { DEFAULT_SLIDE_STYLE } from "../src/pdf/style";
import { formatPassageForMarkdown } from "../src/util/passage-format";
import {
  lighterInk,
  parseRuns,
  toLatbVerseMarks,
  toLocalBibleRefVerseMarks,
  unicodeSuperscript,
} from "../src/util/verse-marks";

describe("LATB verse marks (PDF)", () => {
  it("parses bracket markers into verse runs", () => {
    const runs = parseRuns("[1] Hello [2] world");
    expect(runs).toEqual([
      { kind: "verse", n: 1 },
      { kind: "text", text: " Hello " },
      { kind: "verse", n: 2 },
      { kind: "text", text: " world" },
    ]);
  });

  it("makes unicode superscripts without brackets", () => {
    expect(unicodeSuperscript(19)).toBe("¹⁹");
    expect(toLatbVerseMarks("[19] Let no one")).toBe("¹⁹ Let no one");
    expect(toLatbVerseMarks("[1] A [12] B")).toBe("¹ A ¹² B");
  });

  it("lightens ink toward white by default, or toward a dark paper background", () => {
    const lit = lighterInk({ r: 0, g: 0, b: 0 }, 0.5);
    expect(lit.r).toBeCloseTo(0.5);
    expect(lit.g).toBeCloseTo(0.5);

    const darkPaper = { r: 0.1, g: 0.1, b: 0.1 };
    const lightInk = { r: 0.94, g: 0.94, b: 0.94 };
    const darkVerse = lighterInk(lightInk, 0.45, darkPaper);
    expect(darkVerse.r).toBeGreaterThan(darkPaper.r);
    expect(darkVerse.r).toBeLessThan(lightInk.r);
  });
});

describe("Local Bible Ref verse marks (chapter MD)", () => {
  it("emits <sup>n</sup>", () => {
    expect(toLocalBibleRefVerseMarks("[19] Let no one")).toBe(
      "<sup>19</sup> Let no one",
    );
    expect(toLocalBibleRefVerseMarks("[1] A [12] B")).toBe(
      "<sup>1</sup> A <sup>12</sup> B",
    );
  });

  it("formats chapter body with <sup> and 2-space poetry indent", () => {
    const md = formatPassageForMarkdown(
      "[1] First verse. [2] Second verse.\n    \"Quoted line\"",
      8,
    );
    expect(md).toContain("**8**");
    expect(md).toContain("<sup>1</sup>");
    expect(md).toContain("<sup>2</sup>");
    expect(md).not.toContain("[1]");
    expect(md).not.toContain("¹");
    expect(md).toMatch(/^ {2}"Quoted line"/m);
    expect(md.split("\n").every((l) => !/^ {4}/.test(l))).toBe(true);
    expect(md.split("\n").every((l) => !/^\s*>/.test(l))).toBe(true);
  });
});

describe("PDF wrap keeps verse runs", () => {
  it("prose keeps leading and mid-line verses inline (flush, no gutter)", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.5 * s,
    };
    const lines = wrapPassageForPdf(
      "[1] There is therefore now no condemnation. [2] For the law of the Spirit.",
      "biblical",
      font,
      14,
      400,
    );
    expect(lines.every((l) => l.hangingVerse == null)).toBe(true);
    expect(lines.every((l) => (l.gutterPx ?? 0) === 0)).toBe(true);
    const inline = lines.flatMap((l) =>
      l.runs.filter((r) => r.kind === "verse"),
    );
    expect(inline.map((v) => (v.kind === "verse" ? v.n : 0))).toEqual([1, 2]);
    void DEFAULT_SLIDE_STYLE;
  });

  it("prose PDF flushes verse starts after a poetry/quote block (Romans 8:37)", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.5 * s,
    };
    const passage = `[36] As it is written,
    "For your sake we are being killed all the day long;
        we are regarded as sheep to be slaughtered."
    [37] No, in all these things we are more than conquerors through him who loved us. [38] For I am sure.`;
    const lines = wrapPassageForPdf(passage, "biblical", font, 14, 400);
    const quote = lines.find((l) => /For your sake/.test(l.text));
    const v37 = lines.find((l) =>
      l.runs.some((r) => r.kind === "verse" && r.n === 37),
    );
    expect(quote?.indentPx).toBeGreaterThan(0);
    expect(v37?.indentPx).toBe(0);
    expect(lines.every((l) => (l.gutterPx ?? 0) === 0)).toBe(true);
  });

  it("poetry hanging gutter peels leading verse and keeps mid-line inline", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.5 * s,
    };
    const lines = wrapPassageForPdf(
      "[1] The LORD is my shepherd. [2] He leads me.",
      "biblical",
      font,
      14,
      400,
      { hangingGutter: true },
    );
    expect(lines.some((l) => l.hangingVerse === 1)).toBe(true);
    expect(lines.every((l) => (l.gutterPx ?? 0) > 0)).toBe(true);
    const inline = lines.flatMap((l) =>
      l.runs.filter((r) => r.kind === "verse"),
    );
    expect(inline.map((v) => (v.kind === "verse" ? v.n : 0))).toEqual([2]);
  });
});
