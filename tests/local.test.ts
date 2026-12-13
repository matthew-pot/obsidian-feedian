import { describe, expect, it, vi } from "vitest";
const requestUrl = vi.fn<(r: unknown) => Promise<unknown>>();
vi.mock("obsidian", () => ({ Platform: { isDesktopApp: false, isMobile: false }, requestUrl: (r: unknown) => requestUrl(r) }));
import { detectLocalServers, LocalTooSlowError, localTranslate, markLocalSlow, onLocalSlow, parseTranslations, recordLocalSpeed, stripThinking } from "../src/ai";
import { autoTranslationReady, translationReady } from "../src/translate";

type Req = { url: string; method?: string; headers?: Record<string, string>; body?: string };
const reply = (content: string) => ({ status: 200, json: { choices: [{ message: { content } }] } });
const opts = { url: "http://localhost:11434/v1/", model: "qwen3:8b" };

describe("local LLM replies", () => {
  it("removes the thinking part of reasoning models", () => {
    expect(stripThinking("<think>Let me see…</think>\n{\"translations\":[\"a\"]}")).toBe('{"translations":["a"]}');
    // 開きのタグが無く、閉じのタグだけ残る形（考えの途中から返すサーバー）
    expect(stripThinking("hmm…</think>答え")).toBe("答え");
  });
  it("reads an object or a bare array, and rejects the wrong length", () => {
    expect(parseTranslations('{"translations":["こんにちは","世界"]}', 2)).toEqual(["こんにちは", "世界"]);
    expect(parseTranslations('```json\n["a","b"]\n```', 2)).toEqual(["a", "b"]);
    expect(() => parseTranslations('{"translations":["a"]}', 2)).toThrow();
    expect(() => parseTranslations("Sure! Here is the translation.", 1)).toThrow();
  });
});

describe("local LLM translation", () => {
  it("asks for a JSON schema with the exact number of items, at a low temperature", async () => {
    requestUrl.mockReset().mockResolvedValue(reply('{"translations":["一","二"]}'));
    expect(await localTranslate(["one", "two"], "ja", opts)).toEqual(["一", "二"]);
    const req = requestUrl.mock.calls[0]?.[0] as Req;
    expect(req.url).toBe("http://localhost:11434/v1/chat/completions");
    const body = JSON.parse(req.body ?? "{}") as { temperature: number; response_format: { json_schema: { schema: { properties: { translations: { minItems: number; maxItems: number } } } } } };
    expect(body.temperature).toBeLessThanOrEqual(0.3);
    expect(body.response_format.json_schema.schema.properties.translations).toMatchObject({ minItems: 2, maxItems: 2 });
    expect(req.headers?.Authorization).toBeUndefined();
  });
  it("splits the batch and retries when a small model breaks the format", async () => {
    // 2件まとめると数が合わない返事、1件ずつなら平文で返す
    requestUrl.mockReset().mockImplementation((raw) => {
      const body = JSON.parse((raw as Req).body ?? "{}") as { messages: { content: string }[] };
      const input = body.messages[1]?.content ?? "";
      return Promise.resolve(input.startsWith("[") ? reply('{"translations":["only one"]}') : reply(`<think>…</think>${input.toUpperCase()}`));
    });
    expect(await localTranslate(["one", "two"], "ja", opts)).toEqual(["ONE", "TWO"]);
  });
  it("sends again without a schema when the server refuses it", async () => {
    let calls = 0;
    requestUrl.mockReset().mockImplementation((raw) => {
      calls++;
      const body = JSON.parse((raw as Req).body ?? "{}") as { response_format?: unknown };
      return Promise.resolve(body.response_format ? { status: 400, json: { error: "response_format not supported" } } : reply('["a","b"]'));
    });
    expect(await localTranslate(["x", "y"], "ja", { ...opts, url: "http://localhost:8080/v1" })).toEqual(["a", "b"]);
    expect(calls).toBe(2);
  });
  it("sends the key only when one is set, and says when the server is not running", async () => {
    requestUrl.mockReset().mockResolvedValue(reply('{"translations":["a"]}'));
    await localTranslate(["x"], "ja", { ...opts, key: "secret" });
    expect((requestUrl.mock.calls[0]?.[0] as Req).headers?.Authorization).toBe("Bearer secret");
    requestUrl.mockReset().mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(localTranslate(["x"], "ja", opts)).rejects.toThrow(/cannot reach/);
  });
});

