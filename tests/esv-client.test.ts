import { describe, expect, it, vi } from "vitest";
import { EsvApiError, fetchEsvPassage } from "../src/esv/client";

describe("fetchEsvPassage", () => {
  it("parses canonical and passages", async () => {
    const fetchImpl = vi.fn(async () =>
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
    });
    expect(p.canonical).toBe("John 11:35");
    expect(p.passage).toContain("Jesus wept");
    expect(fetchImpl).toHaveBeenCalled();
    const url = String(fetchImpl.mock.calls[0]?.[0] ?? "");
    const init = (fetchImpl.mock.calls[0]?.[1] ?? {}) as RequestInit;
    expect(url).toContain("q=John");
    expect((init.headers as Record<string, string>).Authorization).toBe("Token test-key");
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
      }),
    ).rejects.toBeInstanceOf(EsvApiError);
  });
});
