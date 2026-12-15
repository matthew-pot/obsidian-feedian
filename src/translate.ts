// 翻訳：DeepL か Google Cloud Translation の公式 API を、利用者自身のキーで使う。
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

/** 翻訳を使える設定になっているか（DeepL・Google はキーが要る。Claude Code は要らない） */
export function translationReady(s: FeedianSettings["translation"]): boolean {
  if (s.provider === "claude" || s.provider === "codex") return true;
  if (s.provider === "gateway") return gatewayReady({ url: s.gatewayUrl, model: s.gatewayModel });
  if (s.provider === "local") return localReady({ url: s.localUrl, model: s.localModel });
  return s.provider !== "none" && !!s.apiKey;
}

const DEEPL_TARGET: Record<string, string> = { en: "EN-US", "es-ES": "ES", "pt-BR": "PT-BR", "zh-Hans": "ZH-HANS", "zh-Hant": "ZH-HANT", fil: "TL", ku: "KMR" };
const GOOGLE_TARGET: Record<string, string> = { "zh-Hans": "zh-CN", "zh-Hant": "zh-TW", "pt-BR": "pt", fil: "tl", nb: "no", "es-419": "es", "es-ES": "es", "de-CH": "de" };

/** 対応する言語が限られる翻訳 API の名前（それ以外は ""） */
export function serviceName(provider: FeedianSettings["translation"]["provider"]): string {
  return provider === "deepl" ? "DeepL" : provider === "google" ? "Google Cloud Translation" : "";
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

/** Google はスイスのドイツ語を区別しないので、ß をスイスの綴りの ss にする（URL はそのまま） */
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
