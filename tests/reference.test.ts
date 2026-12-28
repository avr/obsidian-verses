import { describe, expect, it } from "vitest";
import {
  chapterFilePath,
  chapterRangeTitle,
  chapterVerseSlice,
  combineChapterRangeBodies,
  expandChapterRange,
  extractVerseRange,
  isChapterRangeTail,
  joinChapterPassages,
  parseChapterRange,
  parseReference,
  slideTitle,
} from "../src/util/reference";
import { bookFromCanonical, isPoetryBook } from "../src/util/books";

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
    expect(parseReference("Matthew 1:1-17")).toMatchObject({
      book: "Matthew",
      chapter: 1,
      verseStart: 1,
      verseEnd: 17,
    });
    expect(parseReference("Acts 1:1-11")).toMatchObject({
      book: "Acts",
      chapter: 1,
      verseStart: 1,
      verseEnd: 11,
    });
  });

  it("parses whole chapters", () => {
    expect(parseReference("Psalm 23")).toMatchObject({
      book: "Psalm",
      chapter: 23,
      wholeChapter: true,
      chapterTitle: "Psalm 23",
    });
    expect(parseReference("Psalm 1")).toMatchObject({
      book: "Psalm",
      chapter: 1,
      wholeChapter: true,
    });
  });

  it("does not treat chapter ranges as verse cites", () => {
    // Regression: Genesis 1-2 must not become Genesis 1:2
    expect(parseReference("Genesis 1-2")).toBeNull();
    expect(parseReference("Genesis 1–2")).toBeNull();
    expect(parseReference("1 John 1-2")).toBeNull();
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

  it("parses single-chapter books (Jude, Philemon, Obadiah, 2 John, 3 John)", () => {
    expect(parseReference("Jude 24")).toMatchObject({
      book: "Jude",
      chapter: 1,
      verseStart: 24,
      verseEnd: 24,
      chapterQuery: "Jude 1",
      wholeChapter: false,
    });
    expect(parseReference("Jude 1-4")).toMatchObject({
      book: "Jude",
      chapter: 1,
      verseStart: 1,
      verseEnd: 4,
      chapterQuery: "Jude 1",
    });
    expect(parseReference("Philemon 4–7")).toMatchObject({
      book: "Philemon",
      chapter: 1,
      verseStart: 4,
      verseEnd: 7,
      chapterQuery: "Philemon 1",
    });
    expect(parseReference("phlm 6")).toMatchObject({
      book: "Philemon",
      chapter: 1,
      verseStart: 6,
      verseEnd: 6,
    });
    expect(parseReference("Obadiah 1-4")).toMatchObject({
      book: "Obadiah",
      chapter: 1,
      verseStart: 1,
      verseEnd: 4,
    });
    expect(parseReference("2 John 8")).toMatchObject({
      book: "2 John",
      chapter: 1,
      verseStart: 8,
      verseEnd: 8,
    });
    expect(parseReference("3 John 2")).toMatchObject({
      book: "3 John",
      chapter: 1,
      verseStart: 2,
      verseEnd: 2,
    });
    expect(parseReference("Jude 1")).toMatchObject({
      book: "Jude",
      chapter: 1,
      wholeChapter: true,
    });
    expect(parseReference("Jude")).toMatchObject({
      book: "Jude",
      chapter: 1,
      wholeChapter: true,
      chapterQuery: "Jude 1",
    });
    expect(parseReference("Jude 4 7")).toMatchObject({
      book: "Jude",
      chapter: 1,
      verseStart: 4,
      verseEnd: 7,
    });
    expect(parseReference("Jude 1 4 7")).toMatchObject({
      book: "Jude",
      chapter: 1,
      verseStart: 4,
      verseEnd: 7,
    });
    expect(parseChapterRange("Jude 1-4")).toBeNull();
    expect(parseChapterRange("Philemon 4-7")).toBeNull();
    expect(parseReference("Jude 2:1")).toBeNull();
    expect(parseReference("Jude 10-4")).toBeNull();
  });

  it("rejects empty / garbage", () => {
    expect(parseReference("")).toBeNull();
    expect(parseReference("not a ref")).toBeNull();
  });
});

