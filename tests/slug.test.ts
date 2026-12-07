import { describe, expect, it } from "vitest";
import { bookFromCanonical, slugifyReference } from "../src/util/slug";
import { countVersesInReference, estimateVerseCount } from "../src/util/verse-count";

describe("slugifyReference", () => {
  it("slugifies common refs", () => {
    expect(slugifyReference("John 3:16")).toBe("John-3-16");
    expect(slugifyReference("Romans 8:1–4")).toBe("Romans-8-1-4");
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
