import { App, Modal, Setting } from "obsidian";
import {
  normalizeColumns,
  type SlideColumns,
} from "../pdf/style";
import {
  isF260Plan,
  lookupPlanDay,
  NAVIGATORS_MONTHS,
  navigatorsDefaultForDate,
  normalizeReadingPlanId,
  PLAN_ATTRIBUTIONS,
  READING_PLAN_OPTIONS,
  type ReadingPlanId,
} from "../plans";
import {
  normalizeBatchSlideMode,
  normalizePlanDay,
  type BatchSlideMode,
} from "../util/multi-ref";
import { ConfirmModal } from "./confirm-modal";

export type ReferenceSubmitMode = "insert" | "regenerate";

export interface ReferenceModalResult {
  reference: string;
  mode: ReferenceSubmitMode;
  columns: SlideColumns;
  /** separate = one PDF per ref; together = one combined PDF. */
  batchMode: BatchSlideMode;
  /**
   * Freeform plan day (`002`, `01-01`, …). When set, file is
   * `{pdfFolder}/{planDaySubfolder}/{day}.pdf`. Null = citation naming.
   */
  day: string | null;
  plan: ReadingPlanId;
  f260Week: number;
  f260Reading: number;
}

export interface ReferenceModalDefaults {
  columns: SlideColumns;
  batchMode: BatchSlideMode;
  recentReferences?: string[];
  lastReadingPlan?: ReadingPlanId;
  lastF260Week?: number;
  lastF260Reading?: number;
  now?: Date;
}

