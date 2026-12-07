import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type ObsidianVersesPlugin from "../main";
import { DEFAULT_SECRET_ID } from "../settings";
import {
  deleteEsvApiKey,
  getKeyStatus,
  secretStorageWritable,
  setEsvApiKey,
  toSecretId,
} from "../secrets";
import { ApiKeyModal } from "./api-key-modal";

export class ScriptureInsertSettingTab extends PluginSettingTab {
  private keyStatusEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly plugin: ObsidianVersesPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    this.keyStatusEl = null;
    containerEl.createEl("h2", { text: "Obsidian Verses" });

    const keychainOk = secretStorageWritable(this.app);
    containerEl.createEl("p", {
      cls: "bnsi-settings-status",
      text: keychainOk
        ? "ESV key prefers Obsidian Keychain (SecretStorage). Ids must be lowercase letters, numbers, and dashes (e.g. esv-api-key)."
        : "This Obsidian build has no writable Keychain — the ESV key is stored in plugin settings on this device.",
    });

    new Setting(containerEl)
      .setName("Secret id")
      .setDesc(
        "Keychain id only (not the API token). Lowercase, numbers, dashes. Invalid names are normalized (e.g. “ESV API Key” → esv-api-key).",
      )
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SECRET_ID)
          .setValue(this.plugin.settings.esvSecretName)
          .onChange(async (v) => {
            this.plugin.settings.esvSecretName = toSecretId(v || DEFAULT_SECRET_ID);
            await this.plugin.saveSettings();
            void this.refreshKeyStatus();
          }),
      );

    const keyRow = new Setting(containerEl)
      .setName("ESV API key")
      .setDesc("Status: checking…");

    keyRow.addButton((btn) =>
      btn.setButtonText("Set / replace").onClick(() => {
        const id = toSecretId(
          this.plugin.settings.esvSecretName || DEFAULT_SECRET_ID,
        );
        new ApiKeyModal(this.app, id, async (key) => {
          try {
            const result = await setEsvApiKey(this.app, this.plugin.settings, key);
            await this.plugin.saveSettings();
            new Notice(
              result.mode === "secret-storage"
                ? `ESV API key saved in Keychain (“${result.secretId}”).`
                : "ESV API key saved in plugin settings on this device (Keychain unavailable or rejected the id).",
            );
            void this.refreshKeyStatus();
          } catch (e) {
            new Notice(e instanceof Error ? e.message : "Could not save key.");
          }
        }).open();
      }),
    );

    keyRow.addButton((btn) =>
      btn.setButtonText("Clear").setWarning().onClick(async () => {
        await deleteEsvApiKey(this.app, this.plugin.settings);
        await this.plugin.saveSettings();
        new Notice("ESV API key cleared on this device.");
        void this.refreshKeyStatus();
      }),
    );

    void this.refreshKeyStatus(keyRow);

    new Setting(containerEl)
      .setName("PDF folder")
      .setDesc(
        "Vault path for one-page citation PDFs (FineNotes Insert PDF / drop). Named by cited range, e.g. Romans-8-1-4.pdf.",
      )
      .addText((text) =>
        text
          .setPlaceholder("Attachments/VerseSlides")
          .setValue(this.plugin.settings.pdfFolder)
          .onChange(async (v) => {
            this.plugin.settings.pdfFolder = v.replace(/^\/+|\/+$/g, "");
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Write chapter Markdown")
      .setDesc(
        "Cache full chapters as Bibles/ESV/{Book}/{Book} {n}.md (canonical book names from ESV). Capped ≤500 verses / half a book.",
      )
      .addToggle((t) =>
        t.setValue(this.plugin.settings.writeVerseNotes).onChange(async (v) => {
          this.plugin.settings.writeVerseNotes = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Chapter notes root")
      .setDesc(
        "Root folder for chapter files (default Bibles/ESV → Bibles/ESV/Galatians/Galatians 2.md). Book folders always use ESV canonical names, not typed shorthand.",
      )
      .addText((text) =>
        text
          .setPlaceholder("Bibles/ESV")
          .setValue(this.plugin.settings.verseNotesFolder)
          .onChange(async (v) => {
            this.plugin.settings.verseNotesFolder = v.replace(/^\/+|\/+$/g, "");
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Fetch full chapter")
      .setDesc(
        "On by default: each request downloads the whole chapter into the Markdown cache. PDF slides still show only the verses you typed.",
      )
      .addToggle((t) =>
        t.setValue(this.plugin.settings.fetchFullChapter !== false).onChange(async (v) => {
          this.plugin.settings.fetchFullChapter = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Open PDF after write")
      .setDesc("Open the PDF tab so FineNotes Insert PDF / drop is one step away.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.openPdfAfterWrite).onChange(async (v) => {
          this.plugin.settings.openPdfAfterWrite = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Memory cache size")
      .setDesc("Recent chapters kept in RAM for rapid re-insert during a sermon.")
      .addText((text) =>
        text
          .setPlaceholder("24")
          .setValue(String(this.plugin.settings.memoryCacheSize))
          .onChange(async (v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= 1) {
              this.plugin.settings.memoryCacheSize = Math.floor(n);
              this.plugin.memoryCache.setMaxSize(this.plugin.settings.memoryCacheSize);
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(containerEl)
      .setName("Clear memory cache")
      .setDesc("Does not delete vault PDFs or chapter Markdown.")
      .addButton((btn) =>
        btn.setButtonText("Clear").onClick(() => {
          this.plugin.memoryCache.clear();
          new Notice("Memory cache cleared.");
        }),
      );

    containerEl.createEl("p", {
      cls: "bnsi-settings-status",
      text: "Attribution on every PDF and chapter note. Free ESV API: personal/non-commercial; local store ≤500 verses or ½ of any book — LRU eviction of chapter files.",
    });
  }

  private async refreshKeyStatus(setting?: Setting): Promise<void> {
    if (setting) this.keyStatusEl = setting.descEl;
    const desc = this.keyStatusEl;
    if (!desc) return;
    const status = await getKeyStatus(this.app, this.plugin.settings);
    desc.setText(status.label);
  }
}
