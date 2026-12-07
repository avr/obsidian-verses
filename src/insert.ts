import { Notice, normalizePath, TFile, type App } from "obsidian";
import type { PassageMemoryCache } from "./cache/memory";
import {
  readChapterPassage,
  writeCappedChapterNote,
} from "./cache/verse-notes";
import { EsvApiError, fetchEsvPassage, type EsvPassage } from "./esv/client";
import { buildVerseSlidePdfDetailed } from "./pdf/slide";
import { getEsvApiKey } from "./secrets";
import type { ScriptureInsertSettings } from "./settings";
import {
  extractVerseRange,
  parseReference,
  slideTitle,
  withCanonicalBook,
} from "./util/reference";
import { slugifyReference } from "./util/slug";
import { stripFootnotesForPdf } from "./esv/footnotes";
import { extractShapedVerseRange } from "./esv/poetry-html";
import { stripMarkdownArtifacts } from "./util/strip-md";

export interface InsertResult {
  pdfPath: string;
  notePath?: string;
  fromMemory: boolean;
  fromVaultPdf: boolean;
  fromChapterFile: boolean;
  ms: number;
  canonical: string;
  pdfPageCount?: number;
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
): Promise<InsertResult> {
  const started = performance.now();
  const query = reference.trim();
  if (!query) throw new Error("Reference is empty.");

  const parsedIn = parseReference(query);
  if (!parsedIn) {
    throw new Error(
      `Could not parse “${query}”. Try John 3:16, Romans 8:1-4, gal 2:20, or Psalm 23.`,
    );
  }

  let fromMemory = false;
  let fromChapterFile = false;
  const wantFidelity = settings.poetryFidelity === true;

  // Resolve chapter text: memory → chapter Markdown → ESV API (API only if miss).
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

  // Poetry fidelity needs HTML-shaped lines; refetch if cache/memory lacks them.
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
        poetryFidelity: wantFidelity,
      });
    } catch (e) {
      if (e instanceof EsvApiError) throw e;
      throw new Error(e instanceof Error ? e.message : "ESV fetch failed.");
    }
    memory.put({ ...chapter, query: parsedIn.chapterQuery });
    memory.put({ ...chapter, query });
  }

  // Book folder + PDF titles come from ESV canonical, never typed shorthand.
  const parsed = withCanonicalBook(parsedIn, chapter.canonical);
  const title = slideTitle(parsed, chapter.canonical);

  // Never let chapter-note headings / MD chrome / footnote marks into the PDF body.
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

  // Always regenerate so auto-fit / style settings apply (local PDF build is cheap).
  const pdf = await writePdf(app, settings, slide);
  lastPdfPath = pdf.path;

  let notePath: string | undefined;
  if (settings.writeVerseNotes) {
    const note = await writeCappedChapterNote(
      app,
      settings.verseNotesFolder,
      parsed,
      {
        ...chapter,
        query: parsed.chapterQuery,
        canonical: `${parsed.book} ${parsed.chapter}`,
        shapedLines: wantFidelity ? chapter.shapedLines : undefined,
      },
    );
    if (note.skipped) {
      new Notice(`PDF saved; chapter note skipped: ${note.skipped}`);
    } else {
      notePath = note.path;
      if (note.evicted.length) {
        new Notice(
          `Evicted ${note.evicted.length} old chapter file(s) to stay under ESV cache caps.`,
        );
      }
    }
  }

  if (settings.openPdfAfterWrite) {
    await openPdf(app, pdf.path);
  }

  const ms = Math.round(performance.now() - started);
  const src = fromMemory
    ? "memory"
    : fromChapterFile
      ? "chapter-cache"
      : "ESV";
  const pageNote =
    pdf.pageCount > 1 ? ` ${pdf.pageCount} pages (CPL auto-fit; no verses dropped).` : "";
  new Notice(
    `${title} → ${pdf.path} (${ms}ms, ${src}, ${pdf.bodySize}pt).${pageNote} FineNotes: Insert PDF / drop.`,
  );

  return {
    pdfPath: pdf.path,
    notePath,
    fromMemory,
    fromVaultPdf: pdf.reused,
    fromChapterFile,
    ms,
    canonical: title,
    pdfPageCount: pdf.pageCount,
  };
}

async function writePdf(
  app: App,
  settings: ScriptureInsertSettings,
  passage: EsvPassage,
): Promise<{
  path: string;
  pageCount: number;
  bodySize: number;
  reused: boolean;
}> {
  const dir = normalizePath(settings.pdfFolder);
  await ensureFolder(app, dir);
  const path = normalizePath(
    `${dir}/${slugifyReference(passage.canonical)}.pdf`,
  );
  const detailed = await buildVerseSlidePdfDetailed({
    canonical: passage.canonical,
    passage: passage.passage,
    style: settings.slideStyle,
    shapedLines: passage.shapedLines,
  });
  const copy = new Uint8Array(detailed.bytes.byteLength);
  copy.set(detailed.bytes);
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) {
    await app.vault.modifyBinary(existing, copy.buffer);
    return {
      path,
      pageCount: detailed.pageCount,
      bodySize: detailed.bodySize,
      reused: true,
    };
  }
  await app.vault.createBinary(path, copy.buffer);
  return {
    path,
    pageCount: detailed.pageCount,
    bodySize: detailed.bodySize,
    reused: false,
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
