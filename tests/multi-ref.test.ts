import { describe, expect, it } from "vitest";
import {
  normalizeBatchSlideMode,
  normalizePlanDay,
  parseReferenceList,
  planDayPdfStem,
  resolvePdfFolder,
  separatePdfStem,
  splitReferenceList,
  togetherPdfStem,
} from "../src/util/multi-ref";
import { normalizeSettings } from "../src/settings";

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

  it("keeps chapter ranges as one citation and keeps verse cites", () => {
    const r = parseReferenceList(
      "Genesis 1-2, Psalm 1, Matthew 1:1-17, Acts 1:1-11",
    );
    expect(r.errors).toEqual([]);
    expect(r.refs).toEqual([
      "Genesis 1-2",
      "Psalm 1",
      "Matthew 1:1-17",
      "Acts 1:1-11",
    ]);
  });

  it("does not misparse Genesis 1-2 as Genesis 1:2 or two refs", () => {
    const r = parseReferenceList("Genesis 1-2");
    expect(r.errors).toEqual([]);
    expect(r.refs).toEqual(["Genesis 1-2"]);
    expect(r.refs).not.toContain("Genesis 1:2");
    expect(r.refs).not.toContain("Genesis 1");
    expect(r.refs).not.toContain("Genesis 2");
  });

  it("keeps Nahum 1-3 (hyphen / en / em) as one list token", () => {
    expect(parseReferenceList("Nahum 1-3").refs).toEqual(["Nahum 1-3"]);
    expect(parseReferenceList("Nahum 1–3").refs).toEqual(["Nahum 1-3"]);
    expect(parseReferenceList("Nahum 1—3").refs).toEqual(["Nahum 1-3"]);
    const day = parseReferenceList(
      "John 19:17-27, Revelation 14, Job 36:16-33, Nahum 1-3",
    );
    expect(day.errors).toEqual([]);
    expect(day.refs).toEqual([
      "John 19:17-27",
      "Revelation 14",
      "Job 36:16-33",
      "Nahum 1-3",
    ]);
  });

  it("does not split chapter ranges on hyphen when commas separate refs", () => {
    expect(splitReferenceList("Nahum 1-3, Psalm 1")).toEqual([
      "Nahum 1-3",
      "Psalm 1",
    ]);
  });

  it("names a chapter-range PDF as the full citation slug", () => {
    expect(separatePdfStem({ title: "Nahum 1-3" })).toBe("Nahum-1-3");
    expect(
      togetherPdfStem({
        titles: ["John 19:17-27", "Nahum 1-3"],
      }),
    ).toBe("John-19-17-27_Nahum-1-3");
  });

  it("keeps single-chapter book refs in a reading list", () => {
    const r = parseReferenceList("Nahum 1-3, Jude 1-4, Philemon 6, 3 John");
    expect(r.errors).toEqual([]);
    expect(r.refs).toEqual(["Nahum 1-3", "Jude 1-4", "Philemon 6", "3 John"]);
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
  it("normalizes freeform plan days", () => {
    expect(normalizePlanDay("002")).toBe("002");
    expect(normalizePlanDay("234")).toBe("234");
    expect(normalizePlanDay("01-01")).toBe("01-01");
    expect(normalizePlanDay("10-15")).toBe("10-15");
    expect(normalizePlanDay("  5  ")).toBe("5");
    expect(normalizePlanDay("")).toBeNull();
    expect(normalizePlanDay("   ")).toBeNull();
    expect(normalizePlanDay("01/01")).toBe("01-01");
  });

  it("uses day value as the filename stem when Plan day is set", () => {
    expect(planDayPdfStem("002")).toBe("002");
    expect(separatePdfStem({ title: "Romans 8:1-4", day: "002" })).toBe(
      "002",
    );
    expect(
      separatePdfStem({ title: "Nahum 1-3", day: "002", multi: true }),
    ).toBe("002-Nahum-1-3");
    expect(
      separatePdfStem({ title: "Psalm 1", day: "002", multi: true }),
    ).toBe("002-Psalm-1");
    expect(
      togetherPdfStem({
        titles: ["Genesis 1:1-5", "Romans 8:1-4"],
        day: "01-01",
      }),
    ).toBe("01-01");
  });

  it("names without day as citation slugs", () => {
    expect(separatePdfStem({ title: "Romans 8:1-4" })).toBe("Romans-8-1-4");
    expect(separatePdfStem({ title: "Psalm 23" })).toBe("Psalm-23");
    expect(
      togetherPdfStem({
        titles: ["Genesis 1:1-5", "Romans 8:1-4"],
      }),
    ).toBe("Genesis-1-1-5_Romans-8-1-4");
    expect(
      togetherPdfStem({
        titles: ["Romans 8:1-4", "Psalm 23"],
      }),
    ).toBe("Romans-8-1-4_Psalm-23");
  });

  it("puts plan-day files in the plan subfolder (day is the filename)", () => {
    expect(
      resolvePdfFolder("Attachments/VerseSlides", {
        planDaySubfolder: "bible reading/HEAR",
        day: "002",
      }),
    ).toBe("Attachments/VerseSlides/bible reading/HEAR");
    expect(
      resolvePdfFolder("Attachments/VerseSlides", {
        planDaySubfolder: "bible reading/HEAR",
        day: "01-01",
      }),
    ).toBe("Attachments/VerseSlides/bible reading/HEAR");
    expect(
      resolvePdfFolder("Attachments/VerseSlides", {
        planDaySubfolder: "bible reading/HEAR",
        day: null,
      }),
    ).toBe("Attachments/VerseSlides");
    expect(
      resolvePdfFolder("Attachments/VerseSlides", {
        planDaySubfolder: "",
        day: "234",
      }),
    ).toBe("Attachments/VerseSlides");
    expect(resolvePdfFolder("Attachments/VerseSlides")).toBe(
      "Attachments/VerseSlides",
    );
  });
});

describe("normalizeSettings plan-day migration", () => {
  it("keeps planDaySubfolder and drops legacy prefix/subfolder knobs", () => {
    const s = normalizeSettings({
      planDaySubfolder: "bible reading/HEAR",
      pdfSubfolder: "Navigators",
      pdfNamePrefix: "Navigators",
    } as never);
    expect(s.planDaySubfolder).toBe("bible reading/HEAR");
    expect("pdfSubfolder" in s).toBe(false);
    expect("pdfNamePrefix" in s).toBe(false);
  });

  it("migrates legacy pdfSubfolder into planDaySubfolder", () => {
    const s = normalizeSettings({
      pdfSubfolder: "Navigators",
    } as never);
    expect(s.planDaySubfolder).toBe("Navigators");
  });
});

describe("normalizeBatchSlideMode", () => {
  it("defaults to separate", () => {
    expect(normalizeBatchSlideMode(undefined)).toBe("separate");
    expect(normalizeBatchSlideMode("together")).toBe("together");
    expect(normalizeBatchSlideMode("other")).toBe("separate");
  });
});
