import { describe, expect, it } from "vitest";
import { paginateLines, planSlideFit, type FitPageGeometry } from "../src/pdf/fit";
import { DEFAULT_SLIDE_STYLE, MIN_BODY_SIZE } from "../src/pdf/style";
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
  marginX: 56,
  marginTop: 48,
  marginBottom: 72,
  footerReserve: 36,
};

function hebrews1Passage(): string {
  // ~14 verse blocks with OT quote newlines (similar density to Heb 1).
  const verses: string[] = [];
  for (let i = 1; i <= 14; i++) {
    if (i === 5) {
      verses.push(
        `[5] For to which of the angels did God ever say,\n"You are my Son,\ntoday I have begotten you"?\nOr again,\n"I will be to him a father,\nand he shall be to me a son"?`,
      );
    } else if (i === 7) {
      verses.push(
        `[7] Of the angels he says,\n"He makes his angels winds,\nand his ministers a flame of fire."`,
      );
    } else {
      verses.push(
        `[${i}] Longer verse text for Hebrews chapter one verse ${i} with enough words to wrap across the landscape page when the font is large.`,
      );
    }
  }
  return verses.join("\n");
}

describe("planSlideFit", () => {
  it("grows short citations above the default body size", () => {
    const plan = planSlideFit({
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true },
      bodyFont: fakeFont(0.45),
      geo: GEO,
    });
    expect(plan.pageCount).toBe(1);
    expect(plan.bodySize).toBeGreaterThan(18);
    expect(plan.fitted).toBe(true);
  });

  it("fits a long chapter without dropping verses (multi-page at min if needed)", () => {
    const plan = planSlideFit({
      passage: hebrews1Passage(),
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true, bodyLayout: "biblical" },
      bodyFont: fakeFont(0.5),
      geo: GEO,
    });
    expect(plan.fitted).toBe(true);
    expect(plan.lines.join("\n")).toContain("[14]");
    expect(plan.lines.join("\n")).toContain("[1]");
    // Either one page shrunk, or multiple pages at min — never silent truncate.
    if (plan.pageCount === 1) {
      expect(plan.bodySize).toBeLessThanOrEqual(18);
    } else {
      expect(plan.bodySize).toBe(MIN_BODY_SIZE);
      expect(plan.pageCount).toBeGreaterThan(1);
      const pages = paginateLines(plan.lines, plan.linesPerPage);
      expect(pages.length).toBe(plan.pageCount);
      expect(pages.flat().join("\n")).toContain("[14]");
    }
  });

  it("respects autoFit off (fixed default size)", () => {
    const plan = planSlideFit({
      passage: "[35] Jesus wept.",
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: false },
      bodyFont: fakeFont(0.45),
      geo: GEO,
    });
    expect(plan.bodySize).toBe(18);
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
    expect(s.slideStyle.backgroundColor).toBe("#f7f4ef");
    expect(s.slideStyle.textColor).toBe("#1a1a1a");
    expect(DEFAULT_SETTINGS.slideStyle.autoFit).toBe(true);
  });
});
