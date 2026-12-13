// 全文の取得：フィードに要約しかない記事は、記事のページを取得して本文を抜き出す（Readability）。
// 開いたときに初めて行う（取得の回数を抑えるため）。

import { requestUrl, htmlToMarkdown } from "obsidian";
import { Readability } from "@mozilla/readability";
import { cleanHtml } from "./store";

export async function extractFullText(url: string): Promise<string | null> {
  const res = await requestUrl({ url, throw: false });
  if (res.status >= 400) return null;
  const doc = new DOMParser().parseFromString(res.text, "text/html");
  const base = doc.createElement("base");
  base.setAttribute("href", url);
  doc.head.prepend(base);
  const article = new Readability(doc).parse();
  if (!article?.content) return null;
  const md = htmlToMarkdown(cleanHtml(article.content, url)).trim();
  return md.length > 200 ? md : null;
}
