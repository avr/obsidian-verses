import { describe, expect, it } from "vitest";
import { stripMarkdownArtifacts } from "../src/util/strip-md";
import { wrapPassageForPdf } from "../src/pdf/layout";
import { planSlideFit } from "../src/pdf/fit";
import { DEFAULT_SLIDE_STYLE, FIXED_TITLE_SIZE } from "../src/pdf/style";

describe("stripMarkdownArtifacts", () => {
  it("removes ATX headings that leaked into PDF bodies", () => {
    const raw = `# Romans 8\n\n[1] There is therefore now no condemnation.`;
    const cleaned = stripMarkdownArtifacts(raw);
    expect(cleaned).not.toContain("# Romans");
    expect(cleaned).toContain("[1] There is therefore");
  });

  it("removes frontmatter and horizontal rules", () => {
    const raw = `---\nbook: Romans\n---\n\n# Romans 8\n\n---\n\n[1] Text`;
    const cleaned = stripMarkdownArtifacts(raw);
    expect(cleaned).not.toContain("---");
    expect(cleaned).not.toContain("# Romans");
    expect(cleaned).toContain("[1] Text");
  });
});

describe("PDF fit does not keep heading lines", () => {
  it("drops # headings before wrap", () => {
    const font = {
      widthOfTextAtSize: (t: string, s: number) => t.length * 0.5 * s,
    };
    const plan = planSlideFit({
      passage: `# Romans 8\n\n[1] There is therefore now no condemnation for those who are in Christ Jesus.`,
      style: { ...DEFAULT_SLIDE_STYLE, autoFit: true },
      bodyFont: font,
      geo: {
        width: 792,
        height: 612,
        marginX: 48,
        marginTop: 44,
        marginBottom: 68,
        footerReserve: 36,
      },
    });
    expect(plan.titleSize).toBe(FIXED_TITLE_SIZE);
    const plain = plan.lines.map((l) => l.text).join(" ");
    expect(plain).not.toMatch(/#\s*Romans/);
    expect(plain.toLowerCase()).toContain("condemnation");
    void wrapPassageForPdf;
  });
});
