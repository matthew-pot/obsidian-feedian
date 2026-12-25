// 全文の取得：フィードに要約しかない記事は、記事のページを取得して本文を抜き出す（Readability）。
// 開いたときに初めて行う（取得の回数を抑えるため）。

import { requestUrl, htmlToMarkdown } from "obsidian";
import { Readability } from "@mozilla/readability";
import { cleanHtml } from "./store";
import { responseText } from "./charset";

export async function extractFullText(url: string): Promise<string | null> {
  const res = await requestUrl({ url, throw: false });
  return res.status >= 400 ? null : fullTextOf(responseText(res), url);
}

/** 記事のページの HTML から本文を抜き出す（Markdown）。本文らしいものが無ければ null */
export function fullTextOf(html: string, url: string): string | null {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // 相対リンクを記事の URL から解決させる。ページ自身の <base> より先に置く
  doc.head.prepend(doc.head.createEl("base", { attr: { href: url } }));
  const article = new Readability(doc).parse();
  if (!article?.content) return null;
  const md = htmlToMarkdown(cleanHtml(article.content, url)).trim();
  return md.length > 200 ? md : null;
}

/** 抜粋の終わりによく付く「続きを読む」の類い（13言語の主なもの）と、省略の印 */
const MORE = /(read (the )?(full|more|rest)|continue reading|keep reading|full (story|article)|続きを読む|続きは|全文を読む|더 ?보기|기사 ?전문|阅读全文|閱讀全文|查看全文|leer m[aá]s|seguir leyendo|leia mais|continue lendo|lire la suite|weiterlesen|mehr lesen|leggi (tutto|di più)|continua a leggere|baca selengkapnya|اقرأ المزيد|और पढ़ें|\[(…|\.\.\.)\]|…|\.\.\.)\s*\)?\s*$/i;

/**
 * フィードの本文が抜粋らしいか。フィードには、記事ごとに全文と抜粋が混ざることがある（The Verge など）ので、
 * フィード単位ではなく記事ごとに見る。短い（日本語などは1文字を2.5文字分と数えて1500文字未満）か、「続きを読む」で終わるもの
 */
export function looksPartial(markdown: string): boolean {
  const text = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;
  const weight = text.length - cjk + cjk * 2.5;
  return weight < 1500 || MORE.test(text.slice(-120));
}
