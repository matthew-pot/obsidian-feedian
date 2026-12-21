// 記事の本文（全文表示・1列表示）の右クリックのメニュー。
// Obsidian は文書の編集欄の外では右クリックのメニューを出さないので、選んだ文字のコピーと翻訳をここで出す。

import { Menu, Modal, Notice, Platform } from "obsidian";
import type FeedianPlugin from "../main";
import { translateTexts } from "../translate";

export interface ArticleToggle {
  /** いま訳文を出しているか */
  translated: boolean;
  /** 訳文と原文を切り替える */
  toggle: () => void;
}

export interface TextMenuOptions {
  /** 右クリックした場所の記事の、訳文と原文の切り替え（記事の外なら null） */
  article?: (target: HTMLElement) => ArticleToggle | null;
}

/** 選んである文字（el の中のものだけ） */
export function selectedText(el: HTMLElement): string {
  const sel = el.win.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return "";
  if (!el.contains(sel.getRangeAt(0).commonAncestorContainer)) return "";
  return sel.toString().trim();
}

/** first から last の終わりまでを選ぶ（記事の題から本文の終わりまで）。選べたら true */
export function selectContents(el: HTMLElement, first: Element | null, last: Element | null): boolean {
  const start = first ?? last;
  const end = last ?? first;
  if (!start || !end) return false;
  const sel = el.win.getSelection();
  if (!sel) return false;
  const range = el.doc.createRange();
  range.setStartBefore(start);
  range.setEndAfter(end);
  sel.removeAllRanges();
  sel.addRange(range);
  return true;
}

/** 右クリックで、選んだ文字のコピーと翻訳、リンクのコピー、記事の翻訳を出す */
export function attachTextMenu(plugin: FeedianPlugin, el: HTMLElement, opts: TextMenuOptions = {}): void {
  // モバイルでは、長押しで文字を選び、OS のメニューでコピーする。ここでメニューを出すと、その選択とメニューを妨げる
  if (Platform.isMobile) return;
  el.addEventListener("contextmenu", (e) => {
    const target = e.target as HTMLElement | null;
    // 入力欄は Obsidian と同じ扱いのままにする
    if (!target || target.closest("input, textarea, select")) return;
    const { t } = plugin.i18n;
    const menu = new Menu();
    let count = 0;
    const text = selectedText(el);
    if (text) {
      menu.addItem((i) => i.setTitle(t("menu.copy")).setIcon("copy").onClick(() => void copyText(text)));
      menu.addItem((i) => i.setTitle(t("menu.translateSelection")).setIcon("languages").onClick(() => new SelectionTranslation(plugin, text).open()));
      count += 2;
    }
    const href = target.closest("a")?.getAttr("href") ?? "";
    if (/^https?:\/\//i.test(href)) {
      menu.addItem((i) => i.setTitle(t("menu.copyLink")).setIcon("link").onClick(() => void copyText(href)));
      count++;
    }
    const article = opts.article?.(target);
    if (article) {
      if (count) menu.addSeparator();
      menu.addItem((i) => i.setTitle(t(article.translated ? "popup.showOriginal" : "popup.translate")).setIcon("languages").onClick(article.toggle));
      count++;
    }
    if (!count) return;
    e.preventDefault();
    e.stopPropagation();
    menu.showAtMouseEvent(e);
  });
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    console.warn("Feedian: copy", e);
  }
}

/** 選んだ部分の訳を出す小さな窓。訳文もコピーできる */
export class SelectionTranslation extends Modal {
  constructor(
    private plugin: FeedianPlugin,
    private text: string,
  ) {
    super(plugin.app);
    this.modalEl.addClass("feedian-selection-translation");
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    this.setTitle(t("popup.translate"));
    const problem = this.plugin.translateProblem();
    if (problem) {
      new Notice(problem);
      this.close();
      return;
    }
    const out = this.contentEl.createDiv({ cls: "feedian-selection-out", text: t("popup.translating") });
    out.addClass("is-waiting");
    this.contentEl.createDiv({ cls: "feedian-selection-src", text: this.text });
    const foot = this.contentEl.createDiv("feedian-selection-foot");
    const copy = foot.createEl("button", { text: t("menu.copy") });
    copy.disabled = true;
    attachTextMenu(this.plugin, this.contentEl);
    const target = this.plugin.translateTarget();
    translateTexts([this.text], target, this.plugin.settings.translation, true)
      .then(([res]) => {
        const result = res?.trim() ?? "";
        out.removeClass("is-waiting");
        out.setText(result);
        copy.disabled = !result;
        copy.onclick = () => void copyText(result);
      })
      .catch((e: unknown) => {
        out.removeClass("is-waiting");
        out.setText(t("notice.translateFailed", { error: e instanceof Error ? e.message : String(e) }));
      });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
