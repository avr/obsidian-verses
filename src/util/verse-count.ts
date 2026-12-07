/**
 * Approximate Protestant canon verse totals (for half-book cache caps).
 * Counts are conventional totals used for Crossway half-book accounting.
 */
export const BOOK_VERSE_TOTALS: Record<string, number> = {
  Genesis: 1533,
  Exodus: 1213,
  Leviticus: 859,
  Numbers: 1288,
  Deuteronomy: 959,
  Joshua: 658,
  Judges: 618,
  Ruth: 85,
  "1 Samuel": 810,
  "2 Samuel": 695,
  "1 Kings": 816,
  "2 Kings": 719,
  "1 Chronicles": 942,
  "2 Chronicles": 822,
  Ezra: 280,
  Nehemiah: 406,
  Esther: 167,
  Job: 1070,
  Psalm: 2461,
  Psalms: 2461,
  Proverbs: 915,
  Ecclesiastes: 222,
  "Song of Solomon": 117,
  Isaiah: 1292,
  Jeremiah: 1364,
  Lamentations: 154,
  Ezekiel: 1273,
  Daniel: 357,
  Hosea: 197,
  Joel: 73,
  Amos: 146,
  Obadiah: 21,
  Jonah: 48,
  Micah: 105,
  Nahum: 47,
  Habakkuk: 56,
  Zephaniah: 53,
  Haggai: 38,
  Zechariah: 211,
  Malachi: 55,
  Matthew: 1071,
  Mark: 678,
  Luke: 1151,
  John: 879,
  Acts: 1007,
  Romans: 433,
  "1 Corinthians": 437,
  "2 Corinthians": 257,
  Galatians: 149,
  Ephesians: 155,
  Philippians: 104,
  Colossians: 95,
  "1 Thessalonians": 89,
  "2 Thessalonians": 47,
  "1 Timothy": 113,
  "2 Timothy": 83,
  Titus: 46,
  Philemon: 25,
  Hebrews: 303,
  James: 108,
  "1 Peter": 105,
  "2 Peter": 61,
  "1 John": 105,
  "2 John": 13,
  "3 John": 14,
  Jude: 25,
  Revelation: 404,
};

/** Half-book verse cap for a named book (floor of total/2). */
export function halfBookCap(book: string): number {
  const total = BOOK_VERSE_TOTALS[book] ?? BOOK_VERSE_TOTALS[normalizeBookKey(book)];
  if (!total) return 250;
  return Math.floor(total / 2);
}

function normalizeBookKey(book: string): string {
  const t = book.trim().replace(/\s+/g, " ");
  if (/^psalms?$/i.test(t)) return "Psalms";
  return t.replace(/^(\d)([A-Za-z])/, "$1 $2");
}

/**
 * Count verses from a reference string when possible
 * (`John 3:16` → 1, `Romans 8:1-4` → 4). Falls back to 1.
 */
export function countVersesInReference(ref: string): number {
  const range = ref.match(/:(\d+)\s*[-–—]\s*(\d+)\b/);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b >= a) return b - a + 1;
  }
  if (/:\d+\b/.test(ref)) return 1;
  // Whole chapter (e.g. "Psalm 23") — treat conservatively as many verses;
  // caller should prefer API passage parsing when available.
  return 1;
}

/** Count verse markers like [1] or superscript-style numbers in ESV text. */
export function countVerseMarkers(passage: string): number {
  const markers = passage.match(/\[\d+\]/g);
  if (markers && markers.length > 0) return markers.length;
  return 0;
}

export function estimateVerseCount(canonical: string, passage: string): number {
  const fromMarkers = countVerseMarkers(passage);
  if (fromMarkers > 0) return fromMarkers;
  return Math.max(1, countVersesInReference(canonical));
}
