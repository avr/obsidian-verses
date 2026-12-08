import { describe, expect, it } from "vitest";
import { formatPassageForMarkdown } from "../src/util/passage-format";
import { stripMarkdownArtifacts } from "../src/util/strip-md";

/**
 * Shape checks against Local Bible Ref
 * (https://github.com/c4mpbellsoup/local-bible-ref#bible-markdown-format).
 * Poetry uses 2-space / NBSP indents (not WEBP `>` or 4-space code blocks).
 */
describe("Local Bible Ref chapter shape", () => {
  it("matches LBR Romans 8 essentials without poetry blockquotes or code pads", () => {
    const raw = `[1] There is therefore now no condemnation. [2] For the law of the Spirit.

[9] You, however, are not in the flesh.

[36] As it is written,
    "For your sake we are being killed all the day long;
    we are regarded as sheep to be slaughtered."
    [37] No, in all these things we are more than conquerors.`;
    const body = formatPassageForMarkdown(raw, 8);
    expect(body).toMatch(/^\*\*8\*\* <sup>1<\/sup>/);
    expect(body).toContain("<sup>2</sup>");
    expect(body).toContain("<sup>9</sup>");
    expect(body).toMatch(/^ {2}"For your sake/m);
    expect(body.split("\n").every((l) => !/^ {4}/.test(l))).toBe(true);
    expect(body.split("\n").every((l) => !/^\s*>/.test(l))).toBe(true);
    expect(body).toMatch(/^<sup>37<\/sup> /m);
    expect(body).not.toMatch(/^ {2}<sup>37<\/sup>/m);
  });

  it("emits plain indented Psalms poetry (no blockquote rail / code pad)", () => {
    // ESV 4-space indent → 2-space MD pad; first carries **18**.
    const raw = `    [1] I love you, LORD, my strength.
    [2] The LORD is my rock, my fortress, and my deliverer;
    my God, my rock, in whom I take refuge.`;
    const body = formatPassageForMarkdown(raw, 18);
    expect(body).toMatch(/^\*\*18\*\* |^ {2}\*\*18\*\* /);
    expect(body).toContain("<sup>1</sup>");
    expect(body).toContain("<sup>2</sup>");
    expect(body.split("\n").every((l) => !/^ {4}/.test(l))).toBe(true);
    expect(body.split("\n").every((l) => !/^\s*>/.test(l))).toBe(true);
  });

  it("strips LBR chrome so PDF never sees headings or nav", () => {
    const fileish = `---
version: ESV
book: Romans
chapter: 8
---

**8** <sup>1</sup> There is therefore now no condemnation.

---

- [Previous](../Romans/Romans%207.md)
- [Next](../Romans/Romans%209.md)
`;
    // Same order as readChapterPassage: frontmatter → after-HR → chrome → <sup>.
    const fm = fileish.match(/^---\n[\s\S]*?\n---\n?/);
    const body = fm ? fileish.slice(fm[0].length) : fileish;
    const beforeHr = body.replace(/\n---\n[\s\S]*$/u, "");
    const cleaned = stripMarkdownArtifacts(beforeHr)
      .replace(/\*\*\d+\*\*\s*/g, "")
      .replace(/<sup>\s*(\d+)\s*<\/sup>/gi, "[$1]");
    expect(cleaned).not.toContain("Previous");
    expect(cleaned).not.toContain("**8**");
    expect(cleaned).toContain("[1] There is therefore");
  });
});
