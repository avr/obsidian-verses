import { describe, expect, it } from "vitest";
import { buildVerseSlidePdf } from "../src/pdf/slide";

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
    const passage = Array.from({ length: 8 }, (_, i) => `[${i + 1}] Verse text number ${i + 1}.`).join(
      " ",
    );
    const bytes = await buildVerseSlidePdf({
      canonical: "Romans 8:1-8",
      passage,
    });
    expect(bytes.byteLength).toBeGreaterThan(800);
  });
});
