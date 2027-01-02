import { MarkdownView, Notice, Plugin, TFile } from "obsidian";
import { PassageMemoryCache } from "./cache/memory";
import { insertScriptureBatch } from "./insert";
import type { SlideStyle } from "./pdf/style";
import {
  DEFAULT_SECRET_ID,
  normalizeSettings,
  recordRecentReference,
  type ScriptureInsertSettings,
} from "./settings";
import { isValidSecretId, toSecretId } from "./secrets";
import {
  prefillReferenceFromSelection,
  type BatchSlideMode,
} from "./util/multi-ref";
import { ReferenceModal } from "./ui/reference-modal";
import { ScriptureInsertSettingTab } from "./ui/settings-tab";

export default class ObsidianVersesPlugin extends Plugin {
  settings!: ScriptureInsertSettings;
  memoryCache!: PassageMemoryCache;
  private lastPdfPath: string | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.memoryCache = new PassageMemoryCache(this.settings.memoryCacheSize);

    this.addRibbonIcon("book-open", "Verse Slides: insert passage", () => {
      this.promptAndInsert();
    });

    this.addCommand({
      id: "insert-scripture-passage",
      name: "Insert scripture",
      hotkeys: [{ modifiers: ["Mod", "Shift"], key: "V" }],
      callback: () => this.promptAndInsert(),
    });

    this.addCommand({
      id: "clear-scripture-memory-cache",
      name: "Clear memory cache",
      callback: () => {
        this.memoryCache.clear();
        new Notice("Verse Slides memory cache cleared.");
      },
    });

    this.addCommand({
      id: "copy-last-verse-pdf-path",
      name: "Copy last PDF path",
      callback: async () => {
        const path = this.lastPdfPath;
        if (!path) {
          new Notice("No verse PDF yet this session. Insert a passage first.");
          return;
        }
        await navigator.clipboard.writeText(path);
        new Notice(`Copied: ${path} — FineNotes: Insert PDF → From vault.`);
      },
    });

    this.addCommand({
      id: "reveal-last-verse-pdf",
      name: "Reveal last PDF in file explorer",
      callback: async () => {
        const path = this.lastPdfPath;
        if (!path) {
          new Notice("No verse PDF yet this session. Insert a passage first.");
          return;
        }
        const file = this.app.vault.getAbstractFileByPath(path);
        if (!(file instanceof TFile)) {
          new Notice(`PDF missing: ${path}`);
          return;
        }
        const leaf = this.app.workspace.getLeaf(false);
        await leaf.openFile(file);
        // Reveal in file explorer when the API exists (desktop + many mobile builds).
        const explorer = (
          this.app as unknown as {
            showInFolder?: (path: string) => void;
          }
        ).showInFolder;
        if (typeof explorer === "function") explorer.call(this.app, path);
        else {
          new Notice(`Opened ${path}. Drop onto FineNotes or Insert PDF → From vault.`);
        }
      },
    });

    this.addSettingTab(new ScriptureInsertSettingTab(this.app, this));
  }

  onunload(): void {
    this.memoryCache?.clear();
    this.lastPdfPath = null;
  }

  promptAndInsert(): void {
    const editor =
      this.app.workspace.activeEditor?.editor ??
      this.app.workspace.getActiveViewOfType(MarkdownView)?.editor;
    const initial = prefillReferenceFromSelection(editor?.getSelection());
    new ReferenceModal(
      this.app,
      (result) => {
        this.settings.lastReadingPlan = result.plan;
        if (result.plan !== "none" && result.plan !== "navigators") {
          this.settings.lastF260Week = result.f260Week;
          this.settings.lastF260Reading = result.f260Reading;
        }
        void this.saveSettings();
        void this.runInsert(result.reference, {
          regeneratePdf: result.mode === "regenerate",
          slideStyle: { columns: result.columns },
          mode: result.batchMode,
          day: result.day,
        });
      },
      initial,
      {
        columns: this.settings.slideStyle.columns,
        batchMode: this.settings.batchSlideMode,
        recentReferences: this.settings.recentReferences,
        lastReadingPlan: this.settings.lastReadingPlan,
        lastF260Week: this.settings.lastF260Week,
        lastF260Reading: this.settings.lastF260Reading,
      },
    ).open();
  }

  async runInsert(
    reference: string,
    options: {
      regeneratePdf?: boolean;
      slideStyle?: Partial<SlideStyle>;
      mode?: BatchSlideMode;
      day?: string | null;
    } = {},
  ): Promise<void> {
    try {
      const results = await insertScriptureBatch(
        this.app,
        this.settings,
        this.memoryCache,
        reference,
        options,
      );
      const last = results[results.length - 1];
      if (last?.pdfPath) this.lastPdfPath = last.pdfPath;
      this.settings.recentReferences = recordRecentReference(
        this.settings.recentReferences,
        reference,
      );
      await this.saveSettings();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      new Notice(msg);
      console.error("[obsidian-verses]", e);
    }
  }

  async loadSettings(): Promise<void> {
    this.settings = normalizeSettings(
      (await this.loadData()) as Partial<ScriptureInsertSettings>,
    );
    // Migrate older default chapter roots → Bibles/ESV.
    if (
      this.settings.verseNotesFolder === "Verses/ESV" ||
      this.settings.verseNotesFolder === "ESV"
    ) {
      this.settings.verseNotesFolder = "Bibles/ESV";
    }
    // SecretStorage rejects names with spaces/uppercase ("ESV API Key" → invalid).
    if (!isValidSecretId(this.settings.esvSecretName)) {
      this.settings.esvSecretName = toSecretId(
        this.settings.esvSecretName || DEFAULT_SECRET_ID,
      );
      await this.saveSettings();
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