export class ReferenceModal extends Modal {
  private value = "";
  private submitted = false;
  private inputEl: HTMLInputElement | null = null;
  private dayInputEl: HTMLInputElement | null = null;
  private columns: SlideColumns;
  private batchMode: BatchSlideMode;
  private dayText = "";
  private readonly recentReferences: string[];
  private plan: ReadingPlanId;
  private navMonth: string;
  private navReading = "";
  private f260Week = "";
  private f260Reading = "";
  private lastF260Week: number;
  private lastF260Reading: number;
  private readonly now: Date;
  private planHintEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly onSubmit: (result: ReferenceModalResult) => void,
    initial = "",
    defaults: ReferenceModalDefaults = {
      columns: 1,
      batchMode: "separate",
      recentReferences: [],
    },
  ) {
    super(app);
    this.value = initial;
    this.columns = normalizeColumns(defaults.columns);
    this.batchMode = normalizeBatchSlideMode(defaults.batchMode);
    this.recentReferences = defaults.recentReferences ?? [];
    this.plan = normalizeReadingPlanId(defaults.lastReadingPlan);
    this.lastF260Week = defaults.lastF260Week ?? 1;
    this.lastF260Reading = defaults.lastF260Reading ?? 1;
    this.now = defaults.now ?? new Date();
    const navDefault = navigatorsDefaultForDate(this.now);
    this.navMonth = navDefault.month;
    // Show today's reading as the default choice, but do not fill refs until picked.
    this.navReading = "";
    this.f260Week = "";
    this.f260Reading = "";
  }

  onOpen(): void {
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("vs-ref-modal");
    contentEl.createEl("h2", { text: "Verse Slides" });

    new Setting(contentEl)
      .setName("Plan")
      .setDesc(
        "None keeps the reference blank for paste or sermon refs. Pick a day after choosing a plan.",
      )
      .addDropdown((d) => {
        for (const opt of READING_PLAN_OPTIONS) {
          d.addOption(opt.id, opt.label);
        }
        d.setValue(this.plan).onChange((v) => {
          this.plan = normalizeReadingPlanId(v);
          this.render();
        });
      });

    if (this.plan === "navigators") {
      this.renderNavigatorsDay(contentEl);
    } else if (isF260Plan(this.plan)) {
      this.renderF260Day(contentEl);
    }

    this.planHintEl = contentEl.createEl("p", {
      cls: "vs-hint vs-plan-hint",
      text: this.planHint(),
    });

    new Setting(contentEl)
      .setName("Reference")
      .setDesc(
        "One ref, or a list: Nahum 1-3, Psalm 1, Matthew 1:1-17. Chapter ranges (1-3) are one continuous PDF. Spaces OK — romans 8 1 4.",
      )
      .addText((text) => {
        this.inputEl = text.inputEl;
        text
          .setPlaceholder("Nahum 1-3, Psalm 1, Matthew 1:1-17")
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
        window.setTimeout(() => {
          text.inputEl.focus();
          if (this.value) text.inputEl.select();
        }, 20);
      });

    const chips = contentEl.createDiv({ cls: "vs-ref-chips" });
    chips.createEl("span", {
      cls: "vs-ref-chips-label",
      text: "Insert:",
    });
    this.addChip(chips, ":", "Colon");
    this.addChip(chips, "-", "Dash");
    this.addChip(chips, " ", "Space");
    this.addChip(chips, "; ", "Semicolon");
    this.addChip(chips, ", ", "Comma");

    if (this.recentReferences.length > 0) {
      const recents = contentEl.createDiv({ cls: "vs-recent-chips" });
      recents.createEl("span", {
        cls: "vs-ref-chips-label",
        text: "Recent:",
      });
      for (const ref of this.recentReferences) {
        const btn = recents.createEl("button", {
          cls: "vs-recent-chip",
          text: ref,
          attr: { type: "button", "aria-label": `Use recent reference ${ref}` },
        });
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          this.value = ref;
          if (this.inputEl) {
            this.inputEl.value = ref;
            this.inputEl.focus();
            this.inputEl.setSelectionRange(ref.length, ref.length);
          }
        });
      }
    }

    new Setting(contentEl)
      .setName("Slides")
      .setDesc(
        "Separate: one PDF per citation (Nahum 1-3 stays one multi-page PDF). All together: one PDF with each citation’s pages appended.",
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
        "Freeform day label (002, 234, 01-01, 10-15). When filled, the PDF filename is that day under Settings “Subfolder for plan days” (e.g. …/HEAR/002.pdf). Blank = citation name in the PDF folder (plan subfolder ignored).",
      )
      .addText((text) => {
        this.dayInputEl = text.inputEl;
        text
          .setPlaceholder("e.g. 002 or 01-01")
          .setValue(this.dayText)
          .onChange((v) => {
            this.dayText = v;
          });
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
      cls: "vs-hint",
      text: "Insert creates a new version (-2, -3…) if the PDF exists; Regenerate overwrites the original.",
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

  private renderNavigatorsDay(contentEl: HTMLElement): void {
    const today = navigatorsDefaultForDate(this.now);
    new Setting(contentEl)
      .setName("Day")
      .setDesc(
        today.freeDay
          ? "Today is a free day (26–31). Pick a missed reading to catch up."
          : `Today is ${today.month} reading ${today.reading}. Pick a day to fill the reference.`,
      )
      .addDropdown((d) => {
        for (const month of NAVIGATORS_MONTHS) d.addOption(month, month);
        d.setValue(this.navMonth).onChange((v) => {
          this.navMonth = v;
          this.applyPickedDay();
        });
      })
      .addDropdown((d) => {
        d.addOption("", "Pick a reading");
        for (let n = 1; n <= 25; n++) {
          const label =
            !today.freeDay &&
            this.navMonth === today.month &&
            n === today.reading
              ? `${n} (today)`
              : String(n);
          d.addOption(String(n), label);
        }
        d.setValue(this.navReading).onChange((v) => {
          this.navReading = v;
          this.applyPickedDay();
        });
      });
  }

  private renderF260Day(contentEl: HTMLElement): void {
    new Setting(contentEl)
      .setName("Day")
      .setDesc(
        `Week and reading. Last picked: ${this.lastF260Week}-${this.lastF260Reading}. F260 sheets are not dated, so today is not guessed.`,
      )
      .addDropdown((d) => {
        d.addOption("", "Pick a week");
        for (let w = 1; w <= 52; w++) d.addOption(String(w), `Week ${w}`);
        d.setValue(this.f260Week).onChange((v) => {
          this.f260Week = v;
          this.applyPickedDay();
        });
      })
      .addDropdown((d) => {
        d.addOption("", "Pick a reading");
        for (let n = 1; n <= 5; n++) d.addOption(String(n), `Reading ${n}`);
        d.setValue(this.f260Reading).onChange((v) => {
          this.f260Reading = v;
          this.applyPickedDay();
        });
      });
  }

  private planHint(): string {
    if (this.plan === "none") {
      return "Paste a reference, or choose a plan and pick a day.";
    }
    const attr = PLAN_ATTRIBUTIONS[this.plan];
    return `${attr} Weekly memory verses are not added to the day.`;
  }

  private applyPickedDay(): void {
    const resolved =
      this.plan === "navigators"
        ? lookupPlanDay(this.plan, {
            month: this.navMonth,
            reading: this.navReading ? Number(this.navReading) : undefined,
          })
        : lookupPlanDay(this.plan, {
            week: this.f260Week ? Number(this.f260Week) : undefined,
            reading: this.f260Reading ? Number(this.f260Reading) : undefined,
          });
    if (!resolved) return;
    this.value = resolved.reference;
    this.dayText = resolved.dayId;
    if (this.inputEl) this.inputEl.value = this.value;
    if (this.dayInputEl) this.dayInputEl.value = this.dayText;
    if (this.planHintEl) {
      this.planHintEl.setText(
        `${resolved.reference}  ·  Plan day ${resolved.dayId}`,
      );
    }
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
      cls: "vs-ref-chip",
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
      day: normalizePlanDay(this.dayText),
      plan: this.plan,
      f260Week: this.f260Week ? Number(this.f260Week) : this.lastF260Week,
      f260Reading: this.f260Reading
        ? Number(this.f260Reading)
        : this.lastF260Reading,
    });
  }

  onClose(): void {
    this.contentEl.empty();
    this.inputEl = null;
    this.dayInputEl = null;
    this.planHintEl = null;
  }
}
