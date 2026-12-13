import { describe, expect, it, vi } from "vitest";
const requestUrl = vi.fn<(r: unknown) => Promise<unknown>>();
vi.mock("obsidian", () => ({ Platform: { isDesktopApp: false, isMobile: false }, requestUrl: (r: unknown) => requestUrl(r) }));
import { gatewayTranslate, gatewayFindSources, gatewayReady, parseSources, codexTranslate } from "../src/ai";

const reply = (content: unknown, status = 200) => ({ status, json: { choices: [{ message: { content } }] } });

describe("API gateway", () => {
  it("needs a URL and a model", () => {
    expect(gatewayReady({ url: "", model: "m" })).toBe(false);
    expect(gatewayReady({ url: "https://openrouter.ai/api/v1", model: "" })).toBe(false);
    expect(gatewayReady({ url: "http://localhost:11434/v1", model: "llama3" })).toBe(true);
  });
  it("translates through /chat/completions with the key", async () => {
    requestUrl.mockReset().mockImplementation((raw) => {
      const r = raw as { body: string };
      const texts = JSON.parse((JSON.parse(r.body) as { messages: { content: string }[] }).messages[1]?.content ?? "[]") as string[];
      return Promise.resolve(reply(JSON.stringify(texts.map((t) => `<${t}>`))));
    });
    const out = await gatewayTranslate(["a", "b"], "ja", { url: "https://gw.example/v1/", key: "k", model: "m" });
    expect(out).toEqual(["<a>", "<b>"]);
    const req = requestUrl.mock.calls[0]?.[0] as { url: string; headers: Record<string, string>; body: string };
    expect(req.url).toBe("https://gw.example/v1/chat/completions");
    expect(req.headers.Authorization).toBe("Bearer k");
    expect(JSON.parse(req.body)).not.toHaveProperty("web_search_options");
  });
  it("sends no key when none is set, and reads content parts", async () => {
    requestUrl.mockReset().mockResolvedValue(reply([{ type: "text", text: '["x"]' }]));
    expect(await gatewayTranslate(["a"], "ja", { url: "http://localhost:11434/v1", key: "", model: "llama3" })).toEqual(["x"]);
    expect((requestUrl.mock.calls[0]?.[0] as { headers: Record<string, string> }).headers.Authorization).toBeUndefined();
  });
  it("reports the gateway's error", async () => {
    requestUrl.mockReset().mockResolvedValue({ status: 401, json: { error: { message: "bad key" } } });
    await expect(gatewayTranslate(["a"], "ja", { url: "https://gw.example/v1", key: "x", model: "m" })).rejects.toThrow(/401: bad key/);
  });
  it("asks for web search only when turned on", async () => {
    requestUrl.mockReset().mockResolvedValue(reply('[{"site":"https://ex.com","feed":null,"youtube":null,"name":"Ex","why":"w"}]'));
    const found = await gatewayFindSources("q", ["ja"], ["JP"], { url: "https://gw.example/v1", key: "", model: "m", webSearch: true });
    expect(found[0]?.site).toBe("https://ex.com");
    expect(JSON.parse((requestUrl.mock.calls[0]?.[0] as { body: string }).body)).toHaveProperty("web_search_options");
  });
});

describe("sources and Codex", () => {
  it("reads sources with nulls and a code fence", () => {
    const s = parseSources('```json\n[{"site":null,"feed":"https://ex.com/feed","youtube":null,"name":"Ex","why":null}]\n```');
    expect(s).toEqual([{ site: "", feed: "https://ex.com/feed", youtube: "", name: "Ex", why: "" }]);
  });
  it("Codex is unavailable on mobile", async () => {
    await expect(codexTranslate(["x"], "ja", { path: "", model: "" })).rejects.toThrow(/desktop/);
  });
});
