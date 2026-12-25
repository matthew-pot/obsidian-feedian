// 概要文の代わり：フィードに要約の無い記事は、本文の冒頭の一部を概要文として使う。Obsidian に依存しない。

import { looksGarbled } from "./charset";
import { clip } from "./feeds/parse";
import { plainText } from "./related/similar";

/** 概要文の長さ（フィードの要約と同じ） */
const LENGTH = 300;
/** これより短い段落（著者名、日付、分類など）は、本文の書き出しとみなさない */
const MIN_BLOCK = 40;

/** 文字の量（日本語・中国語・韓国語は1文字を2.5文字分と数える） */
function weight(text: string): number {
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;
  return text.length + cjk * 1.5;
}

/** 段落の Markdown を、飾りのない文字にする。見出し・表・区切り線・コードは本文の書き出しではないので空にする */
function prose(block: string): string {
  const b = block.trim();
  if (/^(#{1,6}\s|\||```|~~~|([-*_]\s*){3,}$)/.test(b)) return "";
  return plainText(b.replace(/^\s*(>\s?)+/gm, "").replace(/^\s*([-*+]|\d+[.)])\s+/gm, ""))
    .replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, "$1")
    .replace(/(\*\*|__|~~|==|`)/g, "")
    .replace(/(^|[^\p{L}\p{N}])[*_](?=\S)|(\S)[*_](?![\p{L}\p{N}])/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** 本文（Markdown）の冒頭を概要文にする。文章らしい段落が無ければ "" */
export function excerptOf(markdown: string): string {
  if (looksGarbled(markdown)) return "";
  let out = "";
  for (const block of markdown.split(/\n\s*\n/)) {
    const text = prose(block);
    if (weight(text) < MIN_BLOCK) continue;
    out = out ? `${out} ${text}` : text;
    if (out.length >= LENGTH) break;
  }
  return clip(out, LENGTH);
}
