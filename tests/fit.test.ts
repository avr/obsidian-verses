import { describe, expect, it } from "vitest";
import {
  bodySizeForTargetCpl,
  estimateCpl,
  paginateLines,
  planSlideFit,
  type FitPageGeometry,
} from "../src/pdf/fit";
import {
  DEFAULT_BODY_SIZE,
  DEFAULT_SLIDE_STYLE,
  FIXED_TITLE_SIZE,
  MAX_CPL,
  MIN_CPL,
  TARGET_CPL,
  normalizeSlideStyle,
} from "../src/pdf/style";
import { normalizeSettings, DEFAULT_SETTINGS } from "../src/settings";

/** Approximate Times-Roman widths for fit tests (not exact PDF metrics). */
function fakeFont(avgChar = 0.5) {
  return {
    widthOfTextAtSize: (t: string, s: number) => t.length * avgChar * s,
  };
}

const GEO: FitPageGeometry = {
  width: 792,
  height: 612,
  marginX: 48,
  marginTop: 44,
  marginBottom: 68,
  footerReserve: 36,
};

function hebrews1Passage(): string {
  const verses: string[] = [];
  for (let i = 1; i <= 14; i++) {
    if (i === 5) {
      verses.push(
        `[5] For to which of the angels did God ever say,\n    "You are my Son,\n    today I have begotten you"?\nOr again,\n    "I will be to him a father,\n    and he shall be to me a son"?`,
      );
    } else if (i === 7) {
      verses.push(
        `[7] Of the angels he says,\n    "He makes his angels winds,\n    and his ministers a flame of fire."`,
      );
    } else {
      verses.push(
        `[${i}] Longer verse text for Hebrews chapter one verse ${i} with enough words to wrap across the landscape page when the font is large.`,
      );
    }
  }
  return verses.join(" ");
}

