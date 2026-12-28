/**
 * Protestant canon English names (ESV-style) and common shorthand aliases.
 * Paths and PDF titles must use these (or ESV `canonical`), never raw typed shorthand.
 */

export const CANONICAL_BOOKS = [
  "Genesis",
  "Exodus",
  "Leviticus",
  "Numbers",
  "Deuteronomy",
  "Joshua",
  "Judges",
  "Ruth",
  "1 Samuel",
  "2 Samuel",
  "1 Kings",
  "2 Kings",
  "1 Chronicles",
  "2 Chronicles",
  "Ezra",
  "Nehemiah",
  "Esther",
  "Job",
  "Psalm",
  "Proverbs",
  "Ecclesiastes",
  "Song of Solomon",
  "Isaiah",
  "Jeremiah",
  "Lamentations",
  "Ezekiel",
  "Daniel",
  "Hosea",
  "Joel",
  "Amos",
  "Obadiah",
  "Jonah",
  "Micah",
  "Nahum",
  "Habakkuk",
  "Zephaniah",
  "Haggai",
  "Zechariah",
  "Malachi",
  "Matthew",
  "Mark",
  "Luke",
  "John",
  "Acts",
  "Romans",
  "1 Corinthians",
  "2 Corinthians",
  "Galatians",
  "Ephesians",
  "Philippians",
  "Colossians",
  "1 Thessalonians",
  "2 Thessalonians",
  "1 Timothy",
  "2 Timothy",
  "Titus",
  "Philemon",
  "Hebrews",
  "James",
  "1 Peter",
  "2 Peter",
  "1 John",
  "2 John",
  "3 John",
  "Jude",
  "Revelation",
] as const;

export type CanonicalBook = (typeof CANONICAL_BOOKS)[number];

