import { Notice, normalizePath, TFile, type App } from "obsidian";
import { PDFDocument } from "pdf-lib";
import type { PassageMemoryCache } from "./cache/memory";
import {
  readChapterPassage,
  writeCappedChapterNote,
} from "./cache/verse-notes";
import { EsvApiError, fetchEsvPassage, type EsvPassage } from "./esv/client";
import { buildVerseSlidePdfDetailed } from "./pdf/slide";
import {
  normalizeSlideStyle,
  type SlideStyle,
} from "./pdf/style";
import { getEsvApiKey } from "./secrets";
import type { ScriptureInsertSettings } from "./settings";
import { stripFootnotesForPdf } from "./esv/footnotes";
import { extractShapedVerseRange } from "./esv/poetry-html";
import {
  normalizePlanDay,
  parseReferenceList,
  resolvePdfFolder,
  separatePdfStem,
  togetherPdfStem,
  type BatchSlideMode,
} from "./util/multi-ref";
import {
  chapterRangeTitle,
  combineChapterRangeBodies,
  expandChapterRange,
  extractVerseRange,
  MAX_CHAPTER_RANGE,
  parseChapterRange,
  parseReference,
  slideTitle,
  withCanonicalBook,
  type ChapterRange,
  type ParsedReference,
} from "./util/reference";
import { nextCitationPdfStem } from "./util/slug";
import { stripMarkdownArtifacts } from "./util/strip-md";

export interface InsertResult {
  pdfPath: string;
  notePath?: string;
  fromMemory: boolean;
  /** @deprecated Always false since 0.3.10 — Insert writes a new version instead of keeping. */
  fromVaultPdf: boolean;
  fromChapterFile: boolean;
  ms: number;
  canonical: string;
  pdfPageCount?: number;
  /** @deprecated Always false since 0.3.10 — Insert no longer preserves an existing PDF. */
  pdfPreserved?: boolean;
  /** True when Insert wrote a numbered sibling (`-2`, `-3`, …) because the original existed. */
  pdfVersioned?: boolean;
}

export interface InsertOptions {
  /**
   * When true, overwrite the original (unsuffixed) citation PDF after confirm.
   * Default false (Insert): create the unsuffixed PDF if missing, else write the
   * next free `-2` / `-3` / … sibling so FineNotes markup on prior files stays.
   */
  regeneratePdf?: boolean;
  /** Per-insert slide overrides (e.g. dialog Columns). Merged over settings. */
  slideStyle?: Partial<SlideStyle>;
  /** Override PDF folder (already includes optional plan-day path). */
  pdfFolder?: string;
  /**
   * Stem builder after ESV canonical title is known.
   * Default: citation slug only.
   */
  stemFromTitle?: (canonicalTitle: string) => string;
  /** Skip opening the PDF (batch opens once at the end). */
  skipOpen?: boolean;
  /** Skip the per-ref Notice (batch shows a summary). */
  skipNotice?: boolean;
}

export interface BatchInsertOptions {
  regeneratePdf?: boolean;
  slideStyle?: Partial<SlideStyle>;
  /** separate = one PDF per ref; together = one multi-page PDF. */
  mode?: BatchSlideMode;
  /**
   * Freeform Plan day (`002`, `01-01`, …). When set, file is
   * `{pdfFolder}/{planDaySubfolder}/{day}.pdf`. Null/blank = citation naming.
   */
  day?: string | null;
}

/** Last successful PDF path (for FineNotes handoff helpers). */
let lastPdfPath: string | null = null;

export function getLastVersePdfPath(): string | null {
  return lastPdfPath;
}

