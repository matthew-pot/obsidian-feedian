// 翻訳：DeepL・Google Cloud Translation・Proton Translate の公式 API を、利用者自身のキーで使う。
// または AI を使う（ai.ts）：利用者の端末の Claude Code か Codex、利用者が決めた API ゲートウェイ（OpenAI 互換）、
// または端末で動くローカル LLM（Ollama・LM Studio など。記事は端末の外に出ない）。

import { requestUrl } from "obsidian";
import type { FeedianSettings } from "./types";
import { supportsTarget } from "./languages";
import { claudeTranslate, codexTranslate, gatewayTranslate, gatewayReady, localReady, localTranslate } from "./ai";

/** ローカル LLM を、遅すぎるとして自動翻訳から外しているか（いま選んでいるサーバーとモデルについて） */
export function localTooSlow(s: FeedianSettings["translation"]): boolean {
  const norm = (u: string) => u.trim().replace(/\/+$/, "").replace("//127.0.0.1", "//localhost").toLowerCase();
  return s.provider === "local" && !!s.localSlow && norm(s.localSlow.url) === norm(s.localUrl) && s.localSlow.model === s.localModel.trim();
}

/** 自動翻訳（裏のタイトル・開いたときの全文）に使えるか。手動の翻訳は translationReady で決める */
export function autoTranslationReady(s: FeedianSettings["translation"]): boolean {
  return translationReady(s) && !localTooSlow(s) && supportsTarget(s.provider, s.target);
}

/** 翻訳を使える設定になっているか（DeepL・Google・Proton はキーが要る。Claude Code は要らない） */
export function translationReady(s: FeedianSettings["translation"]): boolean {
  if (s.provider === "claude" || s.provider === "codex") return true;
  if (s.provider === "gateway") return gatewayReady({ url: s.gatewayUrl, model: s.gatewayModel });
  if (s.provider === "local") return localReady({ url: s.localUrl, model: s.localModel });
  if (s.provider === "proton") return !!s.protonKey;
  return s.provider !== "none" && !!s.apiKey;
}

const DEEPL_TARGET: Record<string, string> = { en: "EN-US", "es-ES": "ES", "pt-BR": "PT-BR", "zh-Hans": "ZH-HANS", "zh-Hant": "ZH-HANT", fil: "TL", ku: "KMR" };
const GOOGLE_TARGET: Record<string, string> = { "zh-Hans": "zh-CN", "zh-Hant": "zh-TW", "pt-BR": "pt", fil: "tl", nb: "no", "es-419": "es", "es-ES": "es", "de-CH": "de" };

/** 対応する言語が限られる翻訳 API の名前（それ以外は ""） */
export function serviceName(provider: FeedianSettings["translation"]["provider"]): string {
  return provider === "deepl" ? "DeepL" : provider === "google" ? "Google Cloud Translation" : provider === "proton" ? "Proton Translate" : "";
}

/** urgent：利用者が待っている翻訳（開いた記事）。Claude Code では裏の翻訳より先に、細かく分けて並べて訳す */
export async function translateTexts(texts: string[], target: string, settings: FeedianSettings["translation"], urgent = false): Promise<string[]> {
  if (!translationReady(settings)) throw new Error("no-key");
  if (settings.provider === "claude")
    return claudeTranslate(texts, target, { path: settings.claudePath, model: settings.claudeModel, effort: settings.claudeEffort, urgent });
  if (settings.provider === "codex") return codexTranslate(texts, target, { path: settings.codexPath, model: settings.codexModel, urgent });
  if (settings.provider === "gateway")
    return gatewayTranslate(texts, target, { url: settings.gatewayUrl, key: settings.gatewayKey, model: settings.gatewayModel, urgent });
  if (settings.provider === "local") return localTranslate(texts, target, { url: settings.localUrl, model: settings.localModel, key: settings.localKey, urgent });
  if (settings.provider === "proton") return proton(texts, target, settings.protonKey, urgent);
  const out: string[] = [];
  for (let i = 0; i < texts.length; i += 40) {
    const chunk = texts.slice(i, i + 40);
    out.push(...(settings.provider === "deepl" ? await deepl(chunk, target, settings.apiKey) : await google(chunk, target, settings.apiKey)));
  }
  return out;
}

async function deepl(texts: string[], target: string, key: string): Promise<string[]> {
  const host = key.trim().endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const res = await requestUrl({
    url: `${host}/v2/translate`,
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: texts, target_lang: DEEPL_TARGET[target] ?? target.toUpperCase() }),
    throw: false,
  });
  if (res.status !== 200) throw new Error(`DeepL ${res.status}`);
  const data = res.json as { translations?: { text: string }[] };
  return (data.translations ?? []).map((t) => t.text);
}

