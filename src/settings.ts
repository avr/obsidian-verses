import {
  DEFAULT_SLIDE_STYLE,
  normalizeSlideStyle,
  type SlideStyle,
} from "./pdf/style";
import {
  normalizeBatchSlideMode,
  type BatchSlideMode,
} from "./util/multi-ref";
import {
  clampF260Reading,
  clampF260Week,
  normalizeReadingPlanId,
  type ReadingPlanId,
} from "./plans";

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
   * Optional subfolder used only when the Insert dialog’s Plan day is filled.
   * e.g. `bible reading/HEAR` + day `002` → `{pdfFolder}/bible reading/HEAR/002.pdf`.
   * Ignored when Plan day is blank. Empty + day set → `{pdfFolder}/{day}.pdf`.
   */
  planDaySubfolder: string;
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
  /** Most recently inserted references (newest first, shown as quick chips). */
  recentReferences: string[];
  /** Last Insert-dialog plan. Remembered, but refs fill only after a day is picked. */
  lastReadingPlan: ReadingPlanId;
  /** Last F260 week the user picked (1–52). Not used to guess today. */
  lastF260Week: number;
  /** Last F260 reading the user picked (1–5). */
  lastF260Reading: number;
}

export const MAX_RECENT_REFERENCES = 8;

export const DEFAULT_SETTINGS: ScriptureInsertSettings = {
  esvSecretName: DEFAULT_SECRET_ID,
  esvApiKeyLocal: "",
  pdfFolder: "Attachments/VerseSlides",
  planDaySubfolder: "",
  batchSlideMode: "separate",
  verseNotesFolder: "Bibles/ESV",
  writeVerseNotes: true,
  fetchFullChapter: true,
  openPdfAfterWrite: true,
  memoryCacheSize: 24,
  poetryFidelity: false,
  slideStyle: { ...DEFAULT_SLIDE_STYLE },
  recentReferences: [],
  lastReadingPlan: "none",
  lastF260Week: 1,
  lastF260Reading: 1,
};

/** Add a reference to the front of recent history (case-insensitive dedup). */
export function recordRecentReference(
  current: readonly string[],
  reference: string,
  limit = MAX_RECENT_REFERENCES,
): string[] {
  const trimmed = reference.trim().replace(/\s+/g, " ");
  if (!trimmed) return current.slice(0, limit);
  const key = trimmed.toLowerCase();
  const rest = current.filter((item) => item.trim().toLowerCase() !== key);
  return [trimmed, ...rest].slice(0, Math.max(1, limit));
}

type LegacyPartial = Partial<ScriptureInsertSettings> & {
  /** Removed in 0.3.18 — migrated into planDaySubfolder when present. */
  pdfSubfolder?: string;
  /** Removed in 0.3.18 — ignored. */
  pdfNamePrefix?: string;
};

export function normalizeSettings(
  partial: LegacyPartial | null | undefined,
): ScriptureInsertSettings {
  const raw = partial ?? {};
  const merged = {
    ...DEFAULT_SETTINGS,
    ...raw,
  };
  if (typeof merged.poetryFidelity !== "boolean") {
    merged.poetryFidelity = false;
  }

  let planDaySubfolder = "";
  if (typeof raw.planDaySubfolder === "string") {
    planDaySubfolder = raw.planDaySubfolder;
  } else if (typeof raw.pdfSubfolder === "string") {
    planDaySubfolder = raw.pdfSubfolder;
  }
  merged.planDaySubfolder = planDaySubfolder.replace(/^\/+|\/+$/g, "");

  merged.batchSlideMode = normalizeBatchSlideMode(merged.batchSlideMode);
  merged.slideStyle = normalizeSlideStyle(
    (raw.slideStyle ?? DEFAULT_SLIDE_STYLE) as Partial<SlideStyle>,
  );
  const recentReferences = Array.isArray(raw.recentReferences)
    ? raw.recentReferences
        .filter((r): r is string => typeof r === "string" && r.trim().length > 0)
        .map((r) => r.trim().replace(/\s+/g, " "))
        .slice(0, MAX_RECENT_REFERENCES)
    : [];

  const cleaned: ScriptureInsertSettings = {
    esvSecretName: merged.esvSecretName,
    esvApiKeyLocal: merged.esvApiKeyLocal,
    pdfFolder: merged.pdfFolder,
    planDaySubfolder: merged.planDaySubfolder,
    batchSlideMode: merged.batchSlideMode,
    verseNotesFolder: merged.verseNotesFolder,
    writeVerseNotes: merged.writeVerseNotes,
    fetchFullChapter: merged.fetchFullChapter,
    openPdfAfterWrite: merged.openPdfAfterWrite,
    memoryCacheSize: merged.memoryCacheSize,
    poetryFidelity: merged.poetryFidelity,
    slideStyle: merged.slideStyle,
    recentReferences,
    lastReadingPlan: normalizeReadingPlanId(raw.lastReadingPlan),
    lastF260Week: clampF260Week(raw.lastF260Week ?? 1),
    lastF260Reading: clampF260Reading(raw.lastF260Reading ?? 1),
  };
  return cleaned;
}

/** Crossway free-API local-store caps. */
export const ESV_CACHE_MAX_VERSES = 500;

export type { SlideStyle };