describe("chapter ranges", () => {
  it("detects hyphen / en / em tails without colon as chapter spans", () => {
    expect(isChapterRangeTail("1-2")).toBe(true);
    expect(isChapterRangeTail("1–3")).toBe(true);
    expect(isChapterRangeTail("1—3")).toBe(true);
    expect(isChapterRangeTail("1:2")).toBe(false);
    expect(isChapterRangeTail("1:1-17")).toBe(false);
    expect(isChapterRangeTail("28-40")).toBe(true); // only with book+no colon
    expect(isChapterRangeTail("1 2")).toBe(false);
    expect(isChapterRangeTail("23")).toBe(false);
  });

  it("parses Nahum 1-3 with hyphen, en dash, and em dash", () => {
    for (const input of ["Nahum 1-3", "Nahum 1–3", "Nahum 1—3", "nah 1-3"]) {
      const range = parseChapterRange(input);
      expect(range).toMatchObject({
        book: "Nahum",
        chapterStart: 1,
        chapterEnd: 3,
      });
      expect(chapterRangeTitle(range!)).toBe("Nahum 1-3");
      expect(expandChapterRange(range!)).toEqual([
        "Nahum 1",
        "Nahum 2",
        "Nahum 3",
      ]);
    }
  });

  it("parses and expands Genesis 1-2 for fetch/cache", () => {
    const range = parseChapterRange("Genesis 1-2");
    expect(range).toMatchObject({
      book: "Genesis",
      chapterStart: 1,
      chapterEnd: 2,
    });
    expect(expandChapterRange(range!)).toEqual(["Genesis 1", "Genesis 2"]);
    expect(chapterRangeTitle(range!)).toBe("Genesis 1-2");
  });

  it("parses cross-chapter verse ranges and slices start, middle, and end chapters", () => {
    const gen = parseChapterRange("Genesis 1:26-2:3")!;
    expect(gen).toMatchObject({
      book: "Genesis",
      chapterStart: 1,
      chapterEnd: 2,
      verseStart: 26,
      verseEnd: 3,
    });
    expect(chapterRangeTitle(gen)).toBe("Genesis 1:26-2:3");
    expect(expandChapterRange(gen)).toEqual(["Genesis 1", "Genesis 2"]);
    expect(chapterVerseSlice(gen, 1)).toEqual({
      verseStart: 26,
      verseEnd: Number.POSITIVE_INFINITY,
    });
    expect(chapterVerseSlice(gen, 2)).toEqual({ verseStart: 1, verseEnd: 3 });

    const matt = parseChapterRange("Matthew 5:1–7:29")!;
    expect(chapterRangeTitle(matt)).toBe("Matthew 5:1-7:29");
    expect(expandChapterRange(matt)).toEqual([
      "Matthew 5",
      "Matthew 6",
      "Matthew 7",
    ]);
    expect(chapterVerseSlice(matt, 5)).toEqual({
      verseStart: 1,
      verseEnd: Number.POSITIVE_INFINITY,
    });
    expect(chapterVerseSlice(matt, 6)).toEqual({});
    expect(chapterVerseSlice(matt, 7)).toEqual({ verseStart: 1, verseEnd: 29 });

    expect(parseChapterRange("1 John 2:28—3:3")).toMatchObject({
      book: "1 John",
      chapterStart: 2,
      chapterEnd: 3,
      verseStart: 28,
      verseEnd: 3,
    });
    expect(parseChapterRange("Genesis 2:3-1:26")).toBeNull();
    expect(parseChapterRange("Romans 8:1-8:4")).toBeNull();
    expect(parseReference("Genesis 1:26-2:3")).toBeNull();
    expect(parseReference("Romans 8:1-8:4")).toMatchObject({
      book: "Romans",
      chapter: 8,
      verseStart: 1,
      verseEnd: 4,
    });

    expect(bookFromCanonical("Genesis 1:26-2:3")).toBe("Genesis");
    expect(isPoetryBook("Job 38:1-39:4")).toBe(true);

    const ch1 = "[25] Verse 25. [26] Let us make man. [27] So God created.";
    expect(extractVerseRange(ch1, 26, Number.POSITIVE_INFINITY)).toBe(
      "[26] Let us make man. [27] So God created.",
    );
  });

  it("keeps verse cites out of parseChapterRange", () => {
    expect(parseChapterRange("Genesis 1:2")).toBeNull();
    expect(parseChapterRange("Matthew 1:1-17")).toBeNull();
    expect(parseChapterRange("John 18:28-40")).toBeNull();
    expect(parseChapterRange("Psalm 1")).toBeNull();
    expect(parseChapterRange("gal 2 20")).toBeNull();
  });

  it("joins chapter passages with a blank line only between chapters", () => {
    const joined = joinChapterPassages([
      "[1] An oracle concerning Nineveh.\n\n[2] The LORD is a jealous and avenging God.",
      "[1] The scatterer has come up against you.",
      "[1] Woe to the bloody city.",
    ]);
    expect(joined).toContain("avenging God.\n\n[1] The scatterer");
    expect(joined).toContain("against you.\n\n[1] Woe to the bloody city.");
    // Does not invent a blank line before every verse inside a chapter.
    expect(joined).toContain(
      "[1] An oracle concerning Nineveh.\n\n[2] The LORD is a jealous",
    );
    expect(joined.match(/\n\n/g)?.length).toBe(3);
  });

  it("keeps all chapters when only some have shapedLines (0.3.21 regression)", () => {
    // Aaron day 17: poetry fidelity on; Nahum 3 shaped from HTML/MD, 1–2
    // passage-only after HTML miss → old code kept only the shaped chapter.
    const mixed = combineChapterRangeBodies([
      {
        passage:
          "[1] An oracle concerning Nineveh.\n[2] The LORD is a jealous God.",
        shapedLines: undefined,
      },
      {
        passage: "[1] The scatterer has come up against you.",
        shapedLines: undefined,
      },
      {
        passage: "[1] Woe to the bloody city.",
        shapedLines: [
          { text: "[1] Woe to the bloody city.", indent: 0 },
          { text: "all full of lies and plunder—", indent: 1 },
        ],
      },
    ]);
    expect(mixed.shapedLines).toBeUndefined();
    expect(mixed.passage).toContain("An oracle concerning Nineveh");
    expect(mixed.passage).toContain("The scatterer has come up");
    expect(mixed.passage).toContain("Woe to the bloody city");
  });

  it("joins shapedLines across chapters when every chapter has them", () => {
    const all = combineChapterRangeBodies([
      {
        passage: "[1] ch1",
        shapedLines: [{ text: "[1] ch1", indent: 0 }],
      },
      {
        passage: "[1] ch2",
        shapedLines: [{ text: "[1] ch2", indent: 0 }],
      },
      {
        passage: "[1] ch3",
        shapedLines: [{ text: "[1] ch3", indent: 0 }],
      },
    ]);
    expect(all.shapedLines?.map((l) => l.text)).toEqual([
      "[1] ch1",
      "",
      "[1] ch2",
      "",
      "[1] ch3",
    ]);
    expect(all.passage).toContain("ch1");
    expect(all.passage).toContain("ch3");
  });

  it("emits chapter markers when chapter numbers are provided", () => {
    const labeled = combineChapterRangeBodies([
      { chapter: 1, passage: "[1] First chapter." },
      { chapter: 2, passage: "[1] Second chapter." },
    ]);
    expect(labeled.passage).toContain("[[CH:1]]\n[1] First chapter.");
    expect(labeled.passage).toContain("[[CH:2]]\n[1] Second chapter.");

    const shaped = combineChapterRangeBodies([
      {
        chapter: 1,
        passage: "[1] ch1",
        shapedLines: [{ text: "[1] ch1", indent: 0 }],
      },
      {
        chapter: 2,
        passage: "[1] ch2",
        shapedLines: [{ text: "[1] ch2", indent: 0 }],
      },
    ]);
    expect(shaped.shapedLines?.map((l) => l.chapterHeading ?? l.text)).toEqual([
      1,
      "[1] ch1",
      "",
      2,
      "[1] ch2",
    ]);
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
    expect(extractVerseRange(sample, 2, 3)).toBe(
      "[2] Second verse. [3] Third.",
    );
    expect(extractVerseRange(sample, 2, 3)).not.toContain("[1]");
    expect(extractVerseRange(sample, 2, 3)).not.toContain("[4]");
  });

  it("returns all when no range", () => {
    expect(extractVerseRange(sample)).toBe(sample);
  });

  it("keeps ESV paragraph breaks and does not split verses inside one", () => {
    const john = `[28] Then they led Jesus from the house of Caiaphas. [29] So Pilate went outside. [30] They answered him. [31] Pilate said to them. [32] This was to fulfill the word.

[33] So Pilate entered his headquarters again. [34] Jesus answered. [38] Pilate said to him, "What is truth?"

After he had said this, he went back outside. [39] But you have a custom. [40] They cried out again.`;
    const early = extractVerseRange(john, 28, 32);
    expect(early).toBe(
      "[28] Then they led Jesus from the house of Caiaphas. [29] So Pilate went outside. [30] They answered him. [31] Pilate said to them. [32] This was to fulfill the word.",
    );
    expect(early).not.toMatch(/\[28\][\s\S]*\n\n\[29\]/);

    const later = extractVerseRange(john, 33, 40);
    expect(later.startsWith("[33] So Pilate entered")).toBe(true);
    expect(later).toContain("\n\nAfter he had said this");
    expect(later).toContain("[39] But you have a custom. [40] They cried out again.");
    expect(later).not.toMatch(/\[39\][\s\S]*\n\n\[40\]/);
    expect(later).not.toContain("[32]");
  });

  it("keeps Job poetry lines and stanza breaks inside a verse range", () => {
    const job = `[16] He also allured you out of distress
    into a broad place where there was no cramping,
    and what was set on your table was full of fatness.

[17] "But you are full of the judgment on the wicked;
    judgment and justice seize you.
[18] Beware lest wrath entice you into scoffing,
    and let not the greatness of the ransom turn you aside.

[24] "Remember to extol his work,
    of which men have sung.
[34] Out of range.`;
    const got = extractVerseRange(job, 16, 18);
    expect(got.startsWith("[16] He also allured")).toBe(true);
    expect(got).toContain("\n\n[17] ");
    expect(got).toMatch(/seize you\.\n\[18\] Beware/);
    expect(got).not.toContain("[24]");
    expect(got).not.toContain("[34]");
    expect(got).not.toMatch(/\[17\][\s\S]*\n\n\[18\]/);
  });

  it("keeps the first poetry line's indent and drops a previous verse's words", () => {
    const job = `[15] He delivers the afflicted by their affliction.

    [16] He also allured you out of distress
        into a broad place.

    [17] "But you are full of the judgment on the wicked;`;
    const got = extractVerseRange(job, 16, 16);
    expect(got.startsWith("    [16] He also allured")).toBe(true);
    expect(got).toContain("\n        into a broad place.");
    expect(got).not.toContain("[15]");
    expect(got).not.toContain("[17]");

    const prose = `[16] So he delivered him over to them to be crucified. So they took Jesus, [17] and he went out.`;
    expect(extractVerseRange(prose, 17, 17)).toBe("[17] and he went out.");
  });
});

describe("slideTitle", () => {
  it("formats citation titles from ESV canonical", () => {
    const p = parseReference("Romans 8:1-4")!;
    expect(slideTitle(p, "Romans 8")).toBe("Romans 8:1-4");
    expect(slideTitle(p, "Romans 8:1-4")).toBe("Romans 8:1-4");
    const c = parseReference("Psalm 23")!;
    expect(slideTitle(c, "Psalm 23")).toBe("Psalm 23");
    expect(slideTitle(parseReference("Jude 24")!, "Jude")).toBe("Jude 1:24");
    expect(slideTitle(parseReference("Jude 1-4")!, "Jude")).toBe("Jude 1:1-4");
  });
});
