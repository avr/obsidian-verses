import { describe, expect, it } from "vitest";
import {
  chapterFilePath,
  extractVerseRange,
  parseReference,
  slideTitle,
} from "../src/util/reference";

describe("parseReference", () => {
  it("parses single verse and ranges", () => {
    expect(parseReference("John 3:16")).toMatchObject({
      book: "John",
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
      chapterQuery: "John 3",
    });
    expect(parseReference("Romans 8:1-4")).toMatchObject({
      book: "Romans",
      chapter: 8,
      verseStart: 1,
      verseEnd: 4,
    });
    expect(parseReference("1 John 2:1–3")).toMatchObject({
      book: "1 John",
      chapter: 2,
      verseStart: 1,
      verseEnd: 3,
    });
  });

  it("parses whole chapters", () => {
    expect(parseReference("Psalm 23")).toMatchObject({
      book: "Psalm",
      chapter: 23,
      wholeChapter: true,
      chapterTitle: "Psalm 23",
    });
  });

  it("accepts iPad-friendly spaces instead of : and -", () => {
    expect(parseReference("romans 8 1-4")).toMatchObject({
      book: "Romans",
      chapter: 8,
      verseStart: 1,
      verseEnd: 4,
    });
    expect(parseReference("romans 8 1 4")).toMatchObject({
      book: "Romans",
      chapter: 8,
      verseStart: 1,
      verseEnd: 4,
    });
    expect(parseReference("gal 2 20")).toMatchObject({
      book: "Galatians",
      chapter: 2,
      verseStart: 20,
      verseEnd: 20,
    });
    expect(parseReference("John 3 16")).toMatchObject({
      book: "John",
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
    });
  });

  it("rejects empty / garbage", () => {
    expect(parseReference("")).toBeNull();
    expect(parseReference("not a ref")).toBeNull();
  });
});

describe("chapterFilePath", () => {
  it("matches Disciple’s Journal layout under Bibles/ESV", () => {
    expect(chapterFilePath("Bibles/ESV", "Genesis", 1)).toBe(
      "Bibles/ESV/Genesis/Genesis 1.md",
    );
    expect(chapterFilePath("Bibles/ESV", "1 John", 2)).toBe(
      "Bibles/ESV/1 John/1 John 2.md",
    );
  });
});

describe("extractVerseRange", () => {
  const sample =
    "[1] First verse. [2] Second verse. [3] Third. [4] Fourth.";

  it("extracts a range", () => {
    expect(extractVerseRange(sample, 2, 3)).toContain("[2]");
    expect(extractVerseRange(sample, 2, 3)).toContain("[3]");
    expect(extractVerseRange(sample, 2, 3)).not.toContain("[1]");
    expect(extractVerseRange(sample, 2, 3)).not.toContain("[4]");
  });

  it("returns all when no range", () => {
    expect(extractVerseRange(sample)).toBe(sample);
  });
});

describe("slideTitle", () => {
  it("formats citation titles from ESV canonical", () => {
    const p = parseReference("Romans 8:1-4")!;
    expect(slideTitle(p, "Romans 8")).toBe("Romans 8:1-4");
    expect(slideTitle(p, "Romans 8:1-4")).toBe("Romans 8:1-4");
    const c = parseReference("Psalm 23")!;
    expect(slideTitle(c, "Psalm 23")).toBe("Psalm 23");
  });
});
