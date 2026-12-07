import "obsidian";

declare module "obsidian" {
  interface App {
    secretStorage?: {
      getSecret: (name: string) => string | null | Promise<string | null>;
      setSecret?: (name: string, value: string) => void | Promise<void>;
      deleteSecret?: (name: string) => void | Promise<void>;
      removeSecret?: (name: string) => void | Promise<void>;
      listSecrets?: () => string[];
    };
  }
}
