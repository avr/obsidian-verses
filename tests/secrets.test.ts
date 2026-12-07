import { describe, expect, it } from "vitest";
import type { App } from "obsidian";
import {
  DEFAULT_SETTINGS,
  type ScriptureInsertSettings,
} from "../src/settings";
import {
  deleteEsvApiKey,
  getEsvApiKey,
  getKeyStatus,
  isValidSecretId,
  setEsvApiKey,
  toSecretId,
} from "../src/secrets";

describe("secret id rules", () => {
  it("accepts lowercase dash ids", () => {
    expect(isValidSecretId("esv-api-key")).toBe(true);
    expect(isValidSecretId("a")).toBe(true);
    expect(isValidSecretId("key1")).toBe(true);
  });

  it("rejects spaces, uppercase, underscores", () => {
    expect(isValidSecretId("ESV API Key")).toBe(false);
    expect(isValidSecretId("esv_api_key")).toBe(false);
    expect(isValidSecretId("Esv-Api-Key")).toBe(false);
    expect(isValidSecretId("")).toBe(false);
  });

  it("normalizes legacy display names", () => {
    expect(toSecretId("ESV API Key")).toBe("esv-api-key");
    expect(toSecretId("  My Key!!  ")).toBe("my-key");
  });
});

function mockApp(store?: Map<string, string>, opts?: { setThrows?: boolean }) {
  const map = store ?? new Map<string, string>();
  const app = {
    secretStorage: {
      getSecret: (id: string) => map.get(id) ?? null,
      setSecret: (id: string, value: string) => {
        if (opts?.setThrows) throw new Error("Secret ID is invalid");
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
          throw new Error("Secret ID is invalid");
        }
        map.set(id, value);
      },
      deleteSecret: (id: string) => {
        map.delete(id);
      },
    },
  } as unknown as App;
  return { app, map };
}

describe("set/get with Keychain", () => {
  it("stores in SecretStorage when id is legal", async () => {
    const { app, map } = mockApp();
    const settings: ScriptureInsertSettings = {
      ...DEFAULT_SETTINGS,
      esvSecretName: "ESV API Key",
    };
    const result = await setEsvApiKey(app, settings, "token-abc");
    expect(result.mode).toBe("secret-storage");
    expect(result.secretId).toBe("esv-api-key");
    expect(settings.esvSecretName).toBe("esv-api-key");
    expect(settings.esvApiKeyLocal).toBe("");
    expect(map.get("esv-api-key")).toBe("token-abc");
    expect(await getEsvApiKey(app, settings)).toBe("token-abc");
  });

  it("falls back to plugin settings when setSecret throws", async () => {
    const { app } = mockApp(undefined, { setThrows: true });
    const settings: ScriptureInsertSettings = { ...DEFAULT_SETTINGS };
    const result = await setEsvApiKey(app, settings, "token-xyz");
    expect(result.mode).toBe("plugin-settings");
    expect(settings.esvApiKeyLocal).toBe("token-xyz");
    expect(await getEsvApiKey(app, settings)).toBe("token-xyz");
    const status = await getKeyStatus(app, settings);
    expect(status.mode).toBe("plugin-settings");
  });

  it("falls back when SecretStorage is missing", async () => {
    const app = {} as App;
    const settings: ScriptureInsertSettings = { ...DEFAULT_SETTINGS };
    const result = await setEsvApiKey(app, settings, "local-only");
    expect(result.mode).toBe("plugin-settings");
    expect(await getEsvApiKey(app, settings)).toBe("local-only");
  });

  it("clears both stores", async () => {
    const { app, map } = mockApp(new Map([["esv-api-key", "x"]]));
    const settings: ScriptureInsertSettings = {
      ...DEFAULT_SETTINGS,
      esvApiKeyLocal: "y",
    };
    await deleteEsvApiKey(app, settings);
    expect(map.has("esv-api-key")).toBe(false);
    expect(settings.esvApiKeyLocal).toBe("");
    expect(await getEsvApiKey(app, settings)).toBeNull();
  });
});