export async function insertScripturePassage(
  app: App,
  settings: ScriptureInsertSettings,
  memory: PassageMemoryCache,
  reference: string,
  options: InsertOptions = {},
): Promise<InsertResult> {
  const started = performance.now();
  const prepared = await prepareSlide(app, settings, memory, reference);
  const slideStyle = normalizeSlideStyle({
    ...settings.slideStyle,
    ...(options.slideStyle ?? {}),
  });
  const pdfFolder =
    options.pdfFolder ?? resolvePdfFolder(settings.pdfFolder);
  const baseStem = options.stemFromTitle
    ? options.stemFromTitle(prepared.title)
    : separatePdfStem({ title: prepared.title });

  const detailed = await buildVerseSlidePdfDetailed({
    canonical: prepared.slide.canonical,
    passage: prepared.slide.passage,
    style: slideStyle,
    shapedLines: prepared.slide.shapedLines,
  });
  const regeneratePdf = options.regeneratePdf === true;
  const pdf = await writePdfFile(app, pdfFolder, baseStem, detailed.bytes, {
    overwrite: regeneratePdf,
    pageCount: detailed.pageCount,
    bodySize: detailed.bodySize,
  });
  lastPdfPath = pdf.path;

  let notePath: string | undefined;
  if (settings.writeVerseNotes) {
    notePath = await writePreparedChapterNotes(
      app,
      settings,
      prepared,
      options.skipNotice === true,
    );
  }

  if (settings.openPdfAfterWrite && !options.skipOpen) {
    await openPdf(app, pdf.path);
  }

  const ms = Math.round(performance.now() - started);
  if (!options.skipNotice) {
    noticeOne(prepared.title, pdf, ms, prepared, regeneratePdf);
  }

  return {
    pdfPath: pdf.path,
    notePath,
    fromMemory: prepared.fromMemory,
    fromVaultPdf: false,
    fromChapterFile: prepared.fromChapterFile,
    ms,
    canonical: prepared.title,
    pdfPageCount: pdf.pageCount,
    pdfPreserved: false,
    pdfVersioned: pdf.versioned,
  };
}

/**
 * Insert one or more references (comma/semicolon list).
 * Separate → one PDF per citation (chapter ranges like Nahum 1-3 are one PDF).
 * Together → one PDF with each citation’s pages appended.
 */
export async function insertScriptureBatch(
  app: App,
  settings: ScriptureInsertSettings,
  memory: PassageMemoryCache,
  referenceList: string,
  options: BatchInsertOptions = {},
): Promise<InsertResult[]> {
  const listed = parseReferenceList(referenceList);
  if (listed.refs.length === 0) {
    throw new Error(
      listed.errors[0] ??
        "Could not parse references. Try John 3:16, Romans 8:1-4; Psalm 23.",
    );
  }
  if (listed.errors.length) {
    throw new Error(
      `${listed.errors[0]} Fix the list (comma or semicolon between refs).`,
    );
  }

  const mode: BatchSlideMode =
    options.mode ?? settings.batchSlideMode ?? "separate";
  const day = normalizePlanDay(options.day);
  const pdfFolder = resolvePdfFolder(settings.pdfFolder, {
    planDaySubfolder: settings.planDaySubfolder,
    day,
  });
  // Resolve full style once so Settings font/layout/colors inherit on multi-ref
  // (dialog may only override columns).
  const slideStyle = normalizeSlideStyle({
    ...settings.slideStyle,
    ...(options.slideStyle ?? {}),
  });
  const regeneratePdf = options.regeneratePdf === true;

  if (mode === "together" && listed.refs.length >= 1) {
    return [
      await insertTogether(app, settings, memory, listed.refs, {
        regeneratePdf,
        slideStyle,
        pdfFolder,
        day,
      }),
    ];
  }

  const started = performance.now();
  const results: InsertResult[] = [];
  for (const ref of listed.refs) {
    results.push(
      await insertScripturePassage(app, settings, memory, ref, {
        regeneratePdf,
        slideStyle,
        pdfFolder,
        skipOpen: listed.refs.length > 1,
        skipNotice: listed.refs.length > 1,
        stemFromTitle: (title) =>
          separatePdfStem({ title, day, multi: listed.refs.length > 1 }),
      }),
    );
  }

  if (listed.refs.length > 1) {
    const ms = Math.round(performance.now() - started);
    const last = results[results.length - 1]!;
    if (settings.openPdfAfterWrite) {
      await openPdf(app, last.pdfPath);
    }
    lastPdfPath = last.pdfPath;
    new Notice(
      `${results.length} slides → ${pdfFolder} (${ms}ms). Last: ${last.pdfPath}. FineNotes: Insert PDF / drop.`,
    );
  }

  return results;
}

interface PreparedSlide {
  query: string;
  title: string;
  slide: EsvPassage;
  parsed: ParsedReference;
  chapter: EsvPassage;
  fromMemory: boolean;
  fromChapterFile: boolean;
  wantFidelity: boolean;
  /**
   * When the citation is a chapter span (`Nahum 1-3`), each whole chapter
   * prepared for cache notes. PDF uses the combined `slide` under one title.
   */
  rangeParts?: PreparedSlide[];
}

