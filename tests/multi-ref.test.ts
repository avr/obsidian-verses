import { describe, expect, it } from "vitest";
import {
  buildStemPrefix,
  normalizeBatchSlideMode,
  parseReferenceList,
  resolvePdfFolder,
  separatePdfStem,
  splitReferenceList,
  togetherPdfStem,
} from "../src/util/multi-ref";

describe("splitReferenceList", () => {
  it("splits on commas and semicolons", () => {
    expect(
      splitReferenceList("Genesis 1:1-5, Romans 8:1-4; Psalm 23"),
    ).toEqual(["Genesis 1:1-5", "Romans 8:1-4", "Psalm 23"]);
  });

  it("trims and drops empties", () => {
    expect(splitReferenceList("  John 3:16 ;; , gal 2 20 ")).toEqual([
      "John 3:16",
      "gal 2 20",
    ]);
  });

  it("keeps a single ref as one item", () => {
    expect(splitReferenceList("romans 8 1 4")).toEqual(["romans 8 1 4"]);
  });
});

describe("parseReferenceList", () => {
  it("accepts a Navigators-style day list", () => {
    const r = parseReferenceList(
      "Genesis 1:1-5; Romans 8:1-4, Psalm 23",
    );
    expect(r.errors).toEqual([]);
    expect(r.refs).toHaveLength(3);
  });

  it("expands chapter ranges and keeps verse cites", () => {
    const r = parseReferenceList(
      "Genesis 1-2, Psalm 1, Matthew 1:1-17, Acts 1:1-11",
    );
    expect(r.errors).toEqual([]);
    expect(r.refs).toEqual([
      "Genesis 1",
      "Genesis 2",
      "Psalm 1",
      "Matthew 1:1-17",
      "Acts 1:1-11",
    ]);
  });

  it("does not misparse Genesis 1-2 as Genesis 1:2", () => {
    const r = parseReferenceList("Genesis 1-2");
    expect(r.errors).toEqual([]);
    expect(r.refs).toEqual(["Genesis 1", "Genesis 2"]);
    expect(r.refs).not.toContain("Genesis 1:2");
  });

  it("reports bad pieces and keeps good ones", () => {
    const r = parseReferenceList("John 3:16, not a ref, gal 2 20");
    expect(r.refs).toEqual(["John 3:16", "gal 2 20"]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain("not a ref");
  });

  it("errors on empty input", () => {
    expect(parseReferenceList("").errors.length).toBeGreaterThan(0);
    expect(parseReferenceList("  , ; ").refs).toEqual([]);
  });
});

describe("naming", () => {
  it("builds Navigators_Day-N_ prefix when day is set", () => {
    expect(buildStemPrefix({ day: 5 })).toBe("Navigators_Day-5_");
    expect(buildStemPrefix({ settingsPrefix: "Nav", day: 12 })).toBe(
      "Nav_Day-12_",
    );
  });

  it("uses settings prefix without day", () => {
    expect(buildStemPrefix({ settingsPrefix: "Navigators" })).toBe(
      "Navigators_",
    );
    expect(buildStemPrefix({})).toBe("");
  });

  it("names separate slides with prefix + slug", () => {
    expect(
      separatePdfStem({ title: "Romans 8:1-4", day: 3 }),
    ).toBe("Navigators_Day-3_Romans-8-1-4");
    expect(
      separatePdfStem({
        title: "Psalm 23",
        settingsPrefix: "Navigators",
      }),
    ).toBe("Navigators_Psalm-23");
  });

  it("names together PDFs as Day-N or joined slugs", () => {
    expect(
      togetherPdfStem({
        titles: ["Genesis 1:1-5", "Romans 8:1-4"],
        day: 7,
      }),
    ).toBe("Navigators_Day-7");
    expect(
      togetherPdfStem({
        titles: ["Romans 8:1-4", "Psalm 23"],
        settingsPrefix: "Navigators",
      }),
    ).toBe("Navigators_Romans-8-1-4_Psalm-23");
  });

  it("resolves subfolders under VerseSlides", () => {
    expect(resolvePdfFolder("Attachments/VerseSlides", "Navigators")).toBe(
      "Attachments/VerseSlides/Navigators",
    );
    expect(resolvePdfFolder("Attachments/VerseSlides", "")).toBe(
      "Attachments/VerseSlides",
    );
    expect(resolvePdfFolder("Attachments/VerseSlides", "/Navigators/")).toBe(
      "Attachments/VerseSlides/Navigators",
    );
  });
});

describe("normalizeBatchSlideMode", () => {
  it("defaults to separate", () => {
    expect(normalizeBatchSlideMode(undefined)).toBe("separate");
    expect(normalizeBatchSlideMode("together")).toBe("together");
    expect(normalizeBatchSlideMode("other")).toBe("separate");
  });
});
