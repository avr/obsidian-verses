import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type ObsidianVersesPlugin from "../main";
import { ApiKeyModal } from "./api-key-modal";
import { deleteEsvApiKey, hasEsvApiKey, setEsvApiKey } from "../secrets";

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

    new Setting(containerEl)
      .setName("Secret name")
      .setDesc(
        "Name of the SecretStorage entry for the ESV API key (not the key itself). Enter the key once per device.",
      )
      .addText((text) =>
        text
          .setPlaceholder("ESV API Key")
          .setValue(this.plugin.settings.esvSecretName)
          .onChange(async (v) => {
            this.plugin.settings.esvSecretName = v.trim() || "ESV API Key";
            await this.plugin.saveSettings();
            void this.refreshKeyStatus();
          }),
      );

    const keyRow = new Setting(containerEl)
      .setName("ESV API key")
      .setDesc("Status: checking…");

    keyRow.addButton((btn) =>
      btn.setButtonText("Set / replace").onClick(() => {
        new ApiKeyModal(this.app, this.plugin.settings.esvSecretName, async (key) => {
          try {
            await setEsvApiKey(this.app, this.plugin.settings.esvSecretName, key);
            new Notice("ESV API key saved on this device.");
            void this.refreshKeyStatus();
          } catch (e) {
            new Notice(e instanceof Error ? e.message : "Could not save key.");
          }
        }).open();
      }),
    );

    keyRow.addButton((btn) =>
      btn.setButtonText("Clear").setWarning().onClick(async () => {
        await deleteEsvApiKey(this.app, this.plugin.settings.esvSecretName);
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
        "Cache full chapters as ESV/{Book}/{Book} {n}.md (Disciple’s Journal style). Capped ≤500 verses / half a book.",
      )
      .addToggle((t) =>
        t.setValue(this.plugin.settings.writeVerseNotes).onChange(async (v) => {
          this.plugin.settings.writeVerseNotes = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Chapter notes root")
      .setDesc("Root folder for chapter files (default ESV → ESV/Genesis/Genesis 1.md).")
      .addText((text) =>
        text
          .setPlaceholder("ESV")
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
    const ok = await hasEsvApiKey(this.app, this.plugin.settings.esvSecretName);
    desc.setText(
      ok
        ? `Status: set on this device (secret “${this.plugin.settings.esvSecretName}”).`
        : `Status: not set. Paste your api.esv.org key (per device).`,
    );
  }
}
