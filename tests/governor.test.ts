import { describe, expect, it } from "vitest";
import { planCacheInsert, type CachedVerseNote } from "../src/cache/governor";

function note(
  path: string,
  book: string,
  verseCount: number,
  fetchedMs: number,
): CachedVerseNote {
  return { path, book, verseCount, fetchedMs };
}

describe("planCacheInsert", () => {
  it("accepts a small insert into an empty cache", () => {
    const d = planCacheInsert([], { book: "John", verseCount: 1 });
    expect(d.ok).toBe(true);
    expect(d.evict).toEqual([]);
  });

  it("refuses a passage larger than half the book", () => {
    // Philemon has 25 verses → half = 12
    const d = planCacheInsert([], { book: "Philemon", verseCount: 20 });
    expect(d.ok).toBe(false);
    expect(d.reason).toMatch(/half of Philemon/i);
  });

  it("evicts LRU notes to stay under the 500 total cap", () => {
    const existing = [
      note("a.md", "Romans", 200, 1),
      note("b.md", "John", 200, 2),
      note("c.md", "Acts", 90, 3),
    ];
    const d = planCacheInsert(existing, { book: "Mark", verseCount: 50 }, { maxTotal: 500 });
    expect(d.ok).toBe(true);
    expect(d.evict[0]).toBe("a.md");
  });

  it("evicts same-book LRU before exceeding half-book", () => {
    // John half = 439
    const existing = [
      note("old.md", "John", 400, 1),
      note("other.md", "Romans", 10, 2),
    ];
    const d = planCacheInsert(existing, { book: "John", verseCount: 50 });
    expect(d.ok).toBe(true);
    expect(d.evict).toContain("old.md");
    expect(d.evict).not.toContain("other.md");
  });

  it("treats refresh of the same path as replacement", () => {
    const existing = [note("Verses/ESV/John/John-3-16.md", "John", 1, 1)];
    const d = planCacheInsert(existing, {
      book: "John",
      verseCount: 1,
      path: "Verses/ESV/John/John-3-16.md",
    });
    expect(d.ok).toBe(true);
    expect(d.evict).toEqual([]);
  });
});
