import {
  DEFAULT_SLIDE_STYLE,
  normalizeSlideStyle,
  type SlideStyle,
} from "./pdf/style";
import {
  normalizeBatchSlideMode,
  type BatchSlideMode,
} from "./util/multi-ref";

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
  /** Vault folder for citation PDFs (no leading/trailing slash). */
  pdfFolder: string;
  /**
   * Optional subfolder under `pdfFolder` (location only — does not rename).
   * e.g. `Navigators` → `Attachments/VerseSlides/Navigators/`.
   * Empty = write in pdfFolder. Independent of prefix / Plan day.
   */
  pdfSubfolder: string;
  /**
   * Optional filename start when Plan day is blank (e.g. `Navigators` →
   * `Navigators_Romans-8-1-4.pdf`). Dialog Plan day uses
   * `{prefix or Navigators}_Day-N_…`. Empty = citation slug only.
   */
  pdfNamePrefix: string;
  /**
   * Default multi-ref Insert mode: one PDF per ref, or one combined PDF.
   * Dialog can override per insert.
   */
  batchSlideMode: BatchSlideMode;
  /**
   * Root for Local Bible Ref chapter Markdown:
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
  /**
   * Off (default): poetry from text-endpoint leading spaces.
   * On: parse ESV HTML `line` / `indent line` for chapter MD + PDF.
   */
  poetryFidelity: boolean;
  /** LATB PDF appearance. */
  slideStyle: SlideStyle;
}

export const DEFAULT_SETTINGS: ScriptureInsertSettings = {
  esvSecretName: DEFAULT_SECRET_ID,
  esvApiKeyLocal: "",
  pdfFolder: "Attachments/VerseSlides",
  pdfSubfolder: "",
  pdfNamePrefix: "",
  batchSlideMode: "separate",
  verseNotesFolder: "Bibles/ESV",
  writeVerseNotes: true,
  fetchFullChapter: true,
  openPdfAfterWrite: true,
  memoryCacheSize: 24,
  poetryFidelity: false,
  slideStyle: { ...DEFAULT_SLIDE_STYLE },
};

export function normalizeSettings(
  partial: Partial<ScriptureInsertSettings> | null | undefined,
): ScriptureInsertSettings {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(partial ?? {}),
  };
  if (typeof merged.poetryFidelity !== "boolean") {
    merged.poetryFidelity = false;
  }
  if (typeof merged.pdfSubfolder !== "string") {
    merged.pdfSubfolder = "";
  } else {
    merged.pdfSubfolder = merged.pdfSubfolder.replace(/^\/+|\/+$/g, "");
  }
  if (typeof merged.pdfNamePrefix !== "string") {
    merged.pdfNamePrefix = "";
  } else {
    merged.pdfNamePrefix = merged.pdfNamePrefix.trim();
  }
  merged.batchSlideMode = normalizeBatchSlideMode(merged.batchSlideMode);
  merged.slideStyle = normalizeSlideStyle(
    (partial?.slideStyle ?? DEFAULT_SLIDE_STYLE) as Partial<SlideStyle>,
  );
  return merged;
}

/** Crossway free-API local-store caps. */
export const ESV_CACHE_MAX_VERSES = 500;

export type { SlideStyle };
