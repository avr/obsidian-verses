import { describe, expect, it } from "vitest";
import { PassageMemoryCache } from "../src/cache/memory";
import type { EsvPassage } from "../src/esv/client";

function sample(partial: Partial<EsvPassage> & Pick<EsvPassage, "query" | "canonical" | "passage" | "fetchedAt">): EsvPassage {
  return {
    footnotes: [],
    crossrefs: [],
    ...partial,
  };
}

describe("PassageMemoryCache", () => {
  it("returns cached passages and refreshes LRU", () => {
    const cache = new PassageMemoryCache(2);
    cache.put(
      sample({
        query: "John 3:16",
        canonical: "John 3:16",
        passage: "a",
        fetchedAt: 1,
      }),
    );
    cache.put(
      sample({
        query: "Romans 8:1",
        canonical: "Romans 8:1",
        passage: "b",
        fetchedAt: 2,
      }),
    );
    expect(cache.get("john 3:16")?.passage).toBe("a");
    cache.put(
      sample({
        query: "Psalm 23:1",
        canonical: "Psalm 23:1",
        passage: "c",
        fetchedAt: 3,
      }),
    );
    expect(cache.get("Romans 8:1")).toBeUndefined();
    expect(cache.get("John 3:16")?.passage).toBe("a");
    expect(cache.get("Psalm 23:1")?.passage).toBe("c");
  });
});