describe("finding local servers", () => {
  it("finds the servers that answer with a model list, leaving out embedding models", async () => {
    requestUrl.mockReset().mockImplementation((raw) => {
      const url = (raw as Req).url;
      if (url.startsWith("http://localhost:11434")) return Promise.resolve({ status: 200, json: { data: [{ id: "qwen3:8b" }, { id: "nomic-embed-text" }, { id: "gemma3:12b" }] } });
      // macOS の AirPlay レシーバー（5000 番）は 403 を返す
      if (url.startsWith("http://localhost:5000")) return Promise.resolve({ status: 403, json: null });
      return Promise.reject(new Error("ECONNREFUSED"));
    });
    const found = await detectLocalServers();
    expect(found.map((f) => f.name)).toEqual(["Ollama"]);
    expect(found[0]?.models).toEqual(["gemma3:12b", "qwen3:8b"]);
  });
});

describe("too slow for automatic translation", () => {
  it("judges a model slow after two slow replies, or one that takes over two minutes", () => {
    const seen: { model: string; charsPerSec: number }[] = [];
    onLocalSlow((s) => seen.push(s));
    const url = "http://localhost:9001/v1";
    // 1回目は遅くても、まだ判定しない（モデルの読み込みの時間かもしれない）
    recordLocalSpeed(url, "thinker", 600, 100, 50_000);
    expect(seen).toEqual([]);
    // 短い入力は数えない
    recordLocalSpeed(url, "thinker", 50, 10, 50_000);
    expect(seen).toEqual([]);
    recordLocalSpeed(url, "thinker", 600, 100, 50_000);
    expect(seen).toEqual([{ url, model: "thinker", charsPerSec: 2 }]);
    // 速いモデルは判定しない。速い返事が挟まれば数え直す
    recordLocalSpeed(url, "fast", 600, 600, 10_000);
    recordLocalSpeed(url, "fast", 600, 100, 50_000);
    recordLocalSpeed(url, "fast", 600, 600, 10_000);
    recordLocalSpeed(url, "fast", 600, 100, 50_000);
    expect(seen.map((s) => s.model)).toEqual(["thinker"]);
    recordLocalSpeed(url, "huge", 100, 2000, 130_000);
    expect(seen.map((s) => s.model)).toEqual(["thinker", "huge"]);
  });
  it("stops background translation with a slow model, but still translates the article you opened", async () => {
    const url = "http://localhost:9002/v1";
    markLocalSlow(url, "slow", true);
    // 1件だけのときは平文で頼むので、平文で返す
    requestUrl.mockReset().mockResolvedValue(reply("a"));
    await expect(localTranslate(["x"], "ja", { url, model: "slow" })).rejects.toBeInstanceOf(LocalTooSlowError);
    expect(await localTranslate(["x"], "ja", { url, model: "slow", urgent: true })).toEqual(["a"]);
    markLocalSlow(url, "slow", false);
    expect(await localTranslate(["x"], "ja", { url, model: "slow" })).toEqual(["a"]);
  });
  it("keeps a slow local model for the Translate button only", () => {
    const tr = { provider: "local", localUrl: "http://127.0.0.1:11434/v1/", localModel: "qwen3:4b", localSlow: { url: "http://localhost:11434/v1", model: "qwen3:4b", charsPerSec: 2.6 } } as unknown as Parameters<typeof autoTranslationReady>[0];
    expect(translationReady(tr)).toBe(true);
    expect(autoTranslationReady(tr)).toBe(false);
    expect(autoTranslationReady({ ...tr, localModel: "gemma3:12b" })).toBe(true);
  });
});
