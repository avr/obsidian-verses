import { parseEsvHtmlCrossrefs, type EsvCrossref } from "./crossrefs";
import { splitEsvFootnotes, type EsvFootnote } from "./footnotes";
import {
  parseEsvHtmlToLines,
  shapedLinesToPassage,
} from "./poetry-html";
import type { FormattedLine } from "../util/passage-format";

export interface EsvPassage {
  query: string;
  canonical: string;
  /** Passage body without the Footnotes section; may still contain `(n)` markers. */
  passage: string;
  footnotes: EsvFootnote[];
  /** From HTML endpoint when available; empty if omitted. */
  crossrefs: EsvCrossref[];
  /**
   * When poetry fidelity is on and HTML parsed, shaped line/indent structure.
   * Absent for text-approx mode or cache hits without shaped half-line indents.
   */
  shapedLines?: FormattedLine[];
  fetchedAt: number;
}

export interface EsvFetchOptions {
  apiKey: string;
  query: string;
  fetchImpl?: typeof fetch;
  /** When false, skip HTML (tests or PDF-only without poetry fidelity). Default true. */
  fetchHtml?: boolean;
  /**
   * Parse HTML `line` / `indent line` into shapedLines and prefer that body.
   * Default false — text-endpoint space approximation.
   */
  poetryFidelity?: boolean;
  /** Per-request timeout in ms. Default 15000; pass 0 to disable. */
  timeoutMs?: number;
}

const ESV_TEXT = "https://api.esv.org/v3/passage/text/";
const ESV_HTML = "https://api.esv.org/v3/passage/html/";
const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

export class EsvApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = "EsvApiError";
  }
}

export async function fetchEsvPassage(opts: EsvFetchOptions): Promise<EsvPassage> {
  const q = opts.query.trim();
  if (!q) throw new EsvApiError("Reference is empty.");

  const url = new URL(ESV_TEXT);
  url.searchParams.set("q", q);
  url.searchParams.set("include-passage-references", "false");
  url.searchParams.set("include-verse-numbers", "true");
  url.searchParams.set("include-first-verse-numbers", "true");
  url.searchParams.set("include-footnotes", "true");
  url.searchParams.set("include-footnote-body", "true");
  url.searchParams.set("include-headings", "false");
  url.searchParams.set("include-short-copyright", "false");
  url.searchParams.set("include-copyright", "false");
  url.searchParams.set("include-selahs", "true");
  url.searchParams.set("indent-using", "space");
  url.searchParams.set("indent-paragraphs", "0");
  url.searchParams.set("indent-poetry", "true");
  url.searchParams.set("indent-poetry-lines", "4");
  url.searchParams.set("indent-declares", "8");
  url.searchParams.set("indent-psalm-doxology", "8");
  url.searchParams.set("line-length", "0");

  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

  const textPromise = fetchTextPassage({
    apiKey: opts.apiKey,
    query: q,
    url: url.toString(),
    fetchImpl,
    timeoutMs,
  });

  const htmlPromise =
    opts.fetchHtml !== false
      ? fetchHtmlQuietly({
          apiKey: opts.apiKey,
          query: q,
          fetchImpl,
          includeCrossrefs: true,
          includeSubheadings: opts.poetryFidelity === true,
          timeoutMs,
        })
      : Promise.resolve(null);

  const [{ canonical, body, footnotes }, html] = await Promise.all([
    textPromise,
    htmlPromise,
  ]);

  let crossrefs: EsvCrossref[] = [];
  let shapedLines: FormattedLine[] | undefined;
  let passage = body;

  if (html) {
    crossrefs = parseEsvHtmlCrossrefs(html);
    if (opts.poetryFidelity) {
      const lines = parseEsvHtmlToLines(html);
      const hasPoetry = lines.some((l) => l.indent > 0) || looksLikePoetryBlock(html);
      if (lines.length && hasPoetry) {
        shapedLines = lines;
        passage = shapedLinesToPassage(lines);
      }
    }
  }

  return {
    query: q,
    canonical,
    passage,
    footnotes,
    crossrefs,
    shapedLines,
    fetchedAt: Date.now(),
  };
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  if (!(timeoutMs > 0) || typeof AbortController === "undefined") {
    return fetchImpl(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      throw new EsvApiError(
        "ESV API request timed out. Check your connection and try again.",
      );
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextPassage(opts: {
  apiKey: string;
  query: string;
  url: string;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<{ canonical: string; body: string; footnotes: EsvFootnote[] }> {
  const res = await fetchWithTimeout(
    opts.fetchImpl,
    opts.url,
    {
      method: "GET",
      headers: {
        Authorization: `Token ${opts.apiKey.trim()}`,
        Accept: "application/json",
      },
    },
    opts.timeoutMs,
  );

  const text = await res.text();
  if (!res.ok) {
    throw new EsvApiError(
      res.status === 401
        ? "ESV API rejected the key (401). Set the key in plugin settings."
        : `ESV API error (${res.status}).`,
      res.status,
      text.slice(0, 400),
    );
  }

  let data: { canonical?: string; passages?: string[]; detail?: string };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    throw new EsvApiError("ESV API returned non-JSON.", res.status, text.slice(0, 200));
  }

  const rawPassage = data.passages?.[0]?.replace(/\s+$/u, "") ?? "";
  const canonical = (data.canonical ?? opts.query).trim();
  if (!rawPassage) {
    throw new EsvApiError(
      data.detail ?? `No passage returned for “${opts.query}”. Check the reference.`,
      res.status,
      text.slice(0, 400),
    );
  }

  const { body, footnotes } = splitEsvFootnotes(rawPassage.trim());
  return { canonical, body, footnotes };
}

function looksLikePoetryBlock(html: string): boolean {
  return (
    /\bblock-indent\b/i.test(html) ||
    /\bbegin-line-group\b/i.test(html) ||
    /\bclass="[^"]*\bline\b/i.test(html)
  );
}

async function fetchHtmlQuietly(opts: {
  apiKey: string;
  query: string;
  fetchImpl: typeof fetch;
  includeCrossrefs: boolean;
  includeSubheadings: boolean;
  timeoutMs: number;
}): Promise<string | null> {
  try {
    const url = new URL(ESV_HTML);
    url.searchParams.set("q", opts.query);
    url.searchParams.set("include-passage-references", "false");
    url.searchParams.set("include-verse-numbers", "true");
    url.searchParams.set("include-first-verse-numbers", "true");
    url.searchParams.set("include-footnotes", "false");
    url.searchParams.set("include-footnote-body", "false");
    url.searchParams.set("include-headings", "false");
    url.searchParams.set("include-short-copyright", "false");
    url.searchParams.set("include-copyright", "false");
    url.searchParams.set("include-audio-link", "false");
    url.searchParams.set(
      "include-crossrefs",
      opts.includeCrossrefs ? "true" : "false",
    );
    url.searchParams.set("include-chapter-numbers", "false");
    url.searchParams.set("include-book-titles", "false");
    // Psalm titles / speakers help poetry chapters when fidelity is on.
    url.searchParams.set(
      "include-subheadings",
      opts.includeSubheadings ? "true" : "false",
    );

    const res = await fetchWithTimeout(
      opts.fetchImpl,
      url.toString(),
      {
        method: "GET",
        headers: {
          Authorization: `Token ${opts.apiKey.trim()}`,
          Accept: "application/json",
        },
      },
      opts.timeoutMs,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { passages?: string[] };
    return data.passages?.[0] ?? null;
  } catch {
    return null;
  }
}
