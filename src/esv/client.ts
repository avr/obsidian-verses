export interface EsvPassage {
  query: string;
  canonical: string;
  passage: string;
  fetchedAt: number;
}

export interface EsvFetchOptions {
  apiKey: string;
  query: string;
  fetchImpl?: typeof fetch;
}

const ESV_ENDPOINT = "https://api.esv.org/v3/passage/text/";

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

  const url = new URL(ESV_ENDPOINT);
  url.searchParams.set("q", q);
  url.searchParams.set("include-passage-references", "false");
  url.searchParams.set("include-verse-numbers", "true");
  url.searchParams.set("include-first-verse-numbers", "true");
  url.searchParams.set("include-footnotes", "false");
  url.searchParams.set("include-footnote-body", "false");
  url.searchParams.set("include-headings", "false");
  url.searchParams.set("include-short-copyright", "false");
  url.searchParams.set("include-copyright", "false");
  url.searchParams.set("include-selahs", "true");
  url.searchParams.set("indent-using", "space");
  // No paragraph first-line indent (was causing MD/PDF “huge gutter”).
  url.searchParams.set("indent-paragraphs", "0");
  url.searchParams.set("indent-poetry", "true");
  // Modest poetry indent; we still cap levels when rendering.
  url.searchParams.set("indent-poetry-lines", "4");
  url.searchParams.set("indent-declares", "8");
  url.searchParams.set("indent-psalm-doxology", "8");
  url.searchParams.set("line-length", "0");

  const fetchImpl = opts.fetchImpl ?? fetch;
  const res = await fetchImpl(url.toString(), {
    method: "GET",
    headers: {
      Authorization: `Token ${opts.apiKey.trim()}`,
      Accept: "application/json",
    },
  });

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

  const passage = data.passages?.[0]?.replace(/\s+$/u, "") ?? "";
  const canonical = (data.canonical ?? q).trim();
  if (!passage) {
    throw new EsvApiError(
      data.detail ?? `No passage returned for “${q}”. Check the reference.`,
      res.status,
      text.slice(0, 400),
    );
  }

  return {
    query: q,
    canonical,
    passage: passage.trim(),
    fetchedAt: Date.now(),
  };
}
