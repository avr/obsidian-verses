import { describe, expect, it } from "vitest";
import { PassageMemoryCache } from "../src/cache/memory";

describe("PassageMemoryCache", () => {
  it("returns cached passages and refreshes LRU", () => {
    const cache = new PassageMemoryCache(2);
    cache.put({
      query: "John 3:16",
      canonical: "John 3:16",
      passage: "a",
      fetchedAt: 1,
    });
    cache.put({
      query: "Romans 8:1",
      canonical: "Romans 8:1",
      passage: "b",
      fetchedAt: 2,
    });
    expect(cache.get("john 3:16")?.passage).toBe("a");
    cache.put({
      query: "Psalm 23:1",
      canonical: "Psalm 23:1",
      passage: "c",
      fetchedAt: 3,
    });
    // Romans should be evicted (least recently used after John touch)
    expect(cache.get("Romans 8:1")).toBeUndefined();
    expect(cache.get("John 3:16")?.passage).toBe("a");
    expect(cache.get("Psalm 23:1")?.passage).toBe("c");
  });
});
