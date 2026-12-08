import { App, Modal, Setting } from "obsidian";

/** Short confirm for destructive-ish actions (e.g. regenerating a FineNotes PDF). */
export class ConfirmModal extends Modal {
  private decided = false;

  constructor(
    app: App,
    private readonly title: string,
    private readonly message: string,
    private readonly onConfirm: () => void,
    private readonly confirmLabel = "Regenerate",
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("bnsi-confirm-modal");
    contentEl.createEl("h2", { text: this.title });
    contentEl.createEl("p", { cls: "bnsi-hint", text: this.message });

    new Setting(contentEl)
      .addButton((btn) =>
        btn.setButtonText("Cancel").onClick(() => this.close()),
      )
      .addButton((btn) =>
        btn
          .setButtonText(this.confirmLabel)
          .setWarning()
          .onClick(() => {
            if (this.decided) return;
            this.decided = true;
            this.close();
            this.onConfirm();
          }),
      );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
