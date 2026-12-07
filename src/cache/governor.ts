import { ESV_CACHE_MAX_VERSES } from "../settings";
import { halfBookCap } from "../util/verse-count";

export interface CachedVerseNote {
  path: string;
  book: string;
  verseCount: number;
  fetchedMs: number;
}

export interface GovernorDecision {
  ok: boolean;
  reason?: string;
  /** Paths to delete (LRU) so the insert can proceed. */
  evict: string[];
}

/**
 * Decide whether adding `incoming` verses for `book` fits Crossway caps.
 * If over cap, propose LRU eviction paths until it fits (or refuse if impossible).
 */
export function planCacheInsert(
  existing: CachedVerseNote[],
  incoming: { book: string; verseCount: number; path?: string },
  opts?: { maxTotal?: number },
): GovernorDecision {
  const maxTotal = opts?.maxTotal ?? ESV_CACHE_MAX_VERSES;
  const bookCap = halfBookCap(incoming.book);
  const count = Math.max(1, incoming.verseCount);

  if (count > bookCap) {
    return {
      ok: false,
      reason: `Passage is ${count} verses; half of ${incoming.book} is ${bookCap} under free ESV API rules.`,
      evict: [],
    };
  }
  if (count > maxTotal) {
    return {
      ok: false,
      reason: `Passage is ${count} verses; free ESV local store max is ${maxTotal}.`,
      evict: [],
    };
  }

  // Exclude same path (refresh) from totals.
  const others = existing.filter((e) => e.path !== incoming.path);
  let total = others.reduce((s, e) => s + e.verseCount, 0);
  let bookTotal = others
    .filter((e) => e.book === incoming.book)
    .reduce((s, e) => s + e.verseCount, 0);

  const byLru = [...others].sort((a, b) => a.fetchedMs - b.fetchedMs);
  const evict: string[] = [];

  const needTotal = () => total + count > maxTotal;
  const needBook = () => bookTotal + count > bookCap;

  while (needTotal() || needBook()) {
    const next = byLru.shift();
    if (!next) {
      return {
        ok: false,
        reason: "Cannot fit passage under ≤500 verses / half-book cache without room to evict.",
        evict,
      };
    }
    if (evict.includes(next.path)) continue;
    evict.push(next.path);
    total -= next.verseCount;
    if (next.book === incoming.book) bookTotal -= next.verseCount;
  }

  return { ok: true, evict };
}
