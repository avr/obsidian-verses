import { describe, expect, it, vi } from "vitest";
import type { App, TFile } from "obsidian";
import {
  listCachedVerseNotes,
  writeCappedChapterNote,
} from "../src/cache/verse-notes";
import { parseReference } from "../src/util/reference";

function fakeFile(path: string, mtime = 1_700_000_000_000): TFile {
  const name = path.split("/").at(-1) ?? path;
  return {
    path,
    name,
    basename: name.replace(/\.md$/, ""),
    stat: { mtime },
  } as unknown as TFile;
}

describe("listCachedVerseNotes", () => {
  it("uses metadataCache frontmatter without reading files from disk", async () => {
    const cachedEsv = fakeFile("Bibles/ESV/Romans/Romans 8.md");
    const cachedOther = fakeFile("Bibles/ESV/Notes/Sermon.md");
    const uncached = fakeFile("Bibles/ESV/John/John 3.md");

    const vaultRead = vi.fn(async (file: TFile) => {
      if (file.path === uncached.path) {
        return `---\nversion: ESV\nbook: John\nchapter: 3\nverse_count: 36\nfetched: 2026-12-01T00:00:00.000Z\n---\n\nBody`;
      }
      throw new Error(`unexpected vault.read for ${file.path}`);
    });

    const app = {
      vault: {
        getMarkdownFiles: () => [cachedEsv, cachedOther, uncached],
        read: vaultRead,
      },
      metadataCache: {
        getFileCache: (file: TFile) => {
          if (file.path === cachedEsv.path) {
            return {
              frontmatter: {
                version: "ESV",
                book: "Romans",
                verse_count: 39,
                fetched: "2026-12-10T00:00:00.000Z",
              },
            };
          }
          if (file.path === cachedOther.path) {
            return { frontmatter: { version: "KJV" } };
          }
          return null;
        },
      },
    } as unknown as App;

    const notes = await listCachedVerseNotes(app, "Bibles/ESV");
    expect(vaultRead).toHaveBeenCalledTimes(1);
    expect(vaultRead).toHaveBeenCalledWith(uncached);
    expect(notes).toEqual([
      {
        path: "Bibles/ESV/Romans/Romans 8.md",
        book: "Romans",
        verseCount: 39,
        fetchedMs: Date.parse("2026-12-10T00:00:00.000Z"),
      },
      {
        path: "Bibles/ESV/John/John 3.md",
        book: "John",
        verseCount: 36,
        fetchedMs: Date.parse("2026-12-01T00:00:00.000Z"),
      },
    ]);
  });
});

describe("writeCappedChapterNote", () => {
  it("tags chapter notes with cssclasses: [verse-slides] for scoped CSS", async () => {
    const written = new Map<string, string>();
    const folders = new Set<string>();
    const app = {
      vault: {
        getAbstractFileByPath: (p: string) => (folders.has(p) ? {} : null),
        getMarkdownFiles: () => [],
        createFolder: async (p: string) => {
          folders.add(p);
        },
        create: async (p: string, body: string) => {
          written.set(p, body);
        },
      },
    } as unknown as App;

    const parsed = parseReference("Romans 8:1")!;
    const res = await writeCappedChapterNote(app, "Bibles/ESV", parsed, {
      query: "Romans 8",
      canonical: "Romans 8",
      passage: "[1] There is therefore now no condemnation.",
      footnotes: [],
      crossrefs: [],
      fetchedAt: Date.parse("2026-12-27T00:00:00.000Z"),
    });

    expect(res.path).toBe("Bibles/ESV/Romans/Romans 8.md");
    const body = written.get(res.path) ?? "";
    expect(body).toContain("cssclasses: [verse-slides]");
    expect(body).toContain("version: ESV");
  });
});
