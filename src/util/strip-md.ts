/**
 * Strip Markdown / chapter-note artifacts that must never appear on a PDF slide
 * (e.g. `# Romans 8` duplicated under the slide title).
 */
export function stripMarkdownArtifacts(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/^---\n[\s\S]*?\n---\s*/m, "") // leaked frontmatter
    .replace(/^#+\s+.+$/gm, "") // ATX headings
    .replace(/^---+\s*$/gm, "") // hr rules
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
