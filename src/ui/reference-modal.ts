import { App, Modal, Setting } from "obsidian";
import {
  normalizeColumns,
  type SlideColumns,
} from "../pdf/style";
import {
  normalizeBatchSlideMode,
  type BatchSlideMode,
} from "../util/multi-ref";
import { REFERENCE_INPUT_HELP } from "../util/reference";
import { ConfirmModal } from "./confirm-modal";

export type ReferenceSubmitMode = "insert" | "regenerate";

export interface ReferenceModalResult {
  reference: string;
  mode: ReferenceSubmitMode;
  columns: SlideColumns;
  /** separate = one PDF per ref; together = one combined PDF. */
  batchMode: BatchSlideMode;
  /** Plan day (≥1) → {prefix or Navigators}_Day-N_… filename; null = normal slug. */
  day: number | null;
}

export interface ReferenceModalDefaults {
  columns: SlideColumns;
  batchMode: BatchSlideMode;
}

export class ReferenceModal extends Modal {
  private value = "";
  private submitted = false;
  private inputEl: HTMLInputElement | null = null;
  private columns: SlideColumns;
  private batchMode: BatchSlideMode;
  private dayText = "";

  constructor(
    app: App,
    private readonly onSubmit: (result: ReferenceModalResult) => void,
    initial = "",
    defaults: ReferenceModalDefaults = {
      columns: 1,
      batchMode: "separate",
    },
  ) {
    super(app);
    this.value = initial;
    this.columns = normalizeColumns(defaults.columns);
    this.batchMode = normalizeBatchSlideMode(defaults.batchMode);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("bnsi-ref-modal");
    contentEl.createEl("h2", { text: "Verse Slides" });

    new Setting(contentEl)
      .setName("Reference")
      .setDesc(
        "One ref, or a list: Genesis 1-2, Psalm 1, Matthew 1:1-17. Chapter ranges (1-2) expand per chapter. Spaces OK — romans 8 1 4.",
      )
      .addText((text) => {
        this.inputEl = text.inputEl;
        text
          .setPlaceholder("Genesis 1-2, Psalm 1, Matthew 1:1-17")
          .setValue(this.value)
          .onChange((v) => {
            this.value = v;
          });
        text.inputEl.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            this.submit("insert");
          }
        });
        window.setTimeout(() => text.inputEl.focus(), 20);
      });

    const chips = contentEl.createDiv({ cls: "bnsi-ref-chips" });
    chips.createEl("span", {
      cls: "bnsi-ref-chips-label",
      text: "Insert:",
    });
    this.addChip(chips, ":", "Colon");
    this.addChip(chips, "-", "Dash");
    this.addChip(chips, " ", "Space");
    this.addChip(chips, "; ", "Semicolon");
    this.addChip(chips, ", ", "Comma");

    new Setting(contentEl)
      .setName("Slides")
      .setDesc(
        "Separate: one PDF per reference (long OT ranges may still multi-page). All together: one PDF with each ref’s pages appended.",
      )
      .addDropdown((d) =>
        d
          .addOption("separate", "Separate slides")
          .addOption("together", "All together")
          .setValue(this.batchMode)
          .onChange((v) => {
            this.batchMode = normalizeBatchSlideMode(v);
          }),
      );

    new Setting(contentEl)
      .setName("Plan day (optional)")
      .setDesc(
        "Renames the file only — not a folder. Day 5 → Navigators_Day-5_Romans-8-1-4.pdf (or your Settings prefix_Day-5_…). Blank = normal citation name (+ Settings prefix if set). Subfolder still comes from Settings.",
      )
      .addText((text) => {
        text
          .setPlaceholder("e.g. 5")
          .setValue(this.dayText)
          .onChange((v) => {
            this.dayText = v;
          });
        text.inputEl.inputMode = "numeric";
      });

    new Setting(contentEl)
      .setName("Columns")
      .setDesc(
        "PDF body columns for this insert (settings default below). Poetry indent stays within each column.",
      )
      .addDropdown((d) =>
        d
          .addOption("1", "1 column")
          .addOption("2", "2 columns")
          .addOption("3", "3 columns")
          .setValue(String(this.columns))
          .onChange((v) => {
            this.columns = normalizeColumns(Number(v));
          }),
      );

    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: REFERENCE_INPUT_HELP,
    });
    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: "Multi-ref: comma or semicolon between citations. Where vs name: Settings subfolder = folder only; Settings prefix + Plan day = file name only.",
    });
    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: "Insert writes a new PDF if one already exists (−2, −3, …; prior markup safe). Regenerate replaces the original PDF — use after changing slide settings.",
    });

    new Setting(contentEl)
      .addButton((btn) =>
        btn.setButtonText("Cancel").onClick(() => this.close()),
      )
      .addButton((btn) =>
        btn.setButtonText("Regenerate").onClick(() => this.confirmRegenerate()),
      )
      .addButton((btn) =>
        btn
          .setButtonText("Insert")
          .setCta()
          .onClick(() => this.submit("insert")),
      );
  }

  private confirmRegenerate(): void {
    const ref = this.value.trim();
    if (!ref || this.submitted) return;
    const multi = /[,;]/.test(ref);
    new ConfirmModal(
      this.app,
      "Regenerate original PDF?",
      multi
        ? "This replaces the original Verse Slides PDF(s) for this list. FineNotes pencil markup on those files may be wiped when they re-render."
        : "This replaces the existing Verse Slides PDF for this citation. FineNotes pencil markup on that file may be wiped when it re-renders.",
      () => this.submit("regenerate"),
      "Regenerate",
    ).open();
  }

  private addChip(parent: HTMLElement, insert: string, label: string): void {
    const btn = parent.createEl("button", {
      cls: "bnsi-ref-chip",
      text: label === "Space" ? "␣" : label === "Semicolon" ? ";" : label === "Comma" ? "," : insert,
      attr: { type: "button", "aria-label": `Insert ${label}` },
    });
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      this.insertAtCursor(insert);
    });
  }

  private insertAtCursor(chunk: string): void {
    const el = this.inputEl;
    if (!el) {
      this.value += chunk;
      return;
    }
    const start = el.selectionStart ?? this.value.length;
    const end = el.selectionEnd ?? this.value.length;
    this.value = this.value.slice(0, start) + chunk + this.value.slice(end);
    el.value = this.value;
    const pos = start + chunk.length;
    el.setSelectionRange(pos, pos);
    el.focus();
  }

  private parseDay(): number | null {
    const t = this.dayText.trim();
    if (!t) return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 1) return null;
    return Math.floor(n);
  }

  private submit(mode: ReferenceSubmitMode): void {
    const ref = this.value.trim();
    if (!ref || this.submitted) return;
    this.submitted = true;
    this.close();
    this.onSubmit({
      reference: ref,
      mode,
      columns: this.columns,
      batchMode: this.batchMode,
      day: this.parseDay(),
    });
  }

  onClose(): void {
    this.contentEl.empty();
    this.inputEl = null;
  }
}
