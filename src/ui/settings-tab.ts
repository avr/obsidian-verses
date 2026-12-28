import {
  App,
  ColorComponent,
  DropdownComponent,
  Notice,
  PluginSettingTab,
  Setting,
  TextComponent,
} from "obsidian";
import type ObsidianVersesPlugin from "../main";
import {
  matchColorPreset,
  SLIDE_COLOR_PRESETS,
} from "../pdf/style";
import { DEFAULT_SECRET_ID } from "../settings";
import {
  deleteEsvApiKey,
  getKeyStatus,
  secretStorageWritable,
  setEsvApiKey,
  toSecretId,
} from "../secrets";
import { REFERENCE_INPUT_HELP } from "../util/reference";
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
    new Setting(containerEl).setName("Verse Slides").setHeading();

    const keychainOk = secretStorageWritable(this.app);
    containerEl.createEl("p", {
      cls: "vs-settings-status",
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

    containerEl.createEl("p", {
      cls: "vs-settings-status",
      text: REFERENCE_INPUT_HELP,
    });

    containerEl.createEl("p", {
      cls: "vs-settings-status",
      text: "PDF path: citation files go in PDF folder. Fill Plan day in the Insert dialog to write {day}.pdf under Subfolder for plan days (e.g. …/bible reading/HEAR/002.pdf). Blank Plan day keeps citation naming and ignores the plan subfolder.",
    });

    new Setting(containerEl)
      .setName("PDF folder")
      .setDesc(
        "Root vault folder for citation PDFs (FineNotes Insert PDF / drop). Default name is the cited range, e.g. Romans-8-1-4.pdf; Insert adds -2, -3… when that file already exists.",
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
      .setName("Subfolder for plan days")
      .setDesc(
        "Used only when the Insert dialog’s Plan day is filled. Example: bible reading/HEAR + Plan day 002 → Attachments/VerseSlides/bible reading/HEAR/002.pdf. Blank Plan day → citation name in the PDF folder (this setting ignored).",
      )
      .addText((text) =>
        text
          .setPlaceholder("bible reading/HEAR")
          .setValue(this.plugin.settings.planDaySubfolder)
          .onChange(async (v) => {
            this.plugin.settings.planDaySubfolder = v.replace(/^\/+|\/+$/g, "");
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Multi-ref slides")
      .setDesc(
        "Default when the Insert dialog has a comma/semicolon list. Separate = one PDF per ref; All together = one combined PDF. Dialog can override.",
      )
      .addDropdown((d) =>
        d
          .addOption("separate", "Separate slides")
          .addOption("together", "All together")
          .setValue(this.plugin.settings.batchSlideMode)
          .onChange(async (v) => {
            this.plugin.settings.batchSlideMode =
              v === "together" ? "together" : "separate";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Write chapter Markdown")
      .setDesc(
        "Cache full chapters as Local Bible Ref Markdown under Bibles/ESV/{Book}/{Book} {n}.md (<sup>n</sup> marks). Re-insert rewrites the file. Capped ≤500 verses / half a book.",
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
      .setName("Poetry layout fidelity")
      .setDesc(
        "Off (default): approximate poetry from the ESV text API (leading spaces). On: parse ESV /v3/passage/html/ line and indent-line structure for chapter Markdown (2-space / NBSP indents, no blockquotes or code pads) and PDF poetry. Hanging verse gutters apply only on poetry books (Psalm, …). Uses an extra HTML request; re-insert a passage to refresh cached chapters.",
      )
      .addToggle((t) =>
        t.setValue(this.plugin.settings.poetryFidelity === true).onChange(async (v) => {
          this.plugin.settings.poetryFidelity = v;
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

    containerEl.createEl("p", {
      cls: "vs-settings-status",
      text: "Cache: re-insert uses memory → Bibles/ESV chapter Markdown first; ESV API only on a miss (when Write chapter Markdown is on). Re-insert rewrites chapter MD to Local Bible Ref format. Insert writes a new PDF version (-2, -3…) if one exists; Regenerate overwrites the original.",
    });

    new Setting(containerEl).setName("PDF slide style").setHeading();
    containerEl.createEl("p", {
      cls: "vs-settings-status",
      text: "Auto-fit starts at ~100 CPL, then grows short citations (e.g. Psalm 23:1-4) to fill the slide while CPL stays ≥80. Long chapters stay near CPL; multi-page OK. Title stays a fixed small size.",
    });

    new Setting(containerEl)
      .setName("Auto-fit (CPL + fill)")
      .setDesc("On by default. Comfortable line length, then expand short passages to fill vertical space.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.slideStyle.autoFit !== false).onChange(async (v) => {
          this.plugin.settings.slideStyle.autoFit = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Font")
      .setDesc("Body and title family for the PDF.")
      .addDropdown((d) =>
        d
          .addOption("serif", "Serif (Times)")
          .addOption("sans", "Sans (Helvetica)")
          .setValue(this.plugin.settings.slideStyle.fontFamily)
          .onChange(async (v) => {
            this.plugin.settings.slideStyle.fontFamily =
              v === "sans" ? "sans" : "serif";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Title all caps")
      .setDesc("LATB-like uppercase title (e.g. GALATIANS 2:20).")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.slideStyle.titleAllCaps !== false).onChange(async (v) => {
          this.plugin.settings.slideStyle.titleAllCaps = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Body layout")
      .setDesc(
        "Biblical: ESV paragraphs with modest poetry/quote indent (not one verse per line). Verse-per-line: each [n] on its own line. Paragraph: flowing prose.",
      )
      .addDropdown((d) =>
        d
          .addOption("biblical", "Biblical (paragraphs + poetry)")
          .addOption("verse-per-line", "Verse per line")
          .addOption("paragraph", "Paragraph")
          .setValue(this.plugin.settings.slideStyle.bodyLayout)
          .onChange(async (v) => {
            if (v === "verse-per-line" || v === "paragraph" || v === "biblical") {
              this.plugin.settings.slideStyle.bodyLayout = v;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(containerEl)
      .setName("Columns")
      .setDesc(
        "Bible-style columns on the citation PDF (default 1). Dialog can override per insert. Poetry indent still applies inside each column — 1 column is often nicer for heavy poetry.",
      )
      .addDropdown((d) =>
        d
          .addOption("1", "1 column")
          .addOption("2", "2 columns")
          .addOption("3", "3 columns")
          .setValue(String(this.plugin.settings.slideStyle.columns ?? 1))
          .onChange(async (v) => {
            const n = Number(v);
            if (n === 1 || n === 2 || n === 3) {
              this.plugin.settings.slideStyle.columns = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(containerEl)
      .setName("Page orientation")
      .setDesc("Landscape (default) or Portrait letter for FineNotes pages.")
      .addDropdown((d) =>
        d
          .addOption("landscape", "Landscape")
          .addOption("portrait", "Portrait")
          .setValue(this.plugin.settings.slideStyle.orientation ?? "landscape")
          .onChange(async (v) => {
            this.plugin.settings.slideStyle.orientation =
              v === "portrait" ? "portrait" : "landscape";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Note margin")
      .setDesc(
        "Reserve open right-hand space for FineNotes Apple Pencil notes, separated by a subtle guide rule.",
      )
      .addDropdown((d) =>
        d
          .addOption("standard", "Standard (full width)")
          .addOption("notes-right", "Wide right margin (35% notes)")
          .addOption("half-notes", "Half-page notes (50% notes)")
          .setValue(this.plugin.settings.slideStyle.marginPreset ?? "standard")
          .onChange(async (v) => {
            if (v === "notes-right" || v === "half-notes" || v === "standard") {
              this.plugin.settings.slideStyle.marginPreset = v;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(containerEl)
      .setName("Show ESV copyright on PDF")
      .setDesc(
        "On by default: Crossway attribution footer on citation PDFs. Off hides the footer and reclaims that space for verse text (Regenerate / new Insert). Chapter Markdown still includes attribution.",
      )
      .addToggle((t) =>
        t
          .setValue(this.plugin.settings.slideStyle.showCopyright !== false)
          .onChange(async (v) => {
            this.plugin.settings.slideStyle.showCopyright = v;
            await this.plugin.saveSettings();
          }),
      );

    let themeDropdown: DropdownComponent | null = null;
    let bgPicker: ColorComponent | null = null;
    let bgText: TextComponent | null = null;
    let fgPicker: ColorComponent | null = null;
    let fgText: TextComponent | null = null;

    const syncThemeDropdown = () => {
      if (!themeDropdown) return;
      themeDropdown.setValue(
        matchColorPreset(
          this.plugin.settings.slideStyle.backgroundColor,
          this.plugin.settings.slideStyle.textColor,
        ),
      );
    };

    new Setting(containerEl)
      .setName("Color theme")
      .setDesc(
        "Quick light and dark presets for the PDF page (divider rules and verse numbers adapt automatically).",
      )
      .addDropdown((d) => {
        themeDropdown = d;
        for (const preset of SLIDE_COLOR_PRESETS) {
          d.addOption(preset.id, preset.label);
        }
        d.addOption("custom", "Custom");
        syncThemeDropdown();
        d.onChange(async (v) => {
          const preset = SLIDE_COLOR_PRESETS.find((p) => p.id === v);
          if (!preset) return;
          this.plugin.settings.slideStyle.backgroundColor = preset.backgroundColor;
          this.plugin.settings.slideStyle.textColor = preset.textColor;
          bgPicker?.setValue(preset.backgroundColor);
          bgText?.setValue(preset.backgroundColor);
          fgPicker?.setValue(preset.textColor);
          fgText?.setValue(preset.textColor);
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Background color")
      .setDesc("Color for the PDF page (default warm paper #f7f4ef).")
      .addColorPicker((picker) => {
        bgPicker = picker;
        picker
          .setValue(this.plugin.settings.slideStyle.backgroundColor)
          .onChange(async (v) => {
            this.plugin.settings.slideStyle.backgroundColor = v;
            bgText?.setValue(v);
            syncThemeDropdown();
            await this.plugin.saveSettings();
          });
      })
      .addText((text) => {
        bgText = text;
        text
          .setPlaceholder("#f7f4ef")
          .setValue(this.plugin.settings.slideStyle.backgroundColor)
          .onChange(async (v) => {
            const t = v.trim();
            if (/^#?[0-9a-fA-F]{6}$/.test(t)) {
              const hex = (t.startsWith("#") ? t : `#${t}`).toLowerCase();
              this.plugin.settings.slideStyle.backgroundColor = hex;
              bgPicker?.setValue(hex);
              syncThemeDropdown();
              await this.plugin.saveSettings();
            }
          });
      });

    new Setting(containerEl)
      .setName("Text color")
      .setDesc("Color for title and body (default #1a1a1a).")
      .addColorPicker((picker) => {
        fgPicker = picker;
        picker
          .setValue(this.plugin.settings.slideStyle.textColor)
          .onChange(async (v) => {
            this.plugin.settings.slideStyle.textColor = v;
            fgText?.setValue(v);
            syncThemeDropdown();
            await this.plugin.saveSettings();
          });
      })
      .addText((text) => {
        fgText = text;
        text
          .setPlaceholder("#1a1a1a")
          .setValue(this.plugin.settings.slideStyle.textColor)
          .onChange(async (v) => {
            const t = v.trim();
            if (/^#?[0-9a-fA-F]{6}$/.test(t)) {
              const hex = (t.startsWith("#") ? t : `#${t}`).toLowerCase();
              this.plugin.settings.slideStyle.textColor = hex;
              fgPicker?.setValue(hex);
              syncThemeDropdown();
              await this.plugin.saveSettings();
            }
          });
      });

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
      cls: "vs-settings-status",
      text: "Chapter Markdown always includes ESV attribution. PDF footer follows “Show ESV copyright on PDF”. Free ESV API: personal/non-commercial; local store ≤500 verses or ½ of any book — LRU eviction of chapter files. Default hotkey for Insert scripture: Mod+Shift+V (⌘⇧V / Ctrl+Shift+V).",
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
