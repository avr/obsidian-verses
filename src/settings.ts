export const DEFAULT_SECRET_ID = "esv-api-key";

export interface ScriptureInsertSettings {
  /**
   * SecretStorage id for the ESV API key (lowercase + dashes only).
   * Value lives in Keychain when available — never commit the raw key.
   */
  esvSecretName: string;
  /**
   * Fallback when SecretStorage is missing or rejects the id (common on mobile).
   * Stored in this plugin’s data.json on the device; clear when Keychain works.
   */
  esvApiKeyLocal: string;
  /** Vault folder for one-page PDFs (no leading/trailing slash). */
  pdfFolder: string;
  /**
   * Root for Disciple’s Journal–style chapter Markdown:
   * `{folder}/{Book}/{Book} {chapter}.md` (default `Bibles/ESV`).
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
  esvSecretName: DEFAULT_SECRET_ID,
  esvApiKeyLocal: "",
  pdfFolder: "Attachments/VerseSlides",
  verseNotesFolder: "Bibles/ESV",
  writeVerseNotes: true,
  fetchFullChapter: true,
  openPdfAfterWrite: true,
  memoryCacheSize: 24,
};

/** Crossway free-API local-store caps. */
export const ESV_CACHE_MAX_VERSES = 500;
