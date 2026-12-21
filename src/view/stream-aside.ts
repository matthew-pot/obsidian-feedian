// 1列モードの右の欄：読んでいる記事についての「AI に聞く」と関連ノート。記事を送っても画面に残り、中身だけが読んでいる記事に合わせて変わる。
// 列を移ると記事の流れ（ArticleStream）は作り直されるが、この欄はリーダーが持ち、付け替えて使い続ける（書きかけの質問を残すため）。
// 幅が足りないときは styles.css で隠す。隠れているあいだは何も調べない。

import { Component } from "obsidian";
import type FeedianPlugin from "../main";
import type { ArticleMeta } from "../types";
import { AskPanel } from "./ask-panel";
import { RelatedList, type RelatedListOptions } from "./related-list";
import { attachTextMenu } from "./text-menu";

/** 記事を送っているあいだ、関連ノートを調べ始めるまで待つ時間（ミリ秒） */
const RELATED_WAIT = 200;

export class StreamAside {
  readonly el: HTMLElement;
  private titleEl: HTMLElement;
  private ask: AskPanel;
  private related: RelatedList;
  private component = new Component();
  private path = "";

  constructor(
    private plugin: FeedianPlugin,
    opts: RelatedListOptions,
  ) {
    this.component.load();
    this.el = createDiv({ cls: "feedian-article-aside feedian-stream-aside", attr: { role: "complementary" } });
    // どの記事について聞くのかが分かるように、記事の題を出す
    this.titleEl = this.el.createDiv("feedian-stream-aside-title");
    this.ask = new AskPanel(plugin, this.component);
    this.related = new RelatedList(plugin, opts);
    this.el.append(this.ask.el, this.related.el);
    // 答えの文字を選んでコピーできるように
    attachTextMenu(plugin, this.el);
  }

  /** 読んでいる記事に合わせる。同じ記事なら題だけを直す（あとから訳題が付くことがある）。記事が無ければ隠す */
  show(meta: ArticleMeta | undefined): void {
    this.el.toggle(!!meta);
    if (!meta || !this.visible()) {
      this.related.stop();
      this.path = "";
      return;
    }
    const title = this.plugin.displayTitle(meta);
    if (this.titleEl.getText() !== title) {
      this.titleEl.setText(title);
      this.titleEl.setAttr("title", title);
    }
    if (meta.path === this.path) return;
    const first = !this.path;
    this.path = meta.path;
    this.ask.setArticle(meta.path);
    this.related.setArticle(meta.path, first ? 0 : RELATED_WAIT);
  }

  /** 画面に出ているか（幅が足りないと隠れる） */
  visible(): boolean {
    return this.el.offsetWidth > 0;
  }

  /** 「AI に聞く」の欄に移る。欄が出ていなければ false */
  focusAsk(): boolean {
    if (!this.path || !this.visible()) return false;
    this.ask.focus();
    return true;
  }

  hasFocus(): boolean {
    return this.el.contains(this.el.doc.activeElement);
  }

  destroy(): void {
    this.related.stop();
    this.component.unload();
    this.el.remove();
  }
}