async function prepareSlide(
  app: App,
  settings: ScriptureInsertSettings,
  memory: PassageMemoryCache,
  reference: string,
): Promise<PreparedSlide> {
  const query = reference.trim();
  if (!query) throw new Error("Reference is empty.");

  const range = parseChapterRange(query);
  if (range) {
    return prepareChapterRangeSlide(app, settings, memory, query, range);
  }

  return prepareSingleChapterSlide(app, settings, memory, query);
}

/**
 * Same-book chapter span → one continuous PDF under one citation title.
 * Chapters are fetched/cached individually, then joined for layout.
 */
async function prepareChapterRangeSlide(
  app: App,
  settings: ScriptureInsertSettings,
  memory: PassageMemoryCache,
  query: string,
  range: ChapterRange,
): Promise<PreparedSlide> {
  const span = range.chapterEnd - range.chapterStart + 1;
  if (span > MAX_CHAPTER_RANGE) {
    throw new Error(
      `Chapter range “${query}” is too long (max ${MAX_CHAPTER_RANGE}).`,
    );
  }

  const parts: PreparedSlide[] = [];
  for (const chapterRef of expandChapterRange(range)) {
    parts.push(
      await prepareSingleChapterSlide(app, settings, memory, chapterRef),
    );
  }
  if (parts.length === 0) {
    throw new Error(`Could not prepare chapter range “${query}”.`);
  }

  const book = parts[0]!.parsed.book;
  const title = chapterRangeTitle({
    ...range,
    book,
  });
  // Prefer shapedLines only when every chapter has them; otherwise the PDF
  // layout uses shapedLines instead of passage and drops unshaped chapters.
  const combined = combineChapterRangeBodies(
    parts.map((p) => ({
      passage: p.slide.passage,
      shapedLines: p.slide.shapedLines,
    })),
  );

  return {
    query,
    title,
    slide: {
      query,
      canonical: title,
      passage: combined.passage,
      footnotes: [],
      crossrefs: [],
      shapedLines: combined.shapedLines,
      fetchedAt: parts[0]!.chapter.fetchedAt,
    },
    parsed: parts[0]!.parsed,
    chapter: parts[0]!.chapter,
    fromMemory: parts.every((p) => p.fromMemory),
    fromChapterFile: parts.some((p) => p.fromChapterFile),
    wantFidelity: parts[0]!.wantFidelity,
    rangeParts: parts,
  };
}

async function prepareSingleChapterSlide(
  app: App,
  settings: ScriptureInsertSettings,
  memory: PassageMemoryCache,
  reference: string,
): Promise<PreparedSlide> {
  const query = reference.trim();
  if (!query) throw new Error("Reference is empty.");

  const parsedIn = parseReference(query);
  if (!parsedIn) {
    throw new Error(
      `Could not parse “${query}”. Try John 3:16, Romans 8:1-4, Nahum 1-3, gal 2:20, or Psalm 23.`,
    );
  }

  let fromMemory = false;
  let fromChapterFile = false;
  const wantFidelity = settings.poetryFidelity === true;

  let chapter: EsvPassage | undefined =
    memory.get(parsedIn.chapterQuery) ?? memory.get(query);

  if (chapter) {
    fromMemory = true;
  }

  if (!chapter && settings.writeVerseNotes) {
    const cached = await readChapterPassage(
      app,
      settings.verseNotesFolder,
      parsedIn,
    );
    if (cached) {
      fromChapterFile = true;
      chapter = {
        query: parsedIn.chapterQuery,
        canonical: cached.canonical,
        passage: cached.passage,
        footnotes: [],
        crossrefs: [],
        shapedLines: cached.shapedLines,
        fetchedAt: Date.now(),
      };
      memory.put(chapter);
    }
  }

  if (wantFidelity && chapter && !chapter.shapedLines?.length) {
    chapter = undefined;
    fromMemory = false;
    fromChapterFile = false;
  }

  if (!chapter) {
    const apiKey = await getEsvApiKey(app, settings);
    if (!apiKey) {
      throw new Error(
        "ESV API key not set. Open Settings → Verse Slides → Set / replace.",
      );
    }
    const fetchQuery =
      settings.fetchFullChapter !== false ? parsedIn.chapterQuery : query;
    try {
      chapter = await fetchEsvPassage({
        apiKey,
        query: fetchQuery,
        fetchHtml: wantFidelity || settings.writeVerseNotes,
        poetryFidelity: wantFidelity,
      });
    } catch (e) {
      if (e instanceof EsvApiError) throw e;
      throw new Error(e instanceof Error ? e.message : "ESV fetch failed.");
    }
    memory.put({ ...chapter, query: parsedIn.chapterQuery });
    memory.put({ ...chapter, query });
  }

  const parsed = withCanonicalBook(parsedIn, chapter.canonical);
  const title = slideTitle(parsed, chapter.canonical);
  const slidePassage = extractVerseRange(
    stripFootnotesForPdf(stripMarkdownArtifacts(chapter.passage)),
    parsed.verseStart,
    parsed.verseEnd,
  );
  const slideShaped = chapter.shapedLines?.length
    ? extractShapedVerseRange(
        chapter.shapedLines,
        parsed.verseStart,
        parsed.verseEnd,
      )
    : undefined;
  const slide: EsvPassage = {
    query,
    canonical: title,
    passage: slidePassage,
    footnotes: [],
    crossrefs: [],
    shapedLines: slideShaped,
    fetchedAt: chapter.fetchedAt,
  };

  return {
    query,
    title,
    slide,
    parsed,
    chapter,
    fromMemory,
    fromChapterFile,
    wantFidelity,
  };
}