/** Alias key → canonical English book name. Keys are lowercased, spaces collapsed. */
const ALIASES: Record<string, CanonicalBook> = {
  // OT
  gen: "Genesis",
  ge: "Genesis",
  gn: "Genesis",
  genesis: "Genesis",
  ex: "Exodus",
  exo: "Exodus",
  exod: "Exodus",
  exodus: "Exodus",
  lev: "Leviticus",
  le: "Leviticus",
  lv: "Leviticus",
  leviticus: "Leviticus",
  num: "Numbers",
  nu: "Numbers",
  nm: "Numbers",
  numbers: "Numbers",
  deut: "Deuteronomy",
  de: "Deuteronomy",
  dt: "Deuteronomy",
  deuteronomy: "Deuteronomy",
  josh: "Joshua",
  jos: "Joshua",
  joshua: "Joshua",
  judg: "Judges",
  jdg: "Judges",
  ju: "Judges",
  judges: "Judges",
  ruth: "Ruth",
  ru: "Ruth",
  "1 sam": "1 Samuel",
  "1sam": "1 Samuel",
  "1 sa": "1 Samuel",
  "1 samuel": "1 Samuel",
  "2 sam": "2 Samuel",
  "2sam": "2 Samuel",
  "2 sa": "2 Samuel",
  "2 samuel": "2 Samuel",
  "1 kgs": "1 Kings",
  "1ki": "1 Kings",
  "1 ki": "1 Kings",
  "1 kings": "1 Kings",
  "2 kgs": "2 Kings",
  "2ki": "2 Kings",
  "2 ki": "2 Kings",
  "2 kings": "2 Kings",
  "1 chr": "1 Chronicles",
  "1ch": "1 Chronicles",
  "1 chron": "1 Chronicles",
  "1 chronicles": "1 Chronicles",
  "2 chr": "2 Chronicles",
  "2ch": "2 Chronicles",
  "2 chron": "2 Chronicles",
  "2 chronicles": "2 Chronicles",
  ezra: "Ezra",
  ezr: "Ezra",
  neh: "Nehemiah",
  ne: "Nehemiah",
  nehemiah: "Nehemiah",
  esth: "Esther",
  es: "Esther",
  esther: "Esther",
  job: "Job",
  jb: "Job",
  ps: "Psalm",
  psa: "Psalm",
  psalm: "Psalm",
  psalms: "Psalm",
  prov: "Proverbs",
  pr: "Proverbs",
  prv: "Proverbs",
  proverbs: "Proverbs",
  eccl: "Ecclesiastes",
  ecc: "Ecclesiastes",
  qoheleth: "Ecclesiastes",
  ecclesiastes: "Ecclesiastes",
  song: "Song of Solomon",
  sos: "Song of Solomon",
  "song of songs": "Song of Solomon",
  "song of solomon": "Song of Solomon",
  "canticle of canticles": "Song of Solomon",
  isa: "Isaiah",
  is: "Isaiah",
  isaiah: "Isaiah",
  jer: "Jeremiah",
  je: "Jeremiah",
  jeremiah: "Jeremiah",
  lam: "Lamentations",
  la: "Lamentations",
  lamentations: "Lamentations",
  ezek: "Ezekiel",
  eze: "Ezekiel",
  ez: "Ezekiel",
  ezekiel: "Ezekiel",
  dan: "Daniel",
  da: "Daniel",
  dn: "Daniel",
  daniel: "Daniel",
  hos: "Hosea",
  ho: "Hosea",
  hosea: "Hosea",
  joel: "Joel",
  jl: "Joel",
  amos: "Amos",
  am: "Amos",
  obad: "Obadiah",
  ob: "Obadiah",
  obadiah: "Obadiah",
  jonah: "Jonah",
  jon: "Jonah",
  mic: "Micah",
  mi: "Micah",
  micah: "Micah",
  nah: "Nahum",
  na: "Nahum",
  nahum: "Nahum",
  hab: "Habakkuk",
  hb: "Habakkuk",
  habakkuk: "Habakkuk",
  zeph: "Zephaniah",
  zep: "Zephaniah",
  zp: "Zephaniah",
  zephaniah: "Zephaniah",
  hag: "Haggai",
  hg: "Haggai",
  haggai: "Haggai",
  zech: "Zechariah",
  zec: "Zechariah",
  zc: "Zechariah",
  zechariah: "Zechariah",
  mal: "Malachi",
  ml: "Malachi",
  malachi: "Malachi",
  // NT
  matt: "Matthew",
  mt: "Matthew",
  mat: "Matthew",
  matthew: "Matthew",
  mark: "Mark",
  mk: "Mark",
  mr: "Mark",
  luke: "Luke",
  lk: "Luke",
  lu: "Luke",
  john: "John",
  jn: "John",
  joh: "John",
  acts: "Acts",
  ac: "Acts",
  rom: "Romans",
  ro: "Romans",
  rm: "Romans",
  romans: "Romans",
  "1 cor": "1 Corinthians",
  "1cor": "1 Corinthians",
  "1 co": "1 Corinthians",
  "1 corinthians": "1 Corinthians",
  "2 cor": "2 Corinthians",
  "2cor": "2 Corinthians",
  "2 co": "2 Corinthians",
  "2 corinthians": "2 Corinthians",
  gal: "Galatians",
  ga: "Galatians",
  galatians: "Galatians",
  // common misspelling seen in vaults
  galations: "Galatians",
  eph: "Ephesians",
  ephesians: "Ephesians",
  phil: "Philippians",
  php: "Philippians",
  phillipians: "Philippians",
  philippians: "Philippians",
  col: "Colossians",
  colossians: "Colossians",
  "1 thess": "1 Thessalonians",
  "1th": "1 Thessalonians",
  "1 thes": "1 Thessalonians",
  "1 thessalonians": "1 Thessalonians",
  "2 thess": "2 Thessalonians",
  "2th": "2 Thessalonians",
  "2 thes": "2 Thessalonians",
  "2 thessalonians": "2 Thessalonians",
  "1 tim": "1 Timothy",
  "1ti": "1 Timothy",
  "1 timothy": "1 Timothy",
  "2 tim": "2 Timothy",
  "2ti": "2 Timothy",
  "2 timothy": "2 Timothy",
  titus: "Titus",
  tit: "Titus",
  phlm: "Philemon",
  phm: "Philemon",
  philemon: "Philemon",
  heb: "Hebrews",
  he: "Hebrews",
  hebrews: "Hebrews",
  jas: "James",
  jm: "James",
  james: "James",
  "1 pet": "1 Peter",
  "1pe": "1 Peter",
  "1 pt": "1 Peter",
  "1 peter": "1 Peter",
  "2 pet": "2 Peter",
  "2pe": "2 Peter",
  "2 pt": "2 Peter",
  "2 peter": "2 Peter",
  "1 jn": "1 John",
  "1john": "1 John",
  "1 jo": "1 John",
  "1 john": "1 John",
  "2 jn": "2 John",
  "2john": "2 John",
  "2 jo": "2 John",
  "2 john": "2 John",
  "3 jn": "3 John",
  "3john": "3 John",
  "3 jo": "3 John",
  "3 john": "3 John",
  jude: "Jude",
  jud: "Jude",
  rev: "Revelation",
  re: "Revelation",
  revelation: "Revelation",
  apocalypse: "Revelation",
};

function aliasKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ");
}

