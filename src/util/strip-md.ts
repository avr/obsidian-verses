/**
 * Strip Markdown / chapter-note artifacts that must never appear on a PDF slide
 * (e.g. `# Romans 8`, bold chapter numbers, nav after HR).
 */
export function stripMarkdownArtifacts(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/^---\n[\s\S]*?\n---\s*/m, "") // leaked frontmatter
    .replace(/^#+\s+.+$/gm, "") // ATX headings
    .replace(/^\*\*[^*]+\*\*\s*$/gm, "") // standalone bold titles
    .replace(/^---+\s*$/gm, "") // hr rules
    .replace(/^- \[[^\]]+\]\([^)]+\)\s*$/gm, "") // prev/next nav links
    .replace(/\n{3,}/g, "\n\n")
    // Keep leading spaces: they are the poetry indent of the first line
    // (`    [16] …` on a verse-range slide). Trim blank lines and the tail.
    .replace(/^\n+/, "")
    .replace(/\s+$/, "");
}
