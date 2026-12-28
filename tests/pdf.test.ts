import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  buildVerseSlidePdf,
  buildVerseSlidePdfDetailed,
  slideChromeColors,
} from "../src/pdf/slide";
import {
  DEFAULT_SLIDE_STYLE,
  matchColorPreset,
  SLIDE_COLOR_PRESETS,
} from "../src/pdf/style";
import { combineChapterRangeBodies } from "../src/util/reference";

/** Decode pdf-lib FlateDecode hex `<…> Tj` strings (WinAnsi). */
function pdfDrawnText(bytes: Uint8Array): string {
  const latin = Buffer.from(bytes).toString("latin1");
  const parts: string[] = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(latin)) !== null) {
    let buf: Buffer;
    try {
      buf = inflateSync(Buffer.from(m[1]!, "latin1"));
    } catch {
      continue;
    }
    for (const hm of buf.toString("latin1").matchAll(/<([0-9A-Fa-f]+)>/g)) {
      parts.push(Buffer.from(hm[1]!, "hex").toString("latin1"));
    }
  }
  return parts.join("\n");
}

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

  it("includes Crossway copyright by default and omits it when toggled off", async () => {
    const withFooter = await buildVerseSlidePdf({
      canonical: "John 11:35",
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, showCopyright: true },
    });
    const withoutFooter = await buildVerseSlidePdf({
      canonical: "John 11:35",
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, showCopyright: false },
    });
    expect(pdfDrawnText(withFooter)).toContain("Crossway");
    expect(pdfDrawnText(withoutFooter)).not.toContain("Crossway");
    // Hidden footer reclaims vertical space → short slides can grow larger.
    const withFit = await buildVerseSlidePdfDetailed({
      canonical: "John 11:35",
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, showCopyright: true },
    });
    const withoutFit = await buildVerseSlidePdfDetailed({
      canonical: "John 11:35",
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, showCopyright: false },
    });
    expect(withoutFit.bodySize).toBeGreaterThanOrEqual(withFit.bodySize);
  });

  it("includes every chapter when shapedLines cover only one of them", async () => {
    // Regression: 0.3.21 used shapedLines whenever *any* chapter had them,
    // so a poetry-fidelity hit on Nahum 3 alone dropped chapters 1–2.
    const combined = combineChapterRangeBodies([
      {
        passage:
          "[1] An oracle concerning Nineveh. The book of the vision of Nahum of Elkosh. [2] The LORD is a jealous and avenging God with enough words to wrap.",
      },
      {
        passage:
          "[1] The scatterer has come up against you. Man the ramparts; watch the road; dress for battle with enough words.",
      },
      {
        passage:
          "[1] Woe to the bloody city, all full of lies and plunder with enough words to wrap across the slide.",
        shapedLines: [
          {
            text: "[1] Woe to the bloody city, all full of lies and plunder with enough words to wrap across the slide.",
            indent: 0,
          },
        ],
      },
    ]);
    const result = await buildVerseSlidePdfDetailed({
      canonical: "Nahum 1-3",
      passage: combined.passage,
      shapedLines: combined.shapedLines,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true },
    });
    const drawn = pdfDrawnText(result.bytes);
    expect(drawn).toMatch(/NAHUM 1-3/);
    expect(drawn).toContain("An oracle concerning Nineveh");
    expect(drawn).toContain("The scatterer has come up");
    expect(drawn).toContain("Woe to the bloody city");
  });

  it("builds one continuous PDF titled for a chapter range", async () => {
    // Synthetic Nahum 1–3: enough text to paginate, one citation title.
    const ch1 = Array.from(
      { length: 12 },
      (_, i) =>
        `[${i + 1}] Nahum chapter one verse ${i + 1} with enough words to wrap across the slide measure.`,
    ).join("\n\n");
    const ch2 = Array.from(
      { length: 10 },
      (_, i) =>
        `[${i + 1}] Nahum chapter two verse ${i + 1} continues the oracle against Nineveh.`,
    ).join("\n\n");
    const ch3 = Array.from(
      { length: 10 },
      (_, i) =>
        `[${i + 1}] Nahum chapter three verse ${i + 1} closes the continuous range slide.`,
    ).join("\n\n");
    const passage = [ch1, ch2, ch3].join("\n\n");
    const result = await buildVerseSlidePdfDetailed({
      canonical: "Nahum 1-3",
      passage,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true },
    });
    expect(result.pageCount).toBeGreaterThan(1);
    const drawn = pdfDrawnText(result.bytes);
    // Default style titleAllCaps → one citation title on every page.
    expect(drawn).toMatch(/NAHUM 1-3\s+\(1\/\d+\)/);
    expect(drawn).toMatch(/NAHUM 1-3\s+\(2\/\d+\)/);
    expect(drawn).not.toMatch(/NAHUM 1\s+\(/);
    expect(drawn).not.toContain("NAHUM 2");
    expect(drawn).not.toContain("NAHUM 3");
    expect(drawn).toContain("chapter one verse 1");
    expect(drawn).toContain("chapter three verse 10");
  });

  it("builds a 2-column prose slide and a poetry slide", async () => {
    const prose = await buildVerseSlidePdfDetailed({
      canonical: "Romans 8:1-4",
      passage:
        "[1] There is therefore now no condemnation for those who are in Christ Jesus. [2] For the law of the Spirit of life has set you free in Christ Jesus from the law of sin and death. [3] For God has done what the law, weakened by the flesh, could not do. [4] By sending his own Son in the likeness of sinful flesh and for sin, he condemned sin in the flesh.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, columns: 2 },
    });
    expect(prose.columns).toBe(2);
    expect(prose.pageCount).toBeGreaterThanOrEqual(1);
    expect(String.fromCharCode(...prose.bytes.slice(0, 5))).toBe("%PDF-");

    const poetry = await buildVerseSlidePdfDetailed({
      canonical: "Psalm 23:1-4",
      passage: `[1] The LORD is my shepherd; I shall not want.
    He makes me lie down in green pastures.
[2] He leads me beside still waters.
[3] He restores my soul.
[4] Even though I walk through the valley of the shadow of death, I will fear no evil.`,
      style: {
        ...DEFAULT_SLIDE_STYLE,
        autoFit: true,
        bodyLayout: "biblical",
        columns: 2,
      },
    });
    expect(poetry.columns).toBe(2);
    expect(poetry.pageCount).toBe(1);
    expect(poetry.bytes.byteLength).toBeGreaterThan(500);
  });

  it("derives readable chrome colors for both light paper and dark mode", async () => {
    const lightPaper = { r: 247 / 255, g: 244 / 255, b: 239 / 255 };
    const darkInk = { r: 26 / 255, g: 26 / 255, b: 26 / 255 };
    const light = slideChromeColors(lightPaper, darkInk);
    expect(lightPaper.r).toBeGreaterThan(light.rule.r);
    expect(light.rule.r).toBeGreaterThan(light.verse.r);
    expect(light.verse.r).toBeGreaterThan(light.muted.r);
    expect(light.muted.r).toBeGreaterThan(darkInk.r);

    const darkPaper = { r: 26 / 255, g: 26 / 255, b: 26 / 255 };
    const lightInk = { r: 240 / 255, g: 240 / 255, b: 240 / 255 };
    const dark = slideChromeColors(darkPaper, lightInk);
    expect(darkPaper.r).toBeLessThan(dark.rule.r);
    expect(dark.rule.r).toBeLessThan(dark.verse.r);
    expect(dark.verse.r).toBeLessThan(dark.muted.r);
    expect(dark.muted.r).toBeLessThan(lightInk.r);

    const darkPdf = await buildVerseSlidePdf({
      canonical: "Romans 8:1-2",
      passage: "[1] There is therefore now no condemnation. [2] For the law of the Spirit.",
      style: {
        ...DEFAULT_SLIDE_STYLE,
        backgroundColor: "#1a1a1a",
        textColor: "#f0f0f0",
        columns: 2,
        showCopyright: true,
      },
    });
    expect(String.fromCharCode(...darkPdf.slice(0, 5))).toBe("%PDF-");
    expect(pdfDrawnText(darkPdf)).toContain("ROMANS 8:1-2");
    expect(pdfDrawnText(darkPdf)).toContain("Crossway");
  });

  it("supports portrait orientation and note-margin presets", async () => {
    const passage =
      "[1] There is therefore now no condemnation for those who are in Christ Jesus. [2] For the law of the Spirit of life has set you free in Christ Jesus from the law of sin and death.";
    const portrait = await buildVerseSlidePdfDetailed({
      canonical: "Romans 8:1-2",
      passage,
      style: {
        ...DEFAULT_SLIDE_STYLE,
        orientation: "portrait",
        marginPreset: "notes-right",
      },
    });
    const doc = await PDFDocument.load(portrait.bytes);
    const page = doc.getPage(0);
    expect(page.getWidth()).toBe(612);
    expect(page.getHeight()).toBe(792);
    expect(portrait.bodySize).toBeGreaterThanOrEqual(12);

    const halfNotes = await buildVerseSlidePdfDetailed({
      canonical: "Romans 8:1-2",
      passage,
      style: {
        ...DEFAULT_SLIDE_STYLE,
        orientation: "landscape",
        marginPreset: "half-notes",
      },
    });
    const halfDoc = await PDFDocument.load(halfNotes.bytes);
    expect(halfDoc.getPage(0).getWidth()).toBe(792);
    expect(halfDoc.getPage(0).getHeight()).toBe(612);
    expect(pdfDrawnText(halfNotes.bytes)).toContain("ROMANS 8:1-2");
  });

  it("draws chapter headings inside chapter-range PDFs across all body layouts", async () => {
    const combined = combineChapterRangeBodies([
      { chapter: 1, passage: "[1] An oracle concerning Nineveh." },
      { chapter: 2, passage: "[1] The scatterer has come up against you." },
      { chapter: 3, passage: "[1] Woe to the bloody city." },
    ]);
    for (const bodyLayout of ["biblical", "verse-per-line", "paragraph"] as const) {
      const res = await buildVerseSlidePdfDetailed({
        canonical: "Nahum 1-3",
        passage: combined.passage,
        shapedLines: combined.shapedLines,
        style: { ...DEFAULT_SLIDE_STYLE, bodyLayout },
      });
      const drawn = pdfDrawnText(res.bytes);
      expect(drawn).toContain("Chapter 1");
      expect(drawn).toContain("Chapter 2");
      expect(drawn).toContain("Chapter 3");
      expect(drawn).not.toContain("[[CH:");
    }

    const shapedCombined = combineChapterRangeBodies([
      {
        chapter: 1,
        passage: "[1] ch1",
        shapedLines: [{ text: "[1] ch1", indent: 0 }],
      },
      {
        chapter: 2,
        passage: "[1] ch2",
        shapedLines: [{ text: "[1] ch2", indent: 1 }],
      },
    ]);
    const shapedRes = await buildVerseSlidePdfDetailed({
      canonical: "Nahum 1-2",
      passage: shapedCombined.passage,
      shapedLines: shapedCombined.shapedLines,
      style: { ...DEFAULT_SLIDE_STYLE },
    });
    const shapedDrawn = pdfDrawnText(shapedRes.bytes);
    expect(shapedDrawn).toContain("Chapter 1");
    expect(shapedDrawn).toContain("Chapter 2");
  });

  it("matches built-in color presets and renders every preset cleanly", async () => {
    expect(SLIDE_COLOR_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of SLIDE_COLOR_PRESETS) {
      expect(
        matchColorPreset(
          preset.backgroundColor.toUpperCase(),
          preset.textColor.toUpperCase(),
        ),
      ).toBe(preset.id);
      const bytes = await buildVerseSlidePdf({
        canonical: "Genesis 1:26-2:3",
        passage: "[[CH:1]]\n[26] Let us make man.\n\n[[CH:2]]\n[1] Thus the heavens.",
        style: {
          ...DEFAULT_SLIDE_STYLE,
          backgroundColor: preset.backgroundColor,
          textColor: preset.textColor,
        },
      });
      const drawn = pdfDrawnText(bytes);
      expect(drawn).toContain("GENESIS 1:26-2:3");
      expect(drawn).toContain("Chapter 1");
      expect(drawn).toContain("Chapter 2");
    }
    expect(matchColorPreset("#123456", "#abcdef")).toBe("custom");
  });
});
