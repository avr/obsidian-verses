import { Notice, normalizePath, TFile, type App } from "obsidian";
import type { PassageMemoryCache } from "./cache/memory";
import {
  readChapterPassage,
  writeCappedChapterNote,
} from "./cache/verse-notes";
import { EsvApiError, fetchEsvPassage, type EsvPassage } from "./esv/client";
import { buildVerseSlidePdf } from "./pdf/slide";
import { getEsvApiKey } from "./secrets";
import type { ScriptureInsertSettings } from "./settings";
import {
  extractVerseRange,
  parseReference,
  slideTitle,
} from "./util/reference";
import { slugifyReference } from "./util/slug";

export interface InsertResult {
  pdfPath: string;
  notePath?: string;
  fromMemory: boolean;
  fromVaultPdf: boolean;
  fromChapterFile: boolean;
  ms: number;
  canonical: string;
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

  const parsed = parseReference(query);
  if (!parsed) {
    throw new Error(
      `Could not parse “${query}”. Try John 3:16, Romans 8:1-4, or Psalm 23.`,
    );
  }

  let fromMemory = false;
  let fromVaultPdf = false;
  let fromChapterFile = false;

  // Fast path: PDF for this exact citation already exists.
  const existingPdf = await findPdf(app, settings.pdfFolder, slideTitle(parsed, query));
  if (existingPdf) {
    fromVaultPdf = true;
    if (settings.openPdfAfterWrite) await openPdf(app, existingPdf);
    new Notice(
      `PDF ready (cached): ${existingPdf} — FineNotes: Insert PDF / drop.`,
    );
    return {
      pdfPath: existingPdf,
      fromMemory: false,
      fromVaultPdf: true,
      fromChapterFile: false,
      ms: Math.round(performance.now() - started),
      canonical: slideTitle(parsed, query),
    };
  }

  // Resolve chapter text: memory → chapter MD → ESV API.
  let chapter: EsvPassage | undefined =
    memory.get(parsed.chapterQuery) ?? memory.get(query);

  if (chapter) {
    fromMemory = true;
  }

  if (!chapter && settings.writeVerseNotes) {
    const cached = await readChapterPassage(app, settings.verseNotesFolder, parsed);
    if (cached) {
      fromChapterFile = true;
      chapter = {
        query: parsed.chapterQuery,
        canonical: cached.canonical,
        passage: cached.passage,
        fetchedAt: Date.now(),
      };
      memory.put(chapter);
    }
  }

  if (!chapter) {
    const apiKey = await getEsvApiKey(app, settings.esvSecretName);
    if (!apiKey) {
      throw new Error(
        "ESV API key not set. Open Settings → Obsidian Verses → Set / replace.",
      );
    }
    const fetchQuery =
      settings.fetchFullChapter !== false ? parsed.chapterQuery : query;
    try {
      chapter = await fetchEsvPassage({ apiKey, query: fetchQuery });
    } catch (e) {
      if (e instanceof EsvApiError) throw e;
      throw new Error(e instanceof Error ? e.message : "ESV fetch failed.");
    }
    // Normalize memory keys to chapter + original query.
    memory.put({ ...chapter, query: parsed.chapterQuery });
    memory.put({ ...chapter, query });
  }

  const title = slideTitle(parsed, chapter.canonical);
  const slidePassage = extractVerseRange(
    chapter.passage,
    parsed.verseStart,
    parsed.verseEnd,
  );
  const slide: EsvPassage = {
    query,
    canonical: title,
    passage: slidePassage,
    fetchedAt: chapter.fetchedAt,
  };

  const pdfPath = await writeOrReusePdf(app, settings.pdfFolder, slide);

  let notePath: string | undefined;
  if (settings.writeVerseNotes) {
    const note = await writeCappedChapterNote(
      app,
      settings.verseNotesFolder,
      parsed,
      {
        ...chapter,
        query: parsed.chapterQuery,
        canonical: chapter.canonical.includes(":")
          ? parsed.chapterTitle
          : chapter.canonical,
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
    await openPdf(app, pdfPath);
  }

  const ms = Math.round(performance.now() - started);
  const src = fromMemory
    ? "memory"
    : fromChapterFile
      ? "chapter"
      : fromVaultPdf
        ? "vault"
        : "ESV";
  new Notice(
    `${title} → ${pdfPath} (${ms}ms, ${src}). FineNotes: Insert PDF / drop.`,
  );

  return {
    pdfPath,
    notePath,
    fromMemory,
    fromVaultPdf,
    fromChapterFile,
    ms,
    canonical: title,
  };
}

async function findPdf(app: App, folder: string, ref: string): Promise<string | null> {
  const path = normalizePath(`${folder}/${slugifyReference(ref)}.pdf`);
  const f = app.vault.getAbstractFileByPath(path);
  return f instanceof TFile ? path : null;
}

async function writeOrReusePdf(
  app: App,
  folder: string,
  passage: EsvPassage,
): Promise<string> {
  const dir = normalizePath(folder);
  await ensureFolder(app, dir);
  const path = normalizePath(`${dir}/${slugifyReference(passage.canonical)}.pdf`);
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) return path;

  const bytes = await buildVerseSlidePdf({
    canonical: passage.canonical,
    passage: passage.passage,
  });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await app.vault.createBinary(path, copy.buffer);
  return path;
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
