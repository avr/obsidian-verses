import { App, Modal, Setting } from "obsidian";
import { REFERENCE_INPUT_HELP } from "../util/reference";
import { ConfirmModal } from "./confirm-modal";

export type ReferenceSubmitMode = "insert" | "regenerate";

export class ReferenceModal extends Modal {
  private value = "";
  private submitted = false;
  private inputEl: HTMLInputElement | null = null;

  constructor(
    app: App,
    private readonly onSubmit: (
      reference: string,
      mode: ReferenceSubmitMode,
    ) => void,
    initial = "",
  ) {
    super(app);
    this.value = initial;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("bnsi-ref-modal");
    contentEl.createEl("h2", { text: "Verse Slides" });

    new Setting(contentEl)
      .setName("Reference")
      .setDesc("iPad tip: spaces work — romans 8 1 4 ≡ Romans 8:1-4")
      .addText((text) => {
        this.inputEl = text.inputEl;
        text
          .setPlaceholder("romans 8 1 4")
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

    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: REFERENCE_INPUT_HELP,
    });
    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: "Caches the chapter under Bibles/ESV/{Book}/… (ESV canonical names) and writes a citation PDF for FineNotes Insert PDF / drop.",
    });
    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: "Insert keeps an existing PDF (FineNotes markup safe). Regenerate replaces the original PDF — use after changing slide settings.",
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
    new ConfirmModal(
      this.app,
      "Regenerate original PDF?",
      "This replaces the existing Verse Slides PDF for this citation. FineNotes pencil markup on that file may be wiped when it re-renders.",
      () => this.submit("regenerate"),
      "Regenerate",
    ).open();
  }

  private addChip(parent: HTMLElement, insert: string, label: string): void {
    const btn = parent.createEl("button", {
      cls: "bnsi-ref-chip",
      text: label === "Space" ? "␣" : insert,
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
    this.onSubmit(ref, mode);
  }

  onClose(): void {
    this.contentEl.empty();
    this.inputEl = null;
  }
}
