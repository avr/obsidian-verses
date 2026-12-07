export interface ScriptureInsertSettings {
  /** SecretStorage name for the ESV API key (value never in data.json). */
  esvSecretName: string;
  /** Vault folder for one-page PDFs (no leading/trailing slash). */
  pdfFolder: string;
  /**
   * Root for Disciple’s Journal–style chapter Markdown:
   * `{folder}/{Book}/{Book} {chapter}.md` (default `ESV`).
   */
  verseNotesFolder: string;
  /** Write capped Markdown chapter notes alongside PDFs. */
  writeVerseNotes: boolean;
  /**
   * Fetch and cache the whole chapter for each request (default).
   * PDF slides still use the cited verse range when present.
   */
  fetchFullChapter: boolean;
  /** Also open the PDF in Obsidian after write (helps FineNotes handoff). */
  openPdfAfterWrite: boolean;
  /** Keep last N successful fetches in memory (repeat refs skip network). */
  memoryCacheSize: number;
}

export const DEFAULT_SETTINGS: ScriptureInsertSettings = {
  esvSecretName: "ESV API Key",
  pdfFolder: "Attachments/VerseSlides",
  verseNotesFolder: "ESV",
  writeVerseNotes: true,
  fetchFullChapter: true,
  openPdfAfterWrite: true,
  memoryCacheSize: 24,
};

/** Crossway free-API local-store caps. */
export const ESV_CACHE_MAX_VERSES = 500;