async function insertTogether(
  app: App,
  settings: ScriptureInsertSettings,
  memory: PassageMemoryCache,
  refs: string[],
  opts: {
    regeneratePdf: boolean;
    /** Already merged settings + dialog override. */
    slideStyle: SlideStyle;
    pdfFolder: string;
    day: string | null;
  },
): Promise<InsertResult> {
  const started = performance.now();
  const slideStyle = normalizeSlideStyle(opts.slideStyle);
  const prepared: PreparedSlide[] = [];
  const partBytes: Uint8Array[] = [];
  let totalPages = 0;
  let lastBodySize = 0;

  for (const ref of refs) {
    const p = await prepareSlide(app, settings, memory, ref);
    prepared.push(p);
    const detailed = await buildVerseSlidePdfDetailed({
      canonical: p.slide.canonical,
      passage: p.slide.passage,
      style: slideStyle,
      shapedLines: p.slide.shapedLines,
    });
    partBytes.push(detailed.bytes);
    totalPages += detailed.pageCount;
    lastBodySize = detailed.bodySize;
  }

  const titles = prepared.map((p) => p.title);
  const baseStem = togetherPdfStem({ titles, day: opts.day });
  const merged = await mergePdfBytes(partBytes);
  const pdf = await writePdfFile(app, opts.pdfFolder, baseStem, merged, {
    overwrite: opts.regeneratePdf,
    pageCount: totalPages,
    bodySize: lastBodySize,
  });
  lastPdfPath = pdf.path;

  let notePath: string | undefined;
  if (settings.writeVerseNotes) {
    for (const p of prepared) {
      const path = await writePreparedChapterNotes(app, settings, p, true);
      if (path) notePath = path;
    }
  }

  if (settings.openPdfAfterWrite) {
    await openPdf(app, pdf.path);
  }

  const ms = Math.round(performance.now() - started);
  const label = opts.day
    ? `Day ${opts.day} (${titles.join("; ")})`
    : titles.join("; ");
  const verb =
    opts.regeneratePdf && pdf.overwrote ? "regenerated" : "wrote";
  const versionNote = pdf.versioned
    ? " New version (prior PDF untouched)."
    : "";
  new Notice(
    `${label} → ${pdf.path} ${verb} (${ms}ms, ${totalPages} page(s)).${versionNote} FineNotes: Insert PDF / drop.`,
  );

  return {
    pdfPath: pdf.path,
    notePath,
    fromMemory: prepared.every((p) => p.fromMemory),
    fromVaultPdf: false,
    fromChapterFile: prepared.some((p) => p.fromChapterFile),
    ms,
    canonical: titles.join("; "),
    pdfPageCount: totalPages,
    pdfPreserved: false,
    pdfVersioned: pdf.versioned,
  };
}

async function mergePdfBytes(parts: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const bytes of parts) {
    const src = await PDFDocument.load(bytes);
    const copied = await out.copyPages(src, src.getPageIndices());
    for (const page of copied) out.addPage(page);
  }
  return out.save();
}