async function google(texts: string[], target: string, key: string): Promise<string[]> {
  const res = await requestUrl({
    url: `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key.trim())}`,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: texts, target: GOOGLE_TARGET[target] ?? target, format: "text" }),
    throw: false,
  });
  if (res.status !== 200) throw new Error(`Google ${res.status}`);
  const data = res.json as { data?: { translations?: { translatedText: string }[] } };
  const out = (data.data?.translations ?? []).map((t) => t.translatedText);
  return target === "de-CH" ? out.map(swissSpelling) : out;
}

const PROTON_URL = "https://translate-api.proton.me/v1/translate";
const PROTON_TARGET: Record<string, string> = { "pt-PT": "pt", fil: "tl", nb: "no", "es-419": "es", "es-ES": "es", "de-CH": "de" };
/** 1回に送れるのは 128 件・合わせて 128 KB まで。余裕を持って分ける */
const PROTON_MAX_TEXTS = 100;
const PROTON_MAX_BYTES = 100_000;
/** 混み合っているときなど（429・500・503）に、送り直すまでの時間（失敗した分は課金されない） */
const PROTON_WAITS = [1_000, 3_000];

/**
 * Proton Translate（developer.proton.me/translate-api/reference/translate）。
 * urgent は1つの記事の文章なので、互いを文脈として訳す。裏の翻訳は別々の記事が混ざるので、1つずつ切り離して訳す（related: false）
 */
async function proton(texts: string[], target: string, key: string, urgent: boolean): Promise<string[]> {
  const out = [...texts];
  const batches: number[][] = [];
  let bytes = 0;
  texts.forEach((text, i) => {
    // 空の要約などは送らず、そのまま返す
    if (!text.trim()) return;
    const size = new TextEncoder().encode(JSON.stringify(text)).length;
    const last = batches[batches.length - 1];
    if (last && last.length < PROTON_MAX_TEXTS && bytes + size <= PROTON_MAX_BYTES) {
      last.push(i);
      bytes += size;
    } else {
      batches.push([i]);
      bytes = size;
    }
  });
  for (const batch of batches) {
    const done = await protonRequest({ texts: batch.map((i) => texts[i] ?? ""), target: PROTON_TARGET[target] ?? target, ...(urgent ? {} : { related: false }) }, key);
    if (done.length !== batch.length) throw new Error("Proton: unexpected reply");
    batch.forEach((i, k) => (out[i] = target === "de-CH" ? swissSpelling(done[k] ?? "") : (done[k] ?? "")));
  }
  return out;
}

async function protonRequest(body: Record<string, unknown>, key: string): Promise<string[]> {
  for (let tries = 0; ; tries++) {
    const res = await requestUrl({
      url: PROTON_URL,
      method: "POST",
      headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      throw: false,
    });
    if (res.status === 200) return ((res.json as { translations?: { text: string }[] }).translations ?? []).map((t) => t.text);
    const wait = PROTON_WAITS[tries];
    if (wait === undefined || ![429, 500, 503].includes(res.status)) throw new Error(`Proton ${res.status}${protonReason(res.text)}`);
    await new Promise((r) => window.setTimeout(r, wait));
  }
}

/** エラーの理由（残高が無い、プランに API が含まれないなど） */
function protonReason(text: string): string {
  try {
    const message = (JSON.parse(text) as { error?: { message?: string } }).error?.message;
    return message ? `: ${message.slice(0, 160)}` : "";
  } catch {
    return "";
  }
}

/** Google と Proton はスイスのドイツ語を区別しないので、ß をスイスの綴りの ss にする（URL はそのまま） */
export function swissSpelling(text: string): string {
  return text.replace(/https?:\/\/[^\s)]+|ß/g, (m) => (m === "ß" ? "ss" : m));
}

/** Markdown の本文を段落ごとに訳す。コードブロックと画像だけの行は訳さない。 */
export async function translateMarkdown(md: string, target: string, settings: FeedianSettings["translation"], urgent = false): Promise<string> {
  const blocks = md.split(/\n{2,}/);
  const idx: number[] = [];
  const texts: string[] = [];
  blocks.forEach((b, i) => {
    const t = b.trim();
    if (!t || t.startsWith("```") || /^!\[[^\]]*\]\([^)]*\)$/.test(t)) return;
    idx.push(i);
    texts.push(b);
  });
  const tr = await translateTexts(texts, target, settings, urgent);
  const out = [...blocks];
  idx.forEach((bi, k) => (out[bi] = tr[k] ?? blocks[bi] ?? ""));
  return out.join("\n\n");
}
