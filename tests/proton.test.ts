import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestUrl } from "obsidian";
import { TARGET_LANGS, supportsTarget } from "../src/languages";
import { isBadReply } from "../src/translate-health";
import { autoTranslationReady, translateTexts, translationReady } from "../src/translate";

vi.mock("obsidian", async (original) => ({ ...(await original<object>()), requestUrl: vi.fn() }));

type Tr = Parameters<typeof translateTexts>[2];
interface Body {
  texts: string[];
  target: string;
  related?: boolean;
}
const tr = { provider: "proton", apiKey: "deepl-key", protonKey: "proton-key", target: "ja" } as Tr;
const mock = vi.mocked(requestUrl);
const calls = () => mock.mock.calls.map(([r]) => r as { url: string; headers: Record<string, string>; body: string });
const bodies = () => calls().map((c) => JSON.parse(c.body) as Body);
const reply = (status: number, json: unknown) => ({ status, json, text: JSON.stringify(json) }) as never;
const echo = (r: unknown) => Promise.resolve(reply(200, { translations: (JSON.parse((r as { body: string }).body) as Body).texts.map((x) => ({ text: `>${x}`, source: "en" })) })) as never;

beforeEach(() => {
  mock.mockReset();
  mock.mockImplementation(echo);
  // 送り直すまでの待ち時間を飛ばす
  vi.stubGlobal("window", { setTimeout: (f: () => void) => setTimeout(f, 0) });
});

describe("Proton Translate", () => {
  it("sends Proton's own key, never the one for DeepL or Google", async () => {
    await translateTexts(["a"], "ja", tr);
    expect(calls()[0]?.url).toBe("https://translate-api.proton.me/v1/translate");
    expect(calls()[0]?.headers.Authorization).toBe("Bearer proton-key");
    expect(translationReady({ ...tr, protonKey: "" })).toBe(false);
  });
  it("leaves blank texts out and keeps the order", async () => {
    expect(await translateTexts(["a", " ", "b"], "ja", tr)).toEqual([">a", " ", ">b"]);
    expect(bodies()[0]?.texts).toEqual(["a", "b"]);
    mock.mockClear();
    expect(await translateTexts([" "], "ja", tr)).toEqual([" "]);
    expect(mock).not.toHaveBeenCalled();
  });
  it("keeps articles apart in the background, and one article's texts together", async () => {
    await translateTexts(["a", "b"], "ja", tr);
    await translateTexts(["a", "b"], "ja", tr, true);
    expect(bodies().map((b) => b.related)).toEqual([false, undefined]);
  });
  it("stays under the limits of a request", async () => {
    const texts = [...Array.from({ length: 250 }, (_, i) => `t${i}`), ...Array.from({ length: 5 }, () => "あ".repeat(12_000))];
    expect(await translateTexts(texts, "en", tr)).toEqual(texts.map((x) => `>${x}`));
    for (const c of calls()) {
      expect((JSON.parse(c.body) as Body).texts.length).toBeLessThanOrEqual(128);
      expect(new TextEncoder().encode(c.body).length).toBeLessThan(128 * 1024);
    }
  });
  it("uses Proton's language codes", async () => {
    for (const l of ["fil", "nb", "pt-PT", "pt-BR", "es-419", "zh-Hant", "en-GB"]) await translateTexts(["a"], l, tr);
    expect(bodies().map((b) => b.target)).toEqual(["tl", "no", "pt", "pt-BR", "es", "zh-Hant", "en-GB"]);
    expect(await translateTexts(["groß"], "de-CH", tr)).toEqual([">gross"]);
  });
  it("tries again when Proton is busy, but not when the balance is spent", async () => {
    mock.mockResolvedValueOnce(reply(429, {}));
    expect(await translateTexts(["a"], "ja", tr)).toEqual([">a"]);
    mock.mockReset();
    mock.mockResolvedValue(reply(402, { error: { code: "insufficient_credit", message: "No credit left" } }));
    await expect(translateTexts(["a"], "ja", tr)).rejects.toThrow("Proton 402: No credit left");
    expect(mock).toHaveBeenCalledTimes(1);
    mock.mockReset();
    mock.mockResolvedValue(reply(503, {}));
    await expect(translateTexts(["a"], "ja", tr)).rejects.toThrow("Proton 503");
    expect(mock).toHaveBeenCalledTimes(3);
  });
  it("refuses a reply with texts missing", async () => {
    mock.mockResolvedValue(reply(200, { translations: [] }));
    const e: unknown = await translateTexts(["a"], "ja", tr).catch((x: unknown) => x);
    expect(isBadReply(e)).toBe(true);
  });
  it("knows which languages Proton has", () => {
    expect(TARGET_LANGS.filter((l) => supportsTarget("proton", l)).length).toBeGreaterThan(60);
    expect(autoTranslationReady({ ...tr, target: "yo" })).toBe(false);
    expect(autoTranslationReady({ ...tr, target: "km" })).toBe(true);
  });
});
