import { describe, expect, it } from "vitest";
import {
  bookFromCanonical,
  nextCitationPdfStem,
  slugifyReference,
} from "../src/util/slug";
import { countVersesInReference, estimateVerseCount } from "../src/util/verse-count";

describe("slugifyReference", () => {
  it("slugifies common refs", () => {
    expect(slugifyReference("John 3:16")).toBe("John-3-16");
    expect(slugifyReference("Romans 8:1–4")).toBe("Romans-8-1-4");
  });
});

describe("nextCitationPdfStem", () => {
  it("keeps the unsuffixed stem when free", () => {
    expect(nextCitationPdfStem("Galatians-2-20", () => false)).toBe(
      "Galatians-2-20",
    );
  });

  it("appends -2, -3, … skipping taken names", () => {
    const taken = new Set(["Galatians-2-20", "Galatians-2-20-2"]);
    expect(
      nextCitationPdfStem("Galatians-2-20", (s) => taken.has(s)),
    ).toBe("Galatians-2-20-3");
  });

  it("works for range slugs that already end in a verse number", () => {
    const taken = new Set(["Romans-8-1-4"]);
    expect(nextCitationPdfStem("Romans-8-1-4", (s) => taken.has(s))).toBe(
      "Romans-8-1-4-2",
    );
  });
});

describe("bookFromCanonical", () => {
  it("parses numbered books", () => {
    expect(bookFromCanonical("1 John 1:1")).toBe("1 John");
    expect(bookFromCanonical("Romans 8:1-4")).toBe("Romans");
  });
});

describe("verse counts", () => {
  it("counts ranges", () => {
    expect(countVersesInReference("Romans 8:1-4")).toBe(4);
    expect(countVersesInReference("John 3:16")).toBe(1);
  });

  it("prefers [n] markers in passage text", () => {
    expect(estimateVerseCount("Romans 8:1-4", "[1] A [2] B [3] C [4] D")).toBe(4);
  });
});
