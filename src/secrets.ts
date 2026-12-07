import type { App } from "obsidian";

/**
 * Read the ESV API key from Obsidian SecretStorage by name.
 * Never persists the raw key in plugin data.json.
 */
export async function getEsvApiKey(app: App, secretName: string): Promise<string | null> {
  const name = secretName.trim();
  if (!name) return null;
  const storage = app.secretStorage;
  if (!storage?.getSecret) return null;
  try {
    const value = await Promise.resolve(storage.getSecret(name));
    if (typeof value === "string" && value.trim()) return value.trim();
    return null;
  } catch {
    return null;
  }
}

/** True when SecretStorage reports a non-empty value for the named secret. */
export async function hasEsvApiKey(app: App, secretName: string): Promise<boolean> {
  return (await getEsvApiKey(app, secretName)) !== null;
}

/**
 * Store or replace a secret by name. Prefer Settings → SecretComponent UX when
 * available; this helper supports the password modal fallback.
 */
export async function setEsvApiKey(
  app: App,
  secretName: string,
  apiKey: string,
): Promise<void> {
  const name = secretName.trim();
  if (!name) throw new Error("Secret name is empty.");
  const storage = app.secretStorage as {
    setSecret?: (n: string, v: string) => void | Promise<void>;
    getSecret?: (n: string) => string | null | Promise<string | null>;
  };
  if (!storage?.setSecret) {
    throw new Error(
      "This Obsidian build has no secretStorage.setSecret. Use Settings → Community plugins → Secret storage to create a secret named like your setting, then select it.",
    );
  }
  await Promise.resolve(storage.setSecret(name, apiKey.trim()));
}

export async function deleteEsvApiKey(app: App, secretName: string): Promise<void> {
  const storage = app.secretStorage as {
    deleteSecret?: (n: string) => void | Promise<void>;
    removeSecret?: (n: string) => void | Promise<void>;
  };
  const name = secretName.trim();
  if (!name) return;
  if (storage.deleteSecret) await Promise.resolve(storage.deleteSecret(name));
  else if (storage.removeSecret) await Promise.resolve(storage.removeSecret(name));
}
