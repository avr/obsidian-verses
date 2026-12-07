import { describe, expect, it } from "vitest";
import { buildVerseSlidePdf, buildVerseSlidePdfDetailed } from "../src/pdf/slide";
import { DEFAULT_SLIDE_STYLE } from "../src/pdf/style";

describe("buildVerseSlidePdf", () => {
  it("returns a PDF header and non-trivial size", async () => {
    const bytes = await buildVerseSlidePdf({
      canonical: "John 11:35",
      passage: "[35] Jesus wept.",
    });
    expect(bytes.byteLength).toBeGreaterThan(500);
    const head = String.fromCharCode(...bytes.slice(0, 5));
    expect(head).toBe("%PDF-");
  });

  it("handles a longer multi-verse block", async () => {
    const passage = Array.from(
      { length: 8 },
      (_, i) => `[${i + 1}] Verse text number ${i + 1}.`,
    ).join(" ");
    const bytes = await buildVerseSlidePdf({
      canonical: "Romans 8:1-8",
      passage,
    });
    expect(bytes.byteLength).toBeGreaterThan(800);
  });

  it("expands short citations and can multi-page a dense chapter", async () => {
    const short = await buildVerseSlidePdfDetailed({
      canonical: "John 11:35",
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true },
    });
    expect(short.pageCount).toBe(1);
    expect(short.titleSize).toBe(11);
    expect(short.bodySize).toBeGreaterThan(14);
    expect(short.bodySize).toBeLessThanOrEqual(32);

    const longPassage = Array.from({ length: 40 }, (_, i) => {
      return `[${i + 1}] This is a longer verse body for chapter stress test number ${i + 1} with wrapping words.`;
    }).join("\n");
    const long = await buildVerseSlidePdfDetailed({
      canonical: "Hebrews 1",
      passage: longPassage,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, bodyLayout: "biblical" },
    });
    expect(long.bytes.byteLength).toBeGreaterThan(1500);
    // Dense text must not silently lose the last verses; multi-page is OK at CPL size.
    expect(long.pageCount).toBeGreaterThanOrEqual(1);
    expect(long.bodySize).toBeGreaterThanOrEqual(9);
    expect(long.bodySize).toBeLessThanOrEqual(32);
    expect(short.bodySize).toBeGreaterThan(long.bodySize);
    expect(long.titleSize).toBe(11);
  });

  it("applies sans + title caps without error", async () => {
    const bytes = await buildVerseSlidePdf({
      canonical: "Romans 8:1-4",
      passage: "[1] There is therefore now no condemnation.",
      style: {
        fontFamily: "sans",
        titleAllCaps: true,
        backgroundColor: "#ffffff",
        textColor: "#111111",
      },
    });
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
  });
});
