import type { EsvPassage } from "../esv/client";

/** LRU memory cache keyed by normalized query (and canonical). */
export class PassageMemoryCache {
  private readonly map = new Map<string, EsvPassage>();

  constructor(private maxSize: number) {}

  setMaxSize(n: number): void {
    this.maxSize = Math.max(1, n);
    this.trim();
  }

  get(query: string): EsvPassage | undefined {
    const key = normalizeKey(query);
    const hit = this.map.get(key);
    if (!hit) return undefined;
    // refresh LRU order
    this.map.delete(key);
    this.map.set(key, hit);
    return hit;
  }

  put(passage: EsvPassage): void {
    const keys = new Set([normalizeKey(passage.query), normalizeKey(passage.canonical)]);
    for (const key of keys) {
      if (this.map.has(key)) this.map.delete(key);
      this.map.set(key, passage);
    }
    this.trim();
  }

  clear(): void {
    this.map.clear();
  }

  size(): number {
    return this.map.size;
  }

  private trim(): void {
    while (this.map.size > this.maxSize) {
      const oldest = this.map.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }
}

function normalizeKey(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}
