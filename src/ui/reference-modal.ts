import { App, Modal, Setting } from "obsidian";

export class ReferenceModal extends Modal {
  private value = "";
  private submitted = false;

  constructor(
    app: App,
    private readonly onSubmit: (reference: string) => void,
    initial = "",
  ) {
    super(app);
    this.value = initial;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("bnsi-ref-modal");
    contentEl.createEl("h2", { text: "Insert scripture passage" });

    const input = new Setting(contentEl)
      .setName("Reference")
      .setDesc("Example: John 3:16 or Romans 8:1-4")
      .addText((text) => {
        text
          .setPlaceholder("Romans 8:1-4")
          .setValue(this.value)
          .onChange((v) => {
            this.value = v;
          });
        text.inputEl.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            this.submit();
          }
        });
        window.setTimeout(() => text.inputEl.focus(), 20);
      });

    void input;

    contentEl.createEl("p", {
      cls: "bnsi-hint",
      text: "Fetches the full chapter into Bibles/ESV/{Book}/… using ESV canonical book names (capped), and writes a one-page PDF of the verses you typed for FineNotes Insert PDF / drop.",
    });

    new Setting(contentEl)
      .addButton((btn) =>
        btn.setButtonText("Cancel").onClick(() => this.close()),
      )
      .addButton((btn) =>
        btn
          .setButtonText("Insert")
          .setCta()
          .onClick(() => this.submit()),
      );
  }

  private submit(): void {
    const ref = this.value.trim();
    if (!ref || this.submitted) return;
    this.submitted = true;
    this.close();
    this.onSubmit(ref);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