/** Write chapter Markdown for a slide; chapter spans write every chapter. */
async function writePreparedChapterNotes(
  app: App,
  settings: ScriptureInsertSettings,
  prepared: PreparedSlide,
  quiet: boolean,
): Promise<string | undefined> {
  const parts = prepared.rangeParts?.length
    ? prepared.rangeParts
    : [prepared];
  let lastPath: string | undefined;
  for (const part of parts) {
    const path = await writeChapterNote(app, settings, part, quiet);
    if (path) lastPath = path;
  }
  return lastPath;
}

async function writeChapterNote(
  app: App,
  settings: ScriptureInsertSettings,
  prepared: PreparedSlide,
  quiet: boolean,
): Promise<string | undefined> {
  const note = await writeCappedChapterNote(
    app,
    settings.verseNotesFolder,
    prepared.parsed,
    {
      ...prepared.chapter,
      query: prepared.parsed.chapterQuery,
      canonical: `${prepared.parsed.book} ${prepared.parsed.chapter}`,
      shapedLines: prepared.wantFidelity
        ? prepared.chapter.shapedLines
        : undefined,
    },
  );
  if (note.skipped) {
    if (!quiet) {
      new Notice(`PDF saved; chapter note skipped: ${note.skipped}`);
    }
    return undefined;
  }
  if (note.evicted.length && !quiet) {
    new Notice(
      `Evicted ${note.evicted.length} old chapter file(s) to stay under ESV cache caps.`,
    );
  }
  return note.path;
}

function noticeOne(
  title: string,
  pdf: { path: string; pageCount: number; bodySize: number; overwrote: boolean; versioned: boolean },
  ms: number,
  prepared: PreparedSlide,
  regeneratePdf: boolean,
): void {
  const src = prepared.fromMemory
    ? "memory"
    : prepared.fromChapterFile
      ? "chapter-cache"
      : "ESV";
  const pageNote =
    pdf.pageCount > 1
      ? ` ${pdf.pageCount} pages (CPL auto-fit; no verses dropped).`
      : "";
  const verb = regeneratePdf && pdf.overwrote ? "regenerated" : "wrote";
  const versionNote = pdf.versioned
    ? " New version (prior PDF untouched)."
    : "";
  new Notice(
    `${title} → ${pdf.path} ${verb} (${ms}ms, ${src}, ${pdf.bodySize}pt).${pageNote}${versionNote} FineNotes: Insert PDF / drop.`,
  );
}

async function writePdfFile(
  app: App,
  folder: string,
  baseStem: string,
  bytes: Uint8Array,
  meta: {
    overwrite: boolean;
    pageCount: number;
    bodySize: number;
  },
): Promise<{
  path: string;
  pageCount: number;
  bodySize: number;
  overwrote: boolean;
  versioned: boolean;
}> {
  const dir = normalizePath(folder);
  await ensureFolder(app, dir);
  const stem = baseStem.trim() || "verse";
  const originalPath = normalizePath(`${dir}/${stem}.pdf`);

  let path = originalPath;
  let versioned = false;
  if (meta.overwrite) {
    path = originalPath;
  } else {
    const free = nextCitationPdfStem(stem, (candidate) => {
      const p = normalizePath(`${dir}/${candidate}.pdf`);
      return app.vault.getAbstractFileByPath(p) instanceof TFile;
    });
    path = normalizePath(`${dir}/${free}.pdf`);
    versioned = free !== stem;
  }

  const existing = app.vault.getAbstractFileByPath(path);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  if (existing instanceof TFile) {
    await app.vault.modifyBinary(existing, copy.buffer);
    return {
      path,
      pageCount: meta.pageCount,
      bodySize: meta.bodySize,
      overwrote: true,
      versioned: false,
    };
  }
  await app.vault.createBinary(path, copy.buffer);
  return {
    path,
    pageCount: meta.pageCount,
    bodySize: meta.bodySize,
    overwrote: false,
    versioned,
  };
}

async function openPdf(app: App, path: string): Promise<void> {
  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) {
    await app.workspace.getLeaf(false).openFile(file);
  }
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  const parts = normalizePath(folder).split("/").filter(Boolean);
  let cur = "";
  for (const part of parts) {
    cur = cur ? `${cur}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(cur)) {
      await app.vault.createFolder(cur);
    }
  }
}
