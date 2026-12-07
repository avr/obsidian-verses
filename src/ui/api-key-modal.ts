import { App, Modal, Setting } from "obsidian";

/** Password-style modal to set/replace the ESV key in SecretStorage (never echoed later). */
export class ApiKeyModal extends Modal {
  private value = "";

  constructor(
    app: App,
    private readonly secretName: string,
    private readonly onSave: (apiKey: string) => void | Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "ESV API key" });
    contentEl.createEl("p", {
      text: `Stored in Obsidian SecretStorage as “${this.secretName}” on this device only. Get a free key at api.esv.org (personal / non-commercial).`,
    });

    new Setting(contentEl)
      .setName("API key")
      .addText((text) => {
        text.inputEl.type = "password";
        text.setPlaceholder("Paste key").onChange((v) => {
          this.value = v;
        });
        window.setTimeout(() => text.inputEl.focus(), 20);
      });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((btn) =>
        btn
          .setButtonText("Save")
          .setCta()
          .onClick(async () => {
            const key = this.value.trim();
            if (!key) return;
            await this.onSave(key);
            this.close();
          }),
      );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
