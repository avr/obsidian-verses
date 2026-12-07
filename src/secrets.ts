import type { App } from "obsidian";
import type { ScriptureInsertSettings } from "./settings";
import { DEFAULT_SECRET_ID } from "./settings";

/** Obsidian SecretStorage IDs: lowercase letters, digits, dashes; ≤64 chars. */
const SECRET_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSecretId(id: string): boolean {
  const t = id.trim();
  return t.length > 0 && t.length <= 64 && SECRET_ID_RE.test(t);
}

/**
 * Map a display/legacy name to a legal SecretStorage id.
 * "ESV API Key" → "esv-api-key".
 */
export function toSecretId(raw: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  return isValidSecretId(slug) ? slug : DEFAULT_SECRET_ID;
}

export type KeyStorageMode = "secret-storage" | "plugin-settings" | "none";

export type KeyStatus = {
  mode: KeyStorageMode;
  secretId: string;
  /** Human-readable status for settings UI. */
  label: string;
};

function secretStorage(app: App): {
  getSecret?: (id: string) => string | null | Promise<string | null>;
  setSecret?: (id: string, value: string) => void | Promise<void>;
  deleteSecret?: (id: string) => void | Promise<void>;
  removeSecret?: (id: string) => void | Promise<void>;
  listSecrets?: () => string[];
} | null {
  return (app as App & { secretStorage?: typeof app.secretStorage }).secretStorage ?? null;
}

async function readSecret(app: App, id: string): Promise<string | null> {
  if (!isValidSecretId(id)) return null;
  const storage = secretStorage(app);
  if (!storage?.getSecret) return null;
  try {
    const value = await Promise.resolve(storage.getSecret(id));
    if (typeof value === "string" && value.trim()) return value.trim();
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolve the ESV API key: SecretStorage first (valid id), then plugin-settings fallback.
 */
export async function getEsvApiKey(
  app: App,
  settings: Pick<ScriptureInsertSettings, "esvSecretName" | "esvApiKeyLocal">,
): Promise<string | null> {
  const id = toSecretId(settings.esvSecretName || DEFAULT_SECRET_ID);
  const fromStore = await readSecret(app, id);
  if (fromStore) return fromStore;

  // Also try the configured name if it was already a valid id different after normalize
  // (covered by toSecretId). Try legacy invalid name only via local fallback below.

  const local = settings.esvApiKeyLocal?.trim();
  if (local) return local;
  return null;
}

export async function getKeyStatus(
  app: App,
  settings: Pick<ScriptureInsertSettings, "esvSecretName" | "esvApiKeyLocal">,
): Promise<KeyStatus> {
  const secretId = toSecretId(settings.esvSecretName || DEFAULT_SECRET_ID);
  const fromStore = await readSecret(app, secretId);
  if (fromStore) {
    return {
      mode: "secret-storage",
      secretId,
      label: `Status: set in Obsidian Keychain (“${secretId}”).`,
    };
  }
  if (settings.esvApiKeyLocal?.trim()) {
    return {
      mode: "plugin-settings",
      secretId,
      label:
        "Status: set in plugin settings on this device (Keychain unavailable or id rejected). Sync may copy this vault’s data.json — prefer Keychain when offered.",
    };
  }
  return {
    mode: "none",
    secretId,
    label: `Status: not set. Paste your api.esv.org key (per device). Secret id “${secretId}”.`,
  };
}

export async function hasEsvApiKey(
  app: App,
  settings: Pick<ScriptureInsertSettings, "esvSecretName" | "esvApiKeyLocal">,
): Promise<boolean> {
  return (await getEsvApiKey(app, settings)) !== null;
}

export type SetKeyResult = {
  mode: "secret-storage" | "plugin-settings";
  secretId: string;
};

/**
 * Store the key. Prefer SecretStorage with a legal id; on mobile / missing API /
 * invalid-id throw, fall back to plugin settings (`esvApiKeyLocal`).
 * Mutates `settings` (caller must saveSettings).
 */
export async function setEsvApiKey(
  app: App,
  settings: ScriptureInsertSettings,
  apiKey: string,
): Promise<SetKeyResult> {
  const key = apiKey.trim();
  if (!key) throw new Error("API key is empty.");

  const secretId = toSecretId(settings.esvSecretName || DEFAULT_SECRET_ID);
  settings.esvSecretName = secretId;

  const storage = secretStorage(app);
  if (storage?.setSecret && isValidSecretId(secretId)) {
    try {
      await Promise.resolve(storage.setSecret(secretId, key));
      // Confirm round-trip when getSecret exists; some builds accept set but fail later.
      const readBack = await readSecret(app, secretId);
      if (readBack === key) {
        settings.esvApiKeyLocal = "";
        return { mode: "secret-storage", secretId };
      }
      // set appeared to succeed but get failed — keep local copy as safety net
      if (readBack) {
        settings.esvApiKeyLocal = "";
        return { mode: "secret-storage", secretId };
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Common: "Secret ID is invalid" / "secret key is invalid"
      console.warn("[obsidian-verses] SecretStorage.setSecret failed:", msg);
    }
  }

  settings.esvApiKeyLocal = key;
  return { mode: "plugin-settings", secretId };
}

export async function deleteEsvApiKey(
  app: App,
  settings: ScriptureInsertSettings,
): Promise<void> {
  const secretId = toSecretId(settings.esvSecretName || DEFAULT_SECRET_ID);
  settings.esvSecretName = secretId;
  settings.esvApiKeyLocal = "";

  const storage = secretStorage(app);
  if (!storage) return;
  try {
    if (storage.deleteSecret) await Promise.resolve(storage.deleteSecret(secretId));
    else if (storage.removeSecret) await Promise.resolve(storage.removeSecret(secretId));
  } catch (e) {
    console.warn("[obsidian-verses] SecretStorage delete failed:", e);
  }
}

/** True when this Obsidian build exposes SecretStorage writes. */
export function secretStorageWritable(app: App): boolean {
  return typeof secretStorage(app)?.setSecret === "function";
}