/** Map typed / shorthand / misspelled book text to ESV-style English name when known. */
export function resolveBookName(raw: string): string {
  const t = raw.trim().replace(/\s+/g, " ");
  if (!t) return t;
  const key = aliasKey(t);
  if (ALIASES[key]) return ALIASES[key]!;
  // "1John" / "1john" without space
  const glued = aliasKey(t.replace(/^(\d)\s*/, "$1 "));
  if (ALIASES[glued]) return ALIASES[glued]!;
  const noSpace = aliasKey(t.replace(/\s+/g, ""));
  if (ALIASES[noSpace]) return ALIASES[noSpace]!;
  // Title-case unknown multi-word (best effort) — still prefer ESV canonical later.
  return t.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

/**
 * Book folder / display name from an ESV `canonical` string such as
 * `Galatians 2`, `Galatians 2:20`, `1 John 1:1`, `Song of Solomon 2:1`,
 * `Jude` (single-chapter book), or a same-book chapter span `Nahum 1-3`.
 */
export function bookFromCanonical(canonical: string): string {
  const t = canonical.trim();
  if (!t) return "";
  // Book + chapter; optional verse cite (`2:20`, `2:1-4`), chapter span (`1-3`),
  // or cross-chapter verse range (`1:26-2:3`).
  const m = t.match(
    /^((?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+\d+(?:(?:\s*:\s*\d+)?(?:\s*[-–—]\s*\d+(?:\s*:\s*\d+)?)?)?\s*$/,
  );
  if (!m?.[1]) {
    return isSingleChapterBook(t) ? resolveBookName(t) : "";
  }
  return resolveBookName(m[1].trim());
}

/**
 * Books where PDF hanging verse gutters belong (poetry line measure).
 * Prose (Romans, Gospels, …) keeps verse numbers flush/inline.
 */
const POETRY_BOOKS = new Set<string>([
  "Job",
  "Psalm",
  "Proverbs",
  "Ecclesiastes",
  "Song of Solomon",
  "Lamentations",
]);

/** True for Psalm and similar poetry books (PDF hanging gutter only). */
export function isPoetryBook(bookOrCanonical: string): boolean {
  const raw = bookOrCanonical.trim();
  if (!raw) return false;
  const fromCanon = bookFromCanonical(raw);
  const book = resolveBookName(fromCanon || raw);
  return POETRY_BOOKS.has(book);
}

/** Chapter number from ESV canonical, or null if missing. */
export function chapterFromCanonical(canonical: string): number | null {
  const m = canonical
    .trim()
    .match(
      /^(?:(?:\d\s+)?[A-Za-z]+(?:\s+(?:of\s+)?[A-Za-z]+){0,3})\s+(\d+)(?:\s*:|$)/,
    );
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

/** Protestant chapter counts (for Previous/Next nav, markdown-webp style). */
export const CHAPTER_COUNTS: Record<CanonicalBook, number> = {
  Genesis: 50,
  Exodus: 40,
  Leviticus: 27,
  Numbers: 36,
  Deuteronomy: 34,
  Joshua: 24,
  Judges: 21,
  Ruth: 4,
  "1 Samuel": 31,
  "2 Samuel": 24,
  "1 Kings": 22,
  "2 Kings": 25,
  "1 Chronicles": 29,
  "2 Chronicles": 36,
  Ezra: 10,
  Nehemiah: 13,
  Esther: 10,
  Job: 42,
  Psalm: 150,
  Proverbs: 31,
  Ecclesiastes: 12,
  "Song of Solomon": 8,
  Isaiah: 66,
  Jeremiah: 52,
  Lamentations: 5,
  Ezekiel: 48,
  Daniel: 12,
  Hosea: 14,
  Joel: 3,
  Amos: 9,
  Obadiah: 1,
  Jonah: 4,
  Micah: 7,
  Nahum: 3,
  Habakkuk: 3,
  Zephaniah: 3,
  Haggai: 2,
  Zechariah: 14,
  Malachi: 4,
  Matthew: 28,
  Mark: 16,
  Luke: 24,
  John: 21,
  Acts: 28,
  Romans: 16,
  "1 Corinthians": 16,
  "2 Corinthians": 13,
  Galatians: 6,
  Ephesians: 6,
  Philippians: 4,
  Colossians: 4,
  "1 Thessalonians": 5,
  "2 Thessalonians": 3,
  "1 Timothy": 6,
  "2 Timothy": 4,
  Titus: 3,
  Philemon: 1,
  Hebrews: 13,
  James: 5,
  "1 Peter": 5,
  "2 Peter": 3,
  "1 John": 5,
  "2 John": 1,
  "3 John": 1,
  Jude: 1,
  Revelation: 22,
};

/** True for the five single-chapter books (Obadiah, Philemon, 2 John, 3 John, Jude). */
export function isSingleChapterBook(book: string): boolean {
  const resolved = resolveBookName(book);
  return CHAPTER_COUNTS[resolved as CanonicalBook] === 1;
}

export function adjacentChapter(
  book: string,
  chapter: number,
  delta: -1 | 1,
): { book: string; chapter: number } | null {
  const resolved = resolveBookName(book);
  const idx = CANONICAL_BOOKS.indexOf(resolved as CanonicalBook);
  if (idx < 0) return null;
  const count = CHAPTER_COUNTS[resolved as CanonicalBook];
  const nextChapter = chapter + delta;
  if (nextChapter >= 1 && nextChapter <= count) {
    return { book: resolved, chapter: nextChapter };
  }
  const neighborIdx = idx + delta;
  if (neighborIdx < 0 || neighborIdx >= CANONICAL_BOOKS.length) return null;
  const neighbor = CANONICAL_BOOKS[neighborIdx]!;
  const neighborCount = CHAPTER_COUNTS[neighbor];
  return {
    book: neighbor,
    chapter: delta === 1 ? 1 : neighborCount,
  };
}
