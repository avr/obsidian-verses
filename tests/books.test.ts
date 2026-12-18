import { describe, expect, it } from "vitest";
import {
  bookFromCanonical,
  chapterFromCanonical,
  isPoetryBook,
  resolveBookName,
} from "../src/util/books";
import {
  chapterFilePath,
  parseReference,
  slideTitle,
  withCanonicalBook,
} from "../src/util/reference";
import { slugifyReference } from "../src/util/slug";

describe("resolveBookName", () => {
  it("expands shorthand and misspellings", () => {
    expect(resolveBookName("gal")).toBe("Galatians");
    expect(resolveBookName("GAL")).toBe("Galatians");
    expect(resolveBookName("Galations")).toBe("Galatians");
    expect(resolveBookName("1 jn")).toBe("1 John");
    expect(resolveBookName("ps")).toBe("Psalm");
  });
});

describe("bookFromCanonical", () => {
  it("uses ESV canonical, not typed shorthand", () => {
    expect(bookFromCanonical("Galatians 2")).toBe("Galatians");
    expect(bookFromCanonical("Galatians 2:20")).toBe("Galatians");
    expect(bookFromCanonical("1 John 1:1")).toBe("1 John");
    expect(bookFromCanonical("Song of Solomon 2:1")).toBe("Song of Solomon");
    expect(bookFromCanonical("Nahum 1-3")).toBe("Nahum");
    expect(bookFromCanonical("Nahum 1–3")).toBe("Nahum");
  });
});

describe("parseReference aliases", () => {
  it("parses gal 2:20 into Galatians paths", () => {
    const p = parseReference("gal 2:20")!;
    expect(p.book).toBe("Galatians");
    expect(p.chapterQuery).toBe("Galatians 2");
    expect(chapterFilePath("Bibles/ESV", p.book, p.chapter)).toBe(
      "Bibles/ESV/Galatians/Galatians 2.md",
    );
  });
});

describe("slideTitle from ESV canonical", () => {
  it("never keeps typed shorthand in the PDF title", () => {
    const typed = parseReference("gal 2:20")!;
    // Even if parse somehow left a bad book, ESV canonical wins:
    const bad = { ...typed, book: "gal" };
    expect(slideTitle(bad, "Galatians 2")).toBe("Galatians 2:20");
    expect(slugifyReference(slideTitle(bad, "Galatians 2"))).toBe(
      "Galatians-2-20",
    );
  });

  it("withCanonicalBook rewrites folder names", () => {
    const typed = parseReference("gal 2:20")!;
    const fixed = withCanonicalBook({ ...typed, book: "gal" }, "Galatians 2:20");
    expect(fixed.book).toBe("Galatians");
    expect(fixed.chapterTitle).toBe("Galatians 2");
  });
});

describe("chapterFromCanonical", () => {
  it("reads chapter numbers", () => {
    expect(chapterFromCanonical("Galatians 2")).toBe(2);
    expect(chapterFromCanonical("Galatians 2:20")).toBe(2);
  });
});

describe("isPoetryBook", () => {
  it("marks Psalm and similar; not Romans", () => {
    expect(isPoetryBook("Psalm")).toBe(true);
    expect(isPoetryBook("Psalm 23")).toBe(true);
    expect(isPoetryBook("ps")).toBe(true);
    expect(isPoetryBook("Job")).toBe(true);
    expect(isPoetryBook("Proverbs 3:5")).toBe(true);
    expect(isPoetryBook("Song of Solomon 2:1")).toBe(true);
    expect(isPoetryBook("Lamentations")).toBe(true);
    expect(isPoetryBook("Romans")).toBe(false);
    expect(isPoetryBook("Romans 8")).toBe(false);
    expect(isPoetryBook("John 3:16")).toBe(false);
    expect(isPoetryBook("John 18:28-40")).toBe(false);
    expect(isPoetryBook("John 19:17-27")).toBe(false);
    expect(isPoetryBook("Job 35")).toBe(true);
    expect(isPoetryBook("Job 36:16-33")).toBe(true);
    expect(isPoetryBook("Micah 4")).toBe(false);
    expect(isPoetryBook("Nahum 1-3")).toBe(false);
    expect(isPoetryBook("Revelation 12")).toBe(false);
  });
});