describe("planSlideFit CPL", () => {
  it("keeps title small and fixed", () => {
    const plan = planSlideFit({
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true },
      bodyFont: fakeFont(0.45),
      geo: GEO,
    });
    expect(plan.titleSize).toBe(FIXED_TITLE_SIZE);
    expect(plan.titleSize).toBe(11);
    expect(plan.fitted).toBe(true);
    expect(plan.cpl).toBeGreaterThanOrEqual(MIN_CPL - 15);
    expect(plan.cpl).toBeLessThanOrEqual(MAX_CPL + 15);
  });

  it("targets readable CPL as the baseline", () => {
    const maxWidth = GEO.width - GEO.marginX * 2;
    const font = fakeFont(0.5);
    const size = bodySizeForTargetCpl(font, maxWidth);
    const cpl = estimateCpl(font, size, maxWidth);
    expect(cpl).toBeGreaterThanOrEqual(MIN_CPL);
    expect(cpl).toBeLessThanOrEqual(MAX_CPL);
    expect(Math.abs(cpl - TARGET_CPL)).toBeLessThan(25);
  });

  it("grows short citations larger than a full chapter (fill the slide)", () => {
    const font = fakeFont(0.45);
    const short = planSlideFit({
      passage: `[1] The LORD is my shepherd; I shall not want.
    He makes me lie down in green pastures.
[2] He leads me beside still waters.
[3] He restores my soul.
[4] Even though I walk through the valley of the shadow of death, I will fear no evil.`,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, bodyLayout: "biblical" },
      bodyFont: font,
      geo: GEO,
    });
    const full = planSlideFit({
      passage: Array.from({ length: 6 }, (_, i) => {
        const n = i + 1;
        return `[${n}] Psalm twenty-three verse ${n} with enough poetic lines and words to occupy the page when sized for comfortable characters per line without growing into short-citation territory.`;
      }).join("\n    next poetic line continues here for density.\n"),
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, bodyLayout: "biblical" },
      bodyFont: font,
      geo: GEO,
    });
    expect(short.pageCount).toBe(1);
    expect(short.bodySize).toBeGreaterThan(full.bodySize);
    expect(short.bodySize).toBeGreaterThan(DEFAULT_BODY_SIZE);
    expect(short.cpl).toBeGreaterThanOrEqual(MIN_CPL - 1);
    expect(short.titleSize).toBe(FIXED_TITLE_SIZE);
  });

  it("fits a long chapter without dropping verses (multi-page OK)", () => {
    const plan = planSlideFit({
      passage: hebrews1Passage(),
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, bodyLayout: "biblical" },
      bodyFont: fakeFont(0.5),
      geo: GEO,
    });
    expect(plan.fitted).toBe(true);
    expect(plan.titleSize).toBe(FIXED_TITLE_SIZE);
    // Prose default: no hanging gutter — verses live in inline runs.
    expect(plan.lines.every((l) => l.hangingVerse == null)).toBe(true);
    const verseNumsOf = (lines: typeof plan.lines) =>
      lines.flatMap((l) => [
        ...(l.hangingVerse != null ? [l.hangingVerse] : []),
        ...l.runs
          .filter((r) => r.kind === "verse")
          .map((r) => (r.kind === "verse" ? r.n : 0)),
      ]);
    const verseNums = verseNumsOf(plan.lines);
    expect(verseNums).toContain(14);
    expect(verseNums).toContain(1);
    if (plan.pageCount > 1) {
      const pages = paginateLines(plan.lines, plan.linesPerPage);
      expect(pages.length).toBe(plan.pageCount);
      expect(verseNumsOf(pages.flat())).toContain(14);
    }
  });

  it("biblical layout does not emit one line per verse for flowing prose", () => {
    const prose =
      "[1] First verse continues here. [2] Second verse stays in the paragraph. [3] Third as well.";
    const biblical = planSlideFit({
      passage: prose,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: false, bodyLayout: "biblical" },
      bodyFont: fakeFont(0.4),
      geo: GEO,
    });
    const vpl = planSlideFit({
      passage: prose,
      style: {
        ...DEFAULT_SLIDE_STYLE,
        autoFit: false,
        bodyLayout: "verse-per-line",
      },
      bodyFont: fakeFont(0.4),
      geo: GEO,
    });
    const verseStarts = (plan: typeof biblical) =>
      plan.lines.filter(
        (l) =>
          l.hangingVerse != null || l.runs.some((r) => r.kind === "verse"),
      ).length;
    expect(verseStarts(vpl)).toBeGreaterThanOrEqual(3);
    expect(verseStarts(biblical)).toBeLessThan(verseStarts(vpl));
  });

  it("hanging gutter only when requested (poetry books)", () => {
    const passage = `[1] The LORD is my shepherd; I shall not want.
    He makes me lie down in green pastures.
[2] He leads me beside still waters.`;
    const prose = planSlideFit({
      passage,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: false, bodyLayout: "biblical" },
      bodyFont: fakeFont(0.45),
      geo: GEO,
    });
    const poetry = planSlideFit({
      passage,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: false, bodyLayout: "biblical" },
      bodyFont: fakeFont(0.45),
      geo: GEO,
      hangingGutter: true,
    });
    expect(prose.lines.every((l) => l.hangingVerse == null)).toBe(true);
    expect(prose.lines.every((l) => (l.gutterPx ?? 0) === 0)).toBe(true);
    expect(poetry.lines.some((l) => l.hangingVerse === 1)).toBe(true);
    expect(poetry.lines.every((l) => (l.gutterPx ?? 0) > 0)).toBe(true);
  });

  it("respects autoFit off (fixed default size)", () => {
    const plan = planSlideFit({
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: false },
      bodyFont: fakeFont(0.45),
      geo: GEO,
    });
    expect(plan.bodySize).toBe(14);
    expect(plan.titleSize).toBe(FIXED_TITLE_SIZE);
    expect(plan.fitted).toBe(false);
  });
});

