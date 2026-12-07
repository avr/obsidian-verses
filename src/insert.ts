import { Notice, normalizePath, TFile, type App } from "obsidian";
import type { PassageMemoryCache } from "./cache/memory";
import { writeCappedVerseNote } from "./cache/verse-notes";
import { EsvApiError, fetchEsvPassage, type EsvPassage } from "./esv/client";
import { buildVerseSlidePdf } from "./pdf/slide";
import { getEsvApiKey } from "./secrets";
import type { ScriptureInsertSettings } from "./settings";
import { slugifyReference } from "./util/slug";

export interface InsertResult {
  pdfPath: string;
  notePath?: string;
  fromMemory: boolean;
  fromVaultPdf: boolean;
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

  let fromMemory = false;
  let fromVaultPdf = false;
  let passage: EsvPassage | undefined = memory.get(query);

  if (passage) {
    fromMemory = true;
  }

  // Fast path: identical PDF already in vault (repeat refs during a sermon).
  if (!passage) {
    const existingByQuery = await findPdf(app, settings.pdfFolder, query);
    if (existingByQuery) {
      fromVaultPdf = true;
      if (settings.openPdfAfterWrite) {
        await openPdf(app, existingByQuery);
      }
      new Notice(
        `PDF ready (cached): ${existingByQuery} — FineNotes: Insert PDF / drop.`,
      );
      return {
        pdfPath: existingByQuery,
        fromMemory: false,
        fromVaultPdf: true,
        ms: Math.round(performance.now() - started),
        canonical: query,
      };
    }
  }

  if (!passage) {
    const apiKey = await getEsvApiKey(app, settings.esvSecretName);
    if (!apiKey) {
      throw new Error(
        "ESV API key not set. Open Settings → Bible Notes Scripture Insert → Set / replace.",
      );
    }
    try {
      passage = await fetchEsvPassage({ apiKey, query });
    } catch (e) {
      if (e instanceof EsvApiError) throw e;
      throw new Error(e instanceof Error ? e.message : "ESV fetch failed.");
    }
    memory.put(passage);
  }

  const pdfPath = await writeOrReusePdf(app, settings.pdfFolder, passage);
  const reused = fromMemory || fromVaultPdf;
  if (reused && (await findPdf(app, settings.pdfFolder, passage.canonical))) {
    fromVaultPdf = fromVaultPdf || !fromMemory;
  }

  let notePath: string | undefined;
  if (settings.writeVerseNotes) {
    const note = await writeCappedVerseNote(app, settings.verseNotesFolder, passage);
    if (note.skipped) {
      new Notice(`PDF saved; verse note skipped: ${note.skipped}`);
    } else {
      notePath = note.path;
      if (note.evicted.length) {
        new Notice(
          `Evicted ${note.evicted.length} old verse note(s) to stay under ESV cache caps.`,
        );
      }
    }
  }

  if (settings.openPdfAfterWrite) {
    await openPdf(app, pdfPath);
  }

  const ms = Math.round(performance.now() - started);
  const src = fromMemory ? "memory" : fromVaultPdf ? "vault" : "ESV";
  new Notice(
    `${passage.canonical} → ${pdfPath} (${ms}ms, ${src}). FineNotes: Insert PDF / drop.`,
  );

  return {
    pdfPath,
    notePath,
    fromMemory,
    fromVaultPdf,
    ms,
    canonical: passage.canonical,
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
