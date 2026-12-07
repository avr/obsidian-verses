import { Notice, Plugin, TFile } from "obsidian";
import { PassageMemoryCache } from "./cache/memory";
import { getLastVersePdfPath, insertScripturePassage } from "./insert";
import {
  DEFAULT_SECRET_ID,
  DEFAULT_SETTINGS,
  type ScriptureInsertSettings,
} from "./settings";
import { isValidSecretId, toSecretId } from "./secrets";
import { ReferenceModal } from "./ui/reference-modal";
import { ScriptureInsertSettingTab } from "./ui/settings-tab";

export default class ObsidianVersesPlugin extends Plugin {
  settings!: ScriptureInsertSettings;
  memoryCache!: PassageMemoryCache;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.memoryCache = new PassageMemoryCache(this.settings.memoryCacheSize);

    this.addRibbonIcon("book-open", "Insert scripture passage", () => {
      this.promptAndInsert();
    });

    this.addCommand({
      id: "insert-scripture-passage",
      name: "Insert scripture passage",
      callback: () => this.promptAndInsert(),
    });

    this.addCommand({
      id: "clear-scripture-memory-cache",
      name: "Clear scripture memory cache",
      callback: () => {
        this.memoryCache.clear();
        new Notice("Scripture memory cache cleared.");
      },
    });

    this.addCommand({
      id: "copy-last-verse-pdf-path",
      name: "Copy last verse PDF path",
      callback: async () => {
        const path = getLastVersePdfPath();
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
      name: "Reveal last verse PDF in file explorer",
      callback: async () => {
        const path = getLastVersePdfPath();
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
  }

  promptAndInsert(): void {
    new ReferenceModal(this.app, (ref) => {
      void this.runInsert(ref);
    }).open();
  }

  async runInsert(reference: string): Promise<void> {
    try {
      await insertScripturePassage(
        this.app,
        this.settings,
        this.memoryCache,
        reference,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      new Notice(msg);
      console.error("[obsidian-verses]", e);
    }
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign(
      {},
      DEFAULT_SETTINGS,
      (await this.loadData()) as Partial<ScriptureInsertSettings>,
    );
    // Migrate older default chapter roots → Bibles/ESV.
    if (
      this.settings.verseNotesFolder === "Verses/ESV" ||
      this.settings.verseNotesFolder === "ESV"
    ) {
      this.settings.verseNotesFolder = "Bibles/ESV";
    }
    if (this.settings.fetchFullChapter === undefined) {
      this.settings.fetchFullChapter = true;
    }
    if (typeof this.settings.esvApiKeyLocal !== "string") {
      this.settings.esvApiKeyLocal = "";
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
