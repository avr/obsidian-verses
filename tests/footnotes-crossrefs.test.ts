import { describe, expect, it } from "vitest";
import {
  applyCrossrefsToMarkdown,
  markdownLinkForPassage,
  parseEsvHtmlCrossrefs,
} from "../src/esv/crossrefs";
import {
  formatFootnoteDefinitions,
  splitEsvFootnotes,
  stripFootnotesForPdf,
  toLocalBibleRefFootnoteMarks,
} from "../src/esv/footnotes";
import {
  formatPassageForMarkdown,
  peelFootnoteDefs,
} from "../src/util/passage-format";
import { adjacentChapter } from "../src/util/books";

const JOHN_SAMPLE = `[1] In the beginning was the Word. [4] In him was life,(1) and the life was the light of men. [11] He came to his own,(2) and his own people(3) did not receive him.

Footnotes

(1) 1:4 Or *was not any thing made. That which has been made was life in him*

(2) 1:11 Greek *to his own things*

(3) 1:11 *People* is implied in Greek
 (ESV)`;

describe("ESV footnotes → WEBP [^ref_n]", () => {
  it("splits Footnotes section and rewrites markers", () => {
    const { body, footnotes } = splitEsvFootnotes(JOHN_SAMPLE);
    expect(body).not.toContain("Footnotes");
    expect(footnotes.map((f) => f.n)).toEqual([1, 2, 3]);
    const marked = toLocalBibleRefFootnoteMarks(body, footnotes);
    expect(marked).toContain("life,[^ref_1]");
    expect(marked).toContain("own,[^ref_2]");
    expect(marked).toContain("people[^ref_3]");
    expect(formatFootnoteDefinitions(footnotes)).toContain(
      "[^ref_1]: 1:4 Or *was not any thing made.",
    );
  });

  it("strips footnotes for PDF", () => {
    const cleaned = stripFootnotesForPdf(JOHN_SAMPLE);
    expect(cleaned).not.toContain("Footnotes");
    expect(cleaned).not.toMatch(/\(\d+\)/);
    expect(cleaned).toContain("In him was life,");
  });
});

describe("ESV HTML crossrefs", () => {
  it("parses data-passage from verse spans", () => {
    const html = `
<span class="verse" data-ref="45008001"><b class="chapter-num">8 </b>There is therefore now no
<sup class="crossref"><a href="/Rm5.18" title="ch. 5:18" data-passage="Romans 5:18">a</a></sup>
condemnation.</span>
<span class="verse" data-ref="45008036"><b class="verse-num">36 </b>As it is written
<sup class="crossref"><a data-passage="Psalm 44:22" title="Ps. 44:22">b</a></sup></span>`;
    const refs = parseEsvHtmlCrossrefs(html);
    expect(refs.find((r) => r.verse === 1)?.passages).toContain("Romans 5:18");
    expect(refs.find((r) => r.verse === 36)?.passages).toContain("Psalm 44:22");
  });

  it("builds WEBP-style wiki links", () => {
    expect(markdownLinkForPassage("Romans 5:18")).toBe(
      "[Romans 5:18](../Romans/Romans%205.md)",
    );
    expect(markdownLinkForPassage("Psalm 44:22")).toBe(
      "[Psalm 44:22](../Psalm/Psalm%2044.md)",
    );
  });

  it("applies crossrefs after verse supers", () => {
    const md = `**8** <sup>1</sup> There is therefore now no condemnation.
<sup>36</sup> As it is written`;
    const { md: out, definitions } = applyCrossrefsToMarkdown(
      md,
      [
        { verse: 1, passages: ["Romans 5:18"] },
        { verse: 36, passages: ["Psalm 44:22"] },
      ],
      5,
    );
    expect(out).toContain("<sup>1</sup>");
    expect(out).toContain("[^ref_5]");
    expect(out).toContain("[^ref_6]");
    expect(definitions[0]).toContain("Romans 5:18");
    expect(definitions[1]).toContain("Psalm 44:22");
  });
});

describe("formatPassageForMarkdown with refs", () => {
  it("embeds footnote defs for peel", () => {
    const { body, footnotes } = splitEsvFootnotes(JOHN_SAMPLE);
    const md = formatPassageForMarkdown(body, {
      chapter: 1,
      footnotes,
      crossrefs: [{ verse: 4, passages: ["Psalm 36:9"] }],
    });
    const peeled = peelFootnoteDefs(md);
    expect(peeled.body).toContain("**1**");
    expect(peeled.body).toContain("<sup>1</sup>");
    expect(peeled.body).toContain("[^ref_1]");
    expect(peeled.definitions).toContain("[^ref_1]:");
    expect(peeled.definitions).toMatch(/Psalm 36:9/);
  });
});

describe("adjacentChapter nav", () => {
  it("walks Romans 8 previous/next like WEBP", () => {
    expect(adjacentChapter("Romans", 8, -1)).toEqual({
      book: "Romans",
      chapter: 7,
    });
    expect(adjacentChapter("Romans", 8, 1)).toEqual({
      book: "Romans",
      chapter: 9,
    });
  });

  it("crosses book boundaries", () => {
    expect(adjacentChapter("Romans", 1, -1)).toEqual({
      book: "Acts",
      chapter: 28,
    });
    expect(adjacentChapter("Acts", 28, 1)).toEqual({
      book: "Romans",
      chapter: 1,
    });
  });
});