describe("slide style defaults", () => {
  it("normalizes missing slideStyle on load", () => {
    const s = normalizeSettings({});
    expect(s.slideStyle.autoFit).toBe(true);
    expect(s.slideStyle.fontFamily).toBe("serif");
    expect(s.slideStyle.titleAllCaps).toBe(true);
    expect(s.slideStyle.bodyLayout).toBe("biblical");
    expect(s.slideStyle.columns).toBe(1);
    expect(s.slideStyle.orientation).toBe("landscape");
    expect(s.slideStyle.marginPreset).toBe("standard");
    expect(s.slideStyle.showCopyright).toBe(true);
    expect(s.slideStyle.backgroundColor).toBe("#f7f4ef");
    expect(s.slideStyle.textColor).toBe("#1a1a1a");
    expect(s.recentReferences).toEqual([]);
    expect(s.lastReadingPlan).toBe("none");
    expect(s.lastF260Week).toBe(1);
    expect(s.lastF260Reading).toBe(1);
    expect(DEFAULT_SETTINGS.slideStyle.autoFit).toBe(true);
    expect(DEFAULT_SETTINGS.slideStyle.columns).toBe(1);
    expect(DEFAULT_SETTINGS.slideStyle.orientation).toBe("landscape");
    expect(DEFAULT_SETTINGS.slideStyle.marginPreset).toBe("standard");
    expect(DEFAULT_SETTINGS.slideStyle.showCopyright).toBe(true);
  });

  it("normalizes orientation and marginPreset", () => {
    const valid = normalizeSettings({
      slideStyle: {
        orientation: "portrait",
        marginPreset: "half-notes",
      } as never,
    });
    expect(valid.slideStyle.orientation).toBe("portrait");
    expect(valid.slideStyle.marginPreset).toBe("half-notes");

    const invalid = normalizeSettings({
      slideStyle: {
        orientation: "diagonal",
        marginPreset: "huge",
      } as never,
    });
    expect(invalid.slideStyle.orientation).toBe("landscape");
    expect(invalid.slideStyle.marginPreset).toBe("standard");
  });

  it("clamps invalid columns to 1", () => {
    const s = normalizeSettings({
      slideStyle: { columns: 9 as unknown as 1 },
    });
    expect(s.slideStyle.columns).toBe(1);
    const two = normalizeSettings({
      slideStyle: { columns: 2 },
    });
    expect(two.slideStyle.columns).toBe(2);
  });

  it("keeps Settings font/layout when dialog only overrides columns (multi-ref)", () => {
    const settings = normalizeSettings({
      slideStyle: {
        fontFamily: "sans",
        bodyLayout: "verse-per-line",
        titleAllCaps: false,
        backgroundColor: "#112233",
        textColor: "#abcdef",
        columns: 1,
      },
    });
    // Same merge insertScriptureBatch uses before Separate / Together.
    const merged = normalizeSlideStyle({
      ...settings.slideStyle,
      columns: 2,
    });
    expect(merged.fontFamily).toBe("sans");
    expect(merged.bodyLayout).toBe("verse-per-line");
    expect(merged.titleAllCaps).toBe(false);
    expect(merged.backgroundColor).toBe("#112233");
    expect(merged.textColor).toBe("#abcdef");
    expect(merged.columns).toBe(2);
  });
});

describe("planSlideFit columns", () => {
  it("uses a narrower measure and more lines per page for 2 columns", () => {
    const font = fakeFont(0.45);
    const passage =
      "[1] There is therefore now no condemnation for those who are in Christ Jesus. [2] For the law of the Spirit of life has set you free in Christ Jesus from the law of sin and death. [3] For God has done what the law, weakened by the flesh, could not do. [4] By sending his own Son in the likeness of sinful flesh and for sin, he condemned sin in the flesh.";
    const one = planSlideFit({
      passage,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, columns: 1 },
      bodyFont: font,
      geo: GEO,
    });
    const two = planSlideFit({
      passage,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, columns: 2 },
      bodyFont: font,
      geo: GEO,
    });
    expect(two.columns).toBe(2);
    expect(two.columnWidth).toBeLessThan(one.columnWidth);
    expect(two.linesPerPage).toBe(two.linesPerColumn * 2);
    expect(two.linesPerPage).toBeGreaterThan(one.linesPerPage);
    // Narrower column → more wrapped lines for the same prose.
    expect(two.lines.length).toBeGreaterThan(one.lines.length);
  });

  it("keeps poetry indent and still fills a short 2-col slide", () => {
    const font = fakeFont(0.45);
    const plan = planSlideFit({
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
      bodyFont: font,
      geo: GEO,
    });
    expect(plan.columns).toBe(2);
    expect(plan.pageCount).toBe(1);
    expect(plan.lines.some((l) => l.indentPx > 0)).toBe(true);
    expect(plan.fitted).toBe(true);
  });

  it("keeps readable type size on portrait pages with half-page note margin", () => {
    const font = fakeFont(0.45);
    const portraitHalfGeo: FitPageGeometry = {
      width: 612,
      height: 792,
      marginX: 48,
      marginRight: 306,
      marginTop: 44,
      marginBottom: 68,
      footerReserve: 36,
    };
    const plan = planSlideFit({
      passage: hebrews1Passage(),
      style: {
        ...DEFAULT_SLIDE_STYLE,
        autoFit: true,
        orientation: "portrait",
        marginPreset: "half-notes",
      },
      bodyFont: font,
      geo: portraitHalfGeo,
    });
    expect(plan.columnWidth).toBe(258);
    expect(plan.bodySize).toBeGreaterThanOrEqual(12);
  });
});
