import { describe, expect, it, vi } from "vitest";
import { EsvApiError, fetchEsvPassage } from "../src/esv/client";

describe("fetchEsvPassage", () => {
  it("parses canonical, passages, and footnotes; requests footnote params", async () => {
    const passage = `[1] In him was life,(1) and the life was the light of men.

Footnotes

(1) 1:4 Or *was not any thing made. That which has been made was life in him*
`;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/passage/html/")) {
        return new Response(
          JSON.stringify({
            canonical: "John 1",
            passages: [
              `<span class="verse" data-ref="43001004"><b class="verse-num">4 </b>life<sup class="crossref"><a data-passage="Psalm 36:9" title="Ps. 36:9">a</a></sup></span>`,
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          canonical: "John 1",
          passages: [passage],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    const p = await fetchEsvPassage({
      apiKey: "test-key",
      query: "John 1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      poetryFidelity: false,
    });
    expect(p.canonical).toBe("John 1");
    expect(p.passage).toContain("life,(1)");
    expect(p.passage).not.toContain("Footnotes");
    expect(p.footnotes).toEqual([
      {
        n: 1,
        text: "1:4 Or *was not any thing made. That which has been made was life in him*",
      },
    ]);
    expect(p.crossrefs.length).toBeGreaterThan(0);
    expect(p.crossrefs[0]!.passages).toContain("Psalm 36:9");

    const textUrl = String(fetchImpl.mock.calls[0]?.[0] ?? "");
    expect(textUrl).toContain("include-footnotes=true");
    expect(textUrl).toContain("include-footnote-body=true");
    const init = (fetchImpl.mock.calls[0]?.[1] ?? {}) as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Token test-key",
    );
  });

  it("omits crossrefs cleanly when HTML fails", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/passage/html/")) {
        return new Response("nope", { status: 500 });
      }
      return new Response(
        JSON.stringify({
          canonical: "John 11:35",
          passages: ["[35] Jesus wept.\n"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    const p = await fetchEsvPassage({
      apiKey: "test-key",
      query: "John 11:35",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(p.passage).toContain("Jesus wept");
    expect(p.footnotes).toEqual([]);
    expect(p.crossrefs).toEqual([]);
  });

  it("throws on 401", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("nope", { status: 401 }),
    );
    await expect(
      fetchEsvPassage({
        apiKey: "bad",
        query: "John 1:1",
        fetchImpl: fetchImpl as unknown as typeof fetch,
        fetchHtml: false,
      }),
    ).rejects.toBeInstanceOf(EsvApiError);
  });

  it("fetches text and HTML endpoints in parallel", async () => {
    let releaseText!: () => void;
    const textGate = new Promise<void>((resolve) => {
      releaseText = resolve;
    });
    let htmlStartedBeforeTextResolved = false;
    let textResolved = false;

    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/passage/html/")) {
        htmlStartedBeforeTextResolved = !textResolved;
        releaseText();
        return new Response(
          JSON.stringify({
            canonical: "John 11:35",
            passages: [
              `<span class="verse" data-ref="43011035"><b class="verse-num">35 </b>Jesus wept.</span>`,
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      await textGate;
      textResolved = true;
      return new Response(
        JSON.stringify({
          canonical: "John 11:35",
          passages: ["[35] Jesus wept.\n"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const p = await fetchEsvPassage({
      apiKey: "test-key",
      query: "John 11:35",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      timeoutMs: 1000,
    });
    expect(htmlStartedBeforeTextResolved).toBe(true);
    expect(p.passage).toContain("Jesus wept");
  });

  it("skips HTML request when fetchHtml is false", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            canonical: "John 11:35",
            passages: ["[35] Jesus wept.\n"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    const p = await fetchEsvPassage({
      apiKey: "test-key",
      query: "John 11:35",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      fetchHtml: false,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("/passage/text/");
    expect(p.crossrefs).toEqual([]);
  });

  it("times out hung requests with EsvApiError", async () => {
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        }),
    );
    await expect(
      fetchEsvPassage({
        apiKey: "test-key",
        query: "John 11:35",
        fetchImpl: fetchImpl as unknown as typeof fetch,
        fetchHtml: false,
        timeoutMs: 25,
      }),
    ).rejects.toThrow(/timed out/i);
  });
});
