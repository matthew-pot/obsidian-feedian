// リーダーの画面：分野ごとの列にカードを並べる。画面の幅に入るだけ並べ、残りはスライダーで見る。
// キー操作（Feedly と同じ。一覧は shortcuts.ts、? で画面に出す）：O/Enter 開く、V 元記事、J/K 次・前、N/P 選択の上下、
// S 保存、M 既読、X 既読にして隠す、Shift+A 全部既読、Shift+J/K 次・前の列（フィード）、G に続けて移動、Ctrl/Cmd+K 移動先を選ぶ、
// / AI に聞く、# 関心のタグ、T 翻訳、[ ] と Shift+←/→ でスライド、矢印で移動、Home/End。
// 列の見出しの拡大ボタンで、その分野だけを画面いっぱいのグリッドで表示する（Esc か縮小ボタンで戻る）。

import { LANG_NAMES } from "../languages";
import { regionName } from "../catalog/regions";
import { formatDateTime, timeAgo } from "./time";
import { ItemView, Menu, Notice, Platform, Scope, WorkspaceLeaf, setIcon, debounce } from "obsidian";
import { placeTip } from "./tip";
import type FeedianPlugin from "../main";
import type { ArticleMeta, Subscription } from "../types";
import { conceptLabel, VOCAB, TERM_INDEX, normalizeTerm, topField, type ContentLang } from "../catalog/vocab";
import { ArticleModal } from "./article-modal";
import { GoToModal, ShortcutsModal, type GoToItem } from "./shortcuts";
import { canHoldFeeds, columnLabel, columnsOf, groupLabel, makeColumnMatcher, makeNoteMatcher, NOTE_PREFIX, scoreNoteMatches, TAG_PREFIX, type NoteMatch } from "./columns";
import type { NoteSpec } from "../related/service";
import { moveItem } from "./ranked-list";
import { runBusy } from "./busy";
import { ArticleStream } from "./stream";
import { streamNeighbor } from "./stream-list";
import { StreamAside } from "./stream-aside";
import { clampOffset, columnsFor, offsetToShow, placeColumn } from "./window";

export const VIEW_TYPE = "feedian-reader";
const PER_COLUMN = 80;
/** スライダーを動かさずに押し続けて、列の並べ替えに変わるまでの時間（ミリ秒） */
const SLIDER_HOLD = 500;
/** スライダーを押したあと、これだけ動いたら引いたとみなす（px）。これより小さい動きは手ぶれ */
const SLIDER_SLOP = 8;
/** フィードのバーの「»」のドロップダウンの key */
const MORE_KEY = "\u0000more";
/** フィードのバーのドロップダウンの1行（"sep" は区切り線） */
type PopRow = { icon: (box: HTMLElement) => void; text: string; count?: number; checked?: boolean; pick: () => void; /** 右クリックのメニュー */ menu?: (e: MouseEvent) => void; /** フィードの項目なら、その購読と、開いているフォルダ（ドラッグで移せる） */ feed?: { sub: Subscription; folder: string }; /** 列の項目なら、その列（ドラッグで並べ替えられる） */ column?: { key: string; label: string } } | "sep";
/** フィードだけを見る列の key の頭 */
const FEED_KEY = "feed:";
/** 保存した記事だけを見るときの feedOnly（購読の id と重ならない） */
const SAVED_VIEW = "\u0000saved";
/** カードの表示の「全フィード」で、全記事を並べる1つの格子の key */
const ALL_KEY = "\u0000all";
/** 「全フィード」の格子に並べる記事の数 */
const ALL_LIMIT = 300;
/** G を押してから次のキーを待つ時間（ミリ秒） */
const G_WAIT = 1500;
/** ドラッグで運ぶフィードの印。独自の型なので、ノートなど Feedian の外に落としても何も起きない */
const FEED_MIME = "application/x-feedian-feed";

export interface Column {
  key: string;
  /** 見出しに出す名前（利用者が付けた名前があればそれ） */
  label: string;
  /** もとの名前（利用者が名前を変えても、フィードを探すときなどはこちら） */
  base: string;
  /** 利用者が足した列か */
  custom?: boolean;
  /** フィードのバーで選んだ一つのフィードの列か */
  feed?: boolean;
  /** カードの表示の「全フィード」：全フィードの記事を混ぜた格子か */
  all?: boolean;
  /** ノートの列：起点のノートのパス */
  note?: string;
  /** タグの列：タグ名（# なし） */
  tag?: string;
  /** ノートの列の条件（タグとその意味）。null は Vault をまだ読み込んでいない */
  spec?: NoteSpec | null;
  /** ノートの列：記事ごとの当てはまり（カードに理由を出す） */
  hits?: Map<string, NoteMatch>;
  items: ArticleMeta[];
}

/** 記事のポップアップで移る方向 */
export type GridDir = "up" | "down" | "left" | "right";

export class ReaderView extends ItemView {
  private sel = { c: 0, i: 0 };
  private off = 0;
  /** ノートの列のために Vault を読み込んでいる */
  private nearLoading = false;
  /** 拡大表示している列の key。null なら通常の列表示 */
  private expanded: string | null = null;
  /** フィードのバーで選んだフィード（購読の id）。その記事だけを1列で見せる */
  private feedOnly: string | null = null;
  /** ふだんの列の順（フィードのバーのフォルダを同じ順に並べる） */
  private normalOrder: string[] = [];
  /** 種類で隠した列も含めた、ふだんの列の順（並べ替えで隠れた列の位置を崩さないため） */
  private allKeys: string[] = [];
  /** 開いているフィードのバーのドロップダウン */
  private pop: { key: string; el: HTMLElement; anchor: HTMLElement; off: () => void } | null = null;
  private width = 0;
  private columns: Column[] = [];
  /** ドラッグ中の列の鍵 */
  private dragKey: string | null = null;
  /** 「»」のメニューの中で列を並べ替えたので、描き直したあとに開き直して結果を見せる */
  private reopenMore = false;
  /** フィードのバーのメニューからドラッグしているフィード（購読の id）と、つかんだ列、すでに入っている列 */
  private dragFeed: { id: string; from: string; has: string[] } | null = null;
  /** コピーしたフィード（購読の id）。フォルダの右クリックで貼り付ける */
  private copied: string | null = null;
  private modal: ArticleModal | null = null;
  /** 関心のタグの欄で入力中の文字（確定前に描き直しても消さない） */
  private tagDraft: string | null = null;
  /**
   * フォーカスのあるタグの札の位置。キーボードで札を動かすと、購読の反映で欄が何度か描き直されるので、そのたびにここへ戻す。
   * 利用者がほかへフォーカスを移したら（札が描き直しで消えたのではなく）null にする
   */
  private tagFocus: number | null = null;
  /** タグの例の並び順（開くたびに変え、描き直しでは変えない） */
  private readonly exampleSeed = Math.floor(Math.random() * 0x7fffffff);
  private resizeObserver: ResizeObserver | null = null;
  private trackEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  /** 細長いカードにマウスを重ねたときに出す、概要文の吹き出し */
  private tipEl: HTMLElement | null = null;
  /** 出ている（またはこれから出す）吹き出しの記事と、中身を差し替える処理 */
  private tipPath = "";
  private tipFill: (() => void) | null = null;
  /** キーで選んでいるカードの吹き出しを出す関数 */
  private focusTip: (() => void) | null = null;
  private tipTimer = 0;
  private tipWin: Window = window;
  /** カードが一定時間見えていたかを調べる（開かなかった記事の「慣れ」に使う） */
  private seenObserver: IntersectionObserver | null = null;
  private seenTimers = new Map<Element, number>();
  /** 1列モードの記事の流れ（描き直しても、同じ並びのあいだは作り直さない） */
  private stream: ArticleStream | null = null;
  /** 1列モードの右の欄（列を移っても使い続ける） */
  private streamAside: StreamAside | null = null;
  /** 1列モードの「列ごと」で読んでいる列 */
  private streamCol: string | null = null;
  /** 分野ごとの列の数（「全フィード」の格子にしていても、ふだんの列の数を見出しに出す） */
  private columnCount = 0;
  /** G を押した時刻（G に続くキーで移動する。0 は待っていない） */
  private gAt = 0;

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: FeedianPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE;
  }
  getDisplayText(): string {
    return "Feedian";
  }
  getIcon(): string {
    return "rss";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("feedian-root");
    this.contentEl.setAttr("tabindex", "0");
    // キーは Obsidian の Scope で受ける。Obsidian はキーを window で先に受け取り、ホットキー（⌘K など）に当たると
    // 画面の要素まで届けないため。この画面が選ばれているあいだ、この Scope がホットキーより先に呼ばれる。
    // 処理したキーだけ false を返す（Obsidian が preventDefault する）。それ以外は Obsidian のホットキーへ回る
    this.scope = new Scope(this.app.scope);
    this.scope.register(null, null, (e) => (this.onKey(e) ? false : undefined));
    this.registerDomEvent(this.contentEl, "paste", (e) => this.onPaste(e));
    this.registerEvent(this.plugin.store.on("changed", this.scheduleRender));
    // 概要文（またはその訳）があとから届いたら、出ている吹き出しの中身だけを替える
    this.registerEvent(
      this.plugin.store.on("summary", (path) => {
        if (path === this.tipPath) this.tipFill?.();
      }),
    );
    this.registerEvent(this.plugin.rank.on("ranked", () => this.onRanked()));
    this.resizeObserver = new ResizeObserver(() => {
      const w = this.contentEl.clientWidth;
      if (Math.abs(w - this.width) > 4) {
        this.width = w;
        this.render();
      }
    });
    this.resizeObserver.observe(this.contentEl);
    this.width = this.contentEl.clientWidth;
    this.render();
  }

  async onClose(): Promise<void> {
    this.closePop();
    this.hideTip();
    this.stopSeen();
    this.resizeObserver?.disconnect();
    this.modal?.close();
    this.dropStream();
    this.dropAside();
  }

  private scheduleRender = debounce(() => this.render(), 250, true);

  // ---- データ ----

  buildColumns(): Column[] {
    const { t } = this.plugin.i18n;
    const settings = this.plugin.settings;
    const subs = new Map(settings.subscriptions.map((s) => [s.id, s]));
    // 隠した記事（X）は、どの列にも出さない
    const articles = this.plugin.store.all().filter((a) => !a.hidden);
    // 保存した記事だけを見る（Feedly の「あとで読む」。購読をやめたフィードの記事も）
    if (this.feedOnly === SAVED_VIEW) {
      const key = FEED_KEY + SAVED_VIEW;
      this.expanded = key;
      const label = t("view.savedArticles");
      return [{ key, label, base: label, custom: false, feed: true, items: this.sortItems(articles.filter((a) => a.saved)) }];
    }
    // フィードのバーで選んだフィードだけを見る
    const only = this.feedOnly ? subs.get(this.feedOnly) : undefined;
    if (this.feedOnly && !only) this.feedOnly = null;
    if (only) {
      const key = FEED_KEY + only.id;
      this.expanded = key;
      const name = this.plugin.feedName(only);
      return [{ key, label: name, base: only.title || name, custom: false, feed: true, items: this.sortItems(articles.filter((a) => a.subId === only.id)) }];
    }
    if (this.expanded?.startsWith(FEED_KEY)) this.expanded = null;
    const custom = settings.customColumns;
    // ノートの列：Vault を読み込み終えるまでは空にしておき、終わったら描き直す
    const related = this.plugin.related;
    let waiting = false;
    // ノートの列・タグの列は分類ではなく見方なので、記事をジャンルの列から取らない（両方に出す）
    const isLens = (k: string) => k.startsWith(NOTE_PREFIX) || k.startsWith(TAG_PREFIX);
    const match = makeColumnMatcher(custom.filter((k) => !isLens(k)));
    let total = 0;
    const noteRules = custom
      .filter(isLens)
      .map((k) => {
        const spec = k.startsWith(NOTE_PREFIX) ? related.noteSpec(k.slice(NOTE_PREFIX.length)) : related.tagSpec(k.slice(TAG_PREFIX.length));
        if (!spec) waiting = true;
        return { k, spec, test: spec ? makeNoteMatcher(spec.senses) : null, hits: new Map<string, NoteMatch>() };
      });
    const sources = new Map(settings.subscriptions.map((s) => [s.id, { tags: this.plugin.feedTags(s), kind: s.kind }]));
    const groups = new Map<string, ArticleMeta[]>();
    // 足した列は、記事がなくても出す（何が入るかを見せる）
    for (const k of custom) groups.set(k, []);
    const media = settings.mediaFilter;
    for (const a of articles) {
      const sub = subs.get(a.subId);
      // 購読をやめたフィードの記事は出さない（保存した記事は保管庫に残っている）。「その他」の列が残らないように
      if (!sub) continue;
      // テキストだけ・動画だけを見せるとき（フィードの種類で分ける）
      if (media !== "all" && (sub.kind === "video") !== (media === "video")) continue;
      const src = sources.get(a.subId);
      total++;
      // 利用者が移したフィードの記事は、話題の列に取らせず、移した先の列に入れる
      const g = (src && custom.length && sub.movedFrom === undefined ? match(a, src) : null) ?? sub.group ?? "";
      const arr = groups.get(g) ?? [];
      arr.push(a);
      groups.set(g, arr);
      // 利用者がほかの列にも入れたフィードは、その列にも出す
      for (const k of sub.also ?? []) {
        if (k === g) continue;
        const more = groups.get(k);
        if (more) more.push(a);
        else groups.set(k, [a]);
      }
      if (src)
        for (const r of noteRules) {
          const m = r.test?.(a, src);
          if (!m) continue;
          r.hits.set(a.path, m);
          groups.get(r.k)?.push(a);
        }
    }
    // 広い話題で当たった記事ほど点を低くする（情報量）
    for (const r of noteRules) scoreNoteMatches(r.hits, total);
    // 購読中で記事がまだない列も出す
    for (const s of settings.subscriptions) for (const k of columnsOf(s)) if (!groups.has(k)) groups.set(k, []);
    const order = settings.columnOrder;
    const keys = [...groups.keys()].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      // 足した列は、足した順に前へ
      const ca = custom.indexOf(a);
      const cb = custom.indexOf(b);
      if (ca >= 0 || cb >= 0) return (ca < 0 ? 999 : ca) - (cb < 0 ? 999 : cb);
      if (!a) return 1;
      if (!b) return -1;
      return (groups.get(b)!.length - groups.get(a)!.length) || a.localeCompare(b);
    });
    if (waiting && !this.nearLoading) {
      this.nearLoading = true;
      void related.ensure().then(() => {
        this.nearLoading = false;
        this.render();
      });
    }
    this.allKeys = keys;
    const ui = this.plugin.uiContentLang;
    // 種類で絞っているときは、記事の無い列を隠す
    const shown = media === "all" ? keys : keys.filter((k) => groups.get(k)!.length);
    this.columnCount = shown.length;
    // カードの表示の「全フィード」：分野で分けず、全記事を1つの格子に（2つの列にある記事は1つだけ）
    if (this.cardAll()) {
      this.expanded = ALL_KEY;
      const seen = new Set<string>();
      const mixed: ArticleMeta[] = [];
      for (const k of shown)
        for (const a of groups.get(k)!)
          if (!seen.has(a.path)) {
            seen.add(a.path);
            mixed.push(a);
          }
      const label = t("stream.all");
      return [{ key: ALL_KEY, label, base: label, all: true, items: this.sortItems(mixed).slice(0, ALL_LIMIT) }];
    }
    if (this.expanded === ALL_KEY) this.expanded = null;
    return shown.map((k) => {
      const rule = noteRules.find((r) => r.k === k);
      const items = groups.get(k)!;
      const base = k && custom.includes(k) ? columnLabel(k, ui, t("columns.video")) : groupLabel(k, ui, { other: t("view.otherGroup"), video: t("columns.video") });
      return {
        key: k,
        label: this.plugin.columnName(k, base),
        base,
        custom: custom.includes(k),
        ...(rule ? { ...(k.startsWith(NOTE_PREFIX) ? { note: k.slice(NOTE_PREFIX.length) } : { tag: k.slice(TAG_PREFIX.length) }), spec: rule.spec, hits: rule.hits } : {}),
        items: (rule ? this.sortNote(items, rule.hits) : this.sortItems(items)).slice(0, PER_COLUMN),
      };
    });
  }

  /** 列の見出しをドラッグして、列を並べ替える。離した位置（列の左半分か右半分か）の前か後ろに入れる */
  private makeDraggable(sec: HTMLElement, head: HTMLElement, key: string): void {
    head.draggable = true;
    head.setAttr("title", this.plugin.i18n.t("view.dragColumn"));
    head.addEventListener("dragstart", (e) => {
      this.dragKey = key;
      this.dragFeed = null;
      e.dataTransfer?.setData("text/plain", key);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      sec.addClass("is-dragging");
    });
    head.addEventListener("dragend", () => {
      this.dragKey = null;
      sec.removeClass("is-dragging");
      this.trackEl.querySelectorAll(".is-drop-before, .is-drop-after").forEach((el) => el.removeClasses(["is-drop-before", "is-drop-after"]));
    });
    const side = (e: DragEvent) => {
      const r = sec.getBoundingClientRect();
      return e.clientX < r.left + r.width / 2 ? "before" : "after";
    };
    sec.addEventListener("dragover", (e) => {
      if (this.dragKey === null || this.dragKey === key) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      const s = side(e);
      sec.toggleClass("is-drop-before", s === "before");
      sec.toggleClass("is-drop-after", s === "after");
    });
    sec.addEventListener("dragleave", (e) => {
      if (!sec.contains(e.relatedTarget as Node | null)) sec.removeClasses(["is-drop-before", "is-drop-after"]);
    });
    sec.addEventListener("drop", (e) => {
      const from = this.dragKey;
      if (from === null || from === key) return;
      e.preventDefault();
      this.dragKey = null;
      void this.plugin.setColumnOrder(placeColumn(this.allKeys, from, key, side(e) === "after"));
    });
  }

  /** 新着順か、おすすめ順（計算がまだのものは新着順で後ろに） */
  /** ノートの列：おすすめ順なら当てはまるタグの意味が多く重い順（同じならおすすめ順）、新着順なら新しい順 */
  private sortNote(items: ArticleMeta[], hits: Map<string, NoteMatch>): ArticleMeta[] {
    if (this.plugin.settings.sortOrder !== "personal") return this.sortItems(items);
    const score = (a: ArticleMeta) => hits.get(a.path)?.score ?? 0;
    const rest = new Map(this.sortItems([...items]).map((a, i) => [a.path, i]));
    return items.sort((a, b) => score(b) - score(a) || (rest.get(a.path) ?? 0) - (rest.get(b.path) ?? 0));
  }

  private sortItems(items: ArticleMeta[]): ArticleMeta[] {
    const byTime = (a: ArticleMeta, b: ArticleMeta) => b.published - a.published;
    if (this.plugin.settings.sortOrder !== "personal" || !this.plugin.rank.hasRanks) return items.sort(byTime);
    // 計算のあとに届いた記事（順位なし）は、新しい順で先頭に置く
    const r = (a: ArticleMeta) => this.plugin.rank.rankOf(a.path) ?? -1;
    return items.sort((a, b) => r(a) - r(b) || byTime(a, b));
  }

  /** 並べ直した直後は、選択を列の先頭に戻す（読んでいる途中なら動かさない） */
  private onRanked(): void {
    if (this.plugin.settings.sortOrder !== "personal") return;
    if (!this.modal) this.sel = { c: this.sel.c, i: 0 };
    this.render();
    if (!this.modal) this.contentEl.querySelectorAll(".feedian-column-list").forEach((l) => l.scrollTo({ top: 0 }));
  }

  /** 幅に並べられる列の数。スマートフォンでは「最低限表示する列の数」を使わない（同期した設定で、読めないほど細くなるため） */
  private slots(): number {
    return columnsFor(this.width, Platform.isPhone ? 0 : this.plugin.settings.minColumns);
  }

  private visible(): number {
    return Math.min(this.slots(), this.places() || 1);
  }

  private maxOff(): number {
    return Math.max(0, this.places() - this.visible());
  }

  /** 自分で選ぶための空の列を、右端に置いているか（初めての人に。幅が余っていなくても出す） */
  private hasFree(): boolean {
    return this.plugin.settings.freeColumn && this.columns.length > 0 && this.expanded === null && !this.isStream();
  }

  /** 横に並ぶ場所の数。空の列も1つに数える */
  private places(): number {
    return this.columns.length + (this.hasFree() ? 1 : 0);
  }

  // ---- 描画 ----

  render(): void {
    const { t } = this.plugin.i18n;
    const selPath = this.columns[this.sel.c]?.items[this.sel.i]?.path;
    const selKey = this.columns[this.sel.c]?.key;
    this.columns = this.buildColumns();
    // 選択を同じ記事に保つ。ノートの列とジャンルの列の両方にある記事は、選んでいた列のほうを優先する
    if (selPath) {
      const at = (c: number) => this.columns[c]?.items.findIndex((a) => a.path === selPath) ?? -1;
      const same = this.columns.findIndex((col) => col.key === selKey);
      if (same >= 0 && at(same) >= 0) this.sel = { c: same, i: at(same) };
      else {
        const c = this.columns.findIndex((_, k) => at(k) >= 0);
        if (c >= 0) this.sel = { c, i: at(c) };
      }
    }
    const ex = this.expanded === null ? -1 : this.columns.findIndex((col) => col.key === this.expanded);
    if (ex < 0) this.expanded = null;
    else if (this.sel.c !== ex) this.sel = { c: ex, i: 0 };
    this.clampSel();
    const v = this.visible();
    this.off = Math.min(this.off, this.maxOff());

    const root = this.contentEl;
    const hadFocus = root.contains(activeDocument.activeElement);
    const onSlider = this.isOnSlider();
    // 入力中に描き直しても、タグの欄のフォーカスとカーソルを保つ
    const typing = activeDocument.activeElement?.hasClass("feedian-tags-input") ? (activeDocument.activeElement as HTMLInputElement) : null;
    const caret = typing ? [typing.selectionStart, typing.selectionEnd] : null;
    this.hideTip();
    this.stopSeen();
    this.closePop();
    // 1列モードの記事の流れは残す（読んでいる位置と、描いた本文を保つ）。ほかは作り直す
    const keep = this.isStream() && this.columns.length ? this.stream : null;
    if (!keep) this.dropStream();
    if (!this.isStream()) this.dropAside();
    if (keep) {
      for (const ch of Array.from(root.children)) if (ch !== keep.el) ch.remove();
    } else root.empty();
    const compact = this.plugin.settings.cardStyle === "compact";
    root.toggleClass("feedian-compact", compact);

    const head = root.createDiv("feedian-head");
    const left = head.createDiv("feedian-head-left");
    left.createSpan({ cls: "feedian-brand", text: "Feedian" });
    const unread = this.plugin.store.all().filter((a) => !a.read).length;
    left.createSpan({ cls: "feedian-status", text: t("view.status", { columns: this.cardAll() ? this.columnCount : this.columns.length, unread }) });
    const personal = this.plugin.settings.sortOrder === "personal";
    const sortBtn = left.createEl("button", {
      cls: "feedian-sort",
      text: personal ? t("view.sortPersonal") : t("view.sortTime"),
      attr: { "aria-label": personal ? t("view.toSortTime") : t("view.toSortPersonal") },
    });
    setIcon(sortBtn.createSpan({ cls: "feedian-sort-icon", prepend: true }), personal ? "sparkles" : "clock");
    sortBtn.onclick = () => void this.plugin.setSortOrder(personal ? "time" : "personal");
    // 読む言語と国・地域（タグと並ぶ大事な入力なので、いつも見えるところに置く）
    const s = this.plugin.settings;
    const ui = this.plugin.i18n.lang;
    const langText = s.languages.map((l) => LANG_NAMES[l] ?? l).join("・");
    const regionText = s.regions.length ? s.regions.map((r) => regionName(r, ui)).join("・") : t("view.noRegions");
    const localeBtn = left.createEl("button", {
      cls: "feedian-sort feedian-locale" + (s.regions.length ? "" : " is-missing"),
      attr: { "aria-label": t("view.locale") },
    });
    setIcon(localeBtn.createSpan({ cls: "feedian-sort-icon" }), "globe");
    localeBtn.createSpan({ cls: "feedian-locale-text", text: `${langText} ｜ ${regionText}` });
    localeBtn.onclick = () => this.plugin.openLocale();
    const tagInput = this.renderTags(left);
    const right = head.createDiv("feedian-head-right");
    const total = this.places();
    if (ex < 0 && total > v) {
      right.createSpan({ cls: "feedian-status", text: t("view.range", { from: this.off + 1, to: this.off + v, total }) });
    }
    // ふだんはフィードのバーの右端に置く。バーを出さないときだけ、ここに置く
    const withBar = this.plugin.settings.showFeedBar && this.plugin.settings.subscriptions.length > 0;
    if (!withBar) this.renderMediaSwitch(right);
    const streaming = this.isStream();
    const streamBtn = right.createEl("button", {
      cls: "clickable-icon feedian-stream-toggle" + (streaming ? " is-active" : ""),
      attr: { "aria-label": streaming ? t("view.streamOff") : t("view.streamOn"), "aria-pressed": String(streaming) },
    });
    setIcon(streamBtn, streaming ? "columns-3" : "scroll-text");
    streamBtn.onclick = () => void this.plugin.setReadingMode(streaming ? "columns" : "stream");
    const style = right.createEl("button", {
      cls: "clickable-icon",
      attr: { "aria-label": compact ? t("view.cardLarge") : t("view.cardCompact") },
    });
    setIcon(style, compact ? "layout-grid" : "list");
    // 1列モードではカードを使わないので、カードの見た目の切り替えは隠す
    if (streaming) style.hide();
    style.onclick = () => void this.plugin.toggleCardStyle();
    const refresh = right.createEl("button", { cls: "clickable-icon", attr: { "aria-label": t("view.refresh") } });
    setIcon(refresh, "refresh-cw");
    refresh.onclick = () => void this.plugin.refreshAll(true);
    const addCol = right.createEl("button", { cls: "feedian-sort feedian-add-column", attr: { "aria-label": t("view.addColumn") } });
    // 列の形のアイコンに「＋」を重ねて、「列を足す」と分かるようにする
    setIcon(addCol.createSpan({ cls: "feedian-sort-icon feedian-add-column-icon" }), "columns-3");
    addCol.createSpan({ cls: "feedian-add-column-text", text: t("view.addColumn") });
    addCol.onclick = () => this.plugin.openColumns();
    const add = right.createEl("button", { cls: "clickable-icon", attr: { "aria-label": t("view.addFeed") } });
    setIcon(add, "plus");
    add.onclick = () => this.plugin.openAddFeed();
    const gear = right.createEl("button", { cls: "clickable-icon", attr: { "aria-label": t("view.settings") } });
    setIcon(gear, "settings");
    gear.onclick = () => this.plugin.openSettings();
    // 1段に収まらなければ2段に分ける（言語や文字の大きさで長さが変わるので、幅の数字ではなく、はみ出したかで決める）
    head.toggleClass("is-narrow", left.scrollWidth > left.clientWidth + 1);
    if (this.plugin.settings.showFeedBar && this.plugin.settings.subscriptions.length) this.renderFeedBar(root);

    if (this.columns.length === 0) {
      const media = this.plugin.settings.mediaFilter;
      root.createDiv({ cls: "feedian-empty", text: media !== "all" && this.plugin.settings.subscriptions.length ? t(media === "video" ? "view.mediaNoVideo" : "view.mediaNoText") : t("view.empty") });
      if (typing) {
        tagInput.focus();
        tagInput.setSelectionRange(caret?.[0] ?? null, caret?.[1] ?? null);
      }
      return;
    }

    if (streaming) {
      this.renderStream(root, keep);
      const foot = root.createDiv("feedian-hints is-stream");
      const hint = (keys: string[], label: string) => {
        const h = foot.createSpan("feedian-hint");
        keys.forEach((k) => h.createEl("kbd", { text: k }));
        h.createSpan({ text: label });
      };
      hint(["↑", "↓"], t("stream.hint.scroll"));
      hint(["J", "K"], t("stream.hint.move"));
      if (!this.feedOnly) hint(["←", "→"], t(this.plugin.settings.streamScope === "column" ? "stream.hint.column" : "stream.byColumn"));
      hint(["O"], t("stream.hint.popup"));
      hint(["V"], t("view.hint.original"));
      hint(["S"], t("view.hint.save"));
      hint(["+", "−"], t("view.hint.rate"));
      hint(["T"], t("view.hint.translate"));
      hint(["/"], t("view.hint.ask"));
      hint(["#"], t("view.hint.tags"));
      if (typing) {
        tagInput.focus();
        tagInput.setSelectionRange(caret?.[0] ?? null, caret?.[1] ?? null);
        // 押したボタン（「列ごと」など）が描き直しで消えても、キーが届くように1列の部分に戻す
        // 右の欄（質問の入力など）にいるときは、そのまま
      } else if (!this.streamAside?.hasFocus() && (hadFocus || (!keep && !this.modal))) this.stream?.focus();
      return;
    }

    // 拡大表示中：列の地図はタブになり、押した分野を拡大する
    if (ex >= 0 && this.columns.length > 1) {
      const bar = root.createDiv("feedian-slider is-tabs");
      const map = bar.createDiv({ cls: "feedian-slider-map", attr: { role: "tablist" } });
      this.columns.forEach((col, c) => {
        const tab = map.createEl("button", { cls: "feedian-slider-seg", text: col.label, attr: { role: "tab", "aria-selected": String(c === ex) } });
        if (c === ex) tab.addClass("is-visible", "is-active");
        tab.addEventListener("click", () => this.expand(col.key));
        this.acceptFeed(tab, col.key, col.label);
        this.dragFolder(tab, col.key, col.label);
      });
    }
    // スライダー：全列の地図と、見えている範囲の窓
    else if (total > v) {
      const bar = root.createDiv({
        cls: "feedian-slider is-window",
        attr: {
          role: "slider",
          tabindex: "0",
          "aria-label": t("view.sliderLabel"),
          title: t("view.sliderTip"),
          "aria-valuemin": "1",
          "aria-valuemax": String(this.maxOff() + 1),
          "aria-valuenow": String(this.off + 1),
          "aria-valuetext": t("view.range", { from: this.off + 1, to: this.off + v, total }),
        },
      });
      const map = bar.createDiv("feedian-slider-map");
      this.columns.forEach((col, c) => {
        const seg = map.createDiv({ cls: "feedian-slider-seg", text: col.label, attr: { "data-col": String(c) } });
        if (c >= this.off && c < this.off + v) seg.addClass("is-visible");
        this.acceptFeed(seg, col.key, col.label);
      });
      if (total > this.columns.length) {
        const c = this.columns.length;
        const seg = map.createDiv({ cls: "feedian-slider-seg", text: `+ ${t("view.addColumn")}`, attr: { "data-col": String(c) } });
        if (c < this.off + v) seg.addClass("is-visible");
      }
      const win = bar.createDiv("feedian-slider-window");
      win.setCssProps({ "--feedian-win-left": `${(this.off / total) * 100}%`, "--feedian-win-width": `${(v / total) * 100}%` });
      // 窓の両端の矢印：押すと1列ずらす。その先に列が無い側には出さない。窓が細ければ、名前を隠さないよう外側に置く
      win.toggleClass("is-tight", (this.width * v) / total < 110);
      const arrow = (d: 1 | -1) => {
        const el = win.createSpan({
          cls: `feedian-slider-arrow ${d < 0 ? "is-prev" : "is-next"}`,
          attr: { "aria-label": t(d < 0 ? "view.prevColumn" : "view.nextColumn") },
        });
        setIcon(el, d < 0 ? "chevron-left" : "chevron-right");
        el.addEventListener("click", () => this.slide(d));
      };
      if (this.off > 0) arrow(-1);
      if (this.off < this.maxOff()) arrow(1);
      bar.addEventListener("pointerdown", (e) => this.onSliderDown(e, bar));
    }

    // 「全フィード」と「列ごと」の切り替え（1列モードと同じ形。フィードだけ・保存した記事だけを見ているときは出さない）
    if (!this.feedOnly) {
      const bar = root.createDiv("feedian-stream-bar feedian-card-bar");
      this.renderScope(bar, this.plugin.settings.cardScope, (v) => void this.plugin.setCardScope(v));
    }
    const stage = root.createDiv("feedian-stage");
    this.bodyEl = stage.createDiv("feedian-columns-viewport");
    this.trackEl = this.bodyEl.createDiv("feedian-track");
    if (ex >= 0) {
      this.trackEl.addClass("is-expanded");
      this.trackEl.setCssProps({ "--feedian-visible": "1", "--feedian-offset": "0" });
      const exCol = this.columns[ex];
      if (exCol) this.renderColumn(exCol, ex, v);
    } else {
      // 列が表示できる数より少なければ、右端に「列を追加」の空き枠を置く（自分で列を足せることが分かるように）
      const slots = this.slots();
      const room = this.columns.length > 0 && this.columns.length < slots;
      const spare = room || this.hasFree();
      this.trackEl.setCssProps({ "--feedian-visible": String(room ? this.columns.length + 1 : v), "--feedian-offset": String(this.off) });
      this.columns.forEach((col, c) => this.renderColumn(col, c, v));
      if (spare) {
        const slot = this.trackEl.createEl("section", { cls: "feedian-column feedian-column-spare" });
        const add = slot.createEl("button", { cls: "feedian-column-spare-btn", attr: { "aria-label": t("view.addColumn") } });
        setIcon(add.createSpan({ cls: "feedian-column-spare-icon" }), "plus");
        add.createSpan({ cls: "feedian-column-spare-title", text: t("view.addColumn") });
        add.createSpan({ cls: "feedian-column-spare-text", text: t("view.freeColumn") });
        add.addEventListener("click", () => this.plugin.openColumns());
        // 隠れているあいだは、Tab キーで移れないようにする
        const hidden = this.columns.length >= this.off + v && !room;
        if (hidden) {
          slot.setAttr("aria-hidden", "true");
          add.tabIndex = -1;
        }
        // 幅が余って出ている枠は外せない（場所が空いているだけなので）
        if (!room) {
          const close = slot.createEl("button", { cls: "clickable-icon feedian-column-spare-close", attr: { "aria-label": t("view.removeColumn") } });
          if (hidden) close.tabIndex = -1;
          setIcon(close, "x");
          close.addEventListener("click", () => void this.plugin.closeFreeColumn());
        }
      }
      // 画面の左右の余白の矢印（カードには重ねない）：その先に隠れた列がある側にだけ出す。位置が変わらないので、続けて押せる
      const side = (d: 1 | -1) => {
        const b = stage.createEl("button", {
          cls: `feedian-side-arrow ${d < 0 ? "is-prev" : "is-next"}`,
          attr: { "aria-label": t(d < 0 ? "view.prevColumn" : "view.nextColumn") },
        });
        b.tabIndex = -1;
        setIcon(b, d < 0 ? "chevron-left" : "chevron-right");
        b.addEventListener("click", () => this.slide(d));
      };
      if (this.off > 0) side(-1);
      if (this.off < this.maxOff()) side(1);
    }

    const foot = root.createDiv("feedian-hints");
    const hint = (keys: string[], label: string) => {
      const h = foot.createSpan("feedian-hint");
      keys.forEach((k) => h.createEl("kbd", { text: k }));
      h.createSpan({ text: label });
    };
    hint(["↑", "↓", "←", "→"], t("view.hint.move"));
    hint(["O"], t("view.hint.open"));
    hint(["V"], t("view.hint.original"));
    hint(["S"], t("view.hint.save"));
    hint(["M"], t("view.hint.read"));
    hint(["+", "−"], t("view.hint.rate"));
    hint(["T"], t("view.hint.translate"));
    if (this.expanded === ALL_KEY) {
      // 「全フィード」の格子には縮める先が無い
    } else if (ex >= 0) {
      if (this.columns.length > 1) hint(["[", "]"], t("view.hint.switchGenre"));
      hint(["Esc"], t("view.hint.collapse"));
    } else if (total > v) hint(["[", "]"], t("view.hint.slide"));

    hint(["/"], t("view.hint.ask"));
    hint(["#"], t("view.hint.tags"));

    if (typing) {
      tagInput.focus();
      tagInput.setSelectionRange(caret?.[0] ?? null, caret?.[1] ?? null);
      this.focusSelected(false);
    } else if (onSlider && this.focusSlider()) {
      this.focusSelected(false);
    } else if (hadFocus || !this.modal) this.focusSelected(hadFocus);
    this.watchSeen();
  }

  /** 画面に 1.5 秒以上、6 割以上見えたカードを「目にした」と数える */
  private watchSeen(): void {
    const win = this.contentEl.win;
    // 別ウィンドウに移したときも、そのウィンドウの画面で判定する
    const IO = (win as Window & { IntersectionObserver?: typeof IntersectionObserver }).IntersectionObserver ?? IntersectionObserver;
    this.seenObserver = new IO(
      (entries: IntersectionObserverEntry[]) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) {
            if (this.seenTimers.has(el)) continue;
            this.seenTimers.set(
              el,
              win.setTimeout(() => {
                this.seenTimers.delete(el);
                const a = this.columns[Number(el.dataset.col)]?.items[Number(el.dataset.idx)];
                if (a && !this.modal) this.plugin.rank.impression(a.path);
              }, 1500),
            );
          } else {
            const id = this.seenTimers.get(el);
            if (id !== undefined) win.clearTimeout(id);
            this.seenTimers.delete(el);
          }
        }
      },
      { threshold: 0.6 },
    );
    this.contentEl.querySelectorAll(".feedian-card").forEach((c) => this.seenObserver!.observe(c));
  }

  private stopSeen(): void {
    this.seenObserver?.disconnect();
    this.seenObserver = null;
    for (const id of this.seenTimers.values()) this.contentEl.win.clearTimeout(id);
    this.seenTimers.clear();
  }

  private renderColumn(col: Column, c: number, v: number): void {
    const { t } = this.plugin.i18n;
    const isEx = this.expanded === col.key;
    const hidden = !isEx && (c < this.off || c >= this.off + v);
    const sec = this.trackEl.createEl("section", { cls: "feedian-column" + (isEx ? " is-expanded" : "") });
    if (hidden) sec.setAttr("aria-hidden", "true");
    if (!col.feed && !col.all) this.acceptFeed(sec, col.key, col.label);
    const h = sec.createDiv("feedian-column-head");
    // 細い列では見出しを省略するので、名前の全体を説明にも出す
    const title = h.createSpan({ cls: "feedian-column-title", text: col.label, attr: { title: col.label } });
    if ((col.note || col.tag) && col.spec?.senses.length) {
      const items = col.spec.senses.map((s) => `#${s.tag} → ${conceptLabel(s.concept, this.plugin.uiContentLang)}`).join(t("why.sep"));
      title.setAttr("title", t(col.tag ? "columns.tagTip" : col.spec.linked ? "columns.noteTipLinked" : "columns.noteTip", { items }));
    }
    const tools = h.createDiv("feedian-column-tools");
    // ノートの列：起点のノートを開く
    if (col.note) {
      const path = col.note;
      const open = tools.createEl("button", { cls: "clickable-icon feedian-column-note", attr: { "aria-label": t("columns.openNote") } });
      if (hidden) open.tabIndex = -1;
      setIcon(open, "file-text");
      open.addEventListener("click", () => void this.app.workspace.openLinkText(path, "", "tab"));
    }
    const unread = col.items.filter((a) => !a.read).length;
    if (unread) tools.createSpan({ cls: "feedian-column-count", text: String(unread) });
    // 名前を変える（鉛筆のボタンと、見出しのダブルクリック）。フィードだけを見ているときは、そのフィードの名前
    const rename = tools.createEl("button", {
      cls: "clickable-icon feedian-column-rename",
      attr: { "aria-label": col.feed ? t("rename.feedTitle") : t("rename.columnTitle") },
    });
    if (hidden) rename.tabIndex = -1;
    setIcon(rename, "pencil");
    rename.addEventListener("click", () => this.renameColumnOf(col));
    title.addEventListener("dblclick", () => this.renameColumnOf(col));
    // 「全フィード」の格子：名前を変える・縮める・消す・動かすは無い（「列ごと」に戻すのは上の切り替えで）
    if (col.all) rename.remove();
    const zoom = tools.createEl("button", {
      cls: "clickable-icon feedian-column-zoom",
      attr: { "aria-label": isEx ? t("view.collapse") : t("view.expand") },
    });
    if (hidden) zoom.tabIndex = -1;
    setIcon(zoom, isEx ? "minimize-2" : "maximize-2");
    zoom.addEventListener("click", () => (isEx ? this.collapse() : this.expand(col.key)));
    if (col.all) zoom.remove();
    if (col.feed) {
      // フィードだけを見ているとき：縮める・消すの代わりに、絞り込みを解く
      zoom.remove();
      const back = tools.createEl("button", { cls: "clickable-icon feedian-column-remove", attr: { "aria-label": t("view.feedBarClear") } });
      setIcon(back, "x");
      back.addEventListener("click", () => this.showFeed(null));
    }
    const remove = col.feed || col.all ? null : tools.createEl("button", { cls: "clickable-icon feedian-column-remove", attr: { "aria-label": t("view.removeColumn") } });
    if (remove && hidden) remove.tabIndex = -1;
    if (remove) setIcon(remove, "x");
    remove?.addEventListener("click", () => this.removeColumnOf(col));
    if (!col.feed && !col.all) this.makeDraggable(sec, h, col.key);
    const list = sec.createDiv("feedian-column-list");
    list.addEventListener(
      "scroll",
      () => {
        this.hideTip();
        // キーで選んだカードが見えるところまで送られたとき：止まってから出し直す
        this.focusTip?.();
      },
      { passive: true },
    );
    if (!col.items.length) {
      const emptyText = !col.note && !col.tag
        ? t("view.columnEmpty")
        : col.spec === null
          ? t("columns.noteLoading")
          : col.spec?.senses.length
            ? t("columns.noteEmpty")
            : col.tag
              ? t("columns.tagNoMeaning")
              : t("columns.noteNoTags");
      const empty = list.createDiv({ cls: "feedian-column-empty", text: emptyText });
      // 足した列が空なら、その話題のフィードをカタログから探せるようにする（ノートの列は、リンクを足すと近い記事が増える）
      if (col.custom && col.key !== "video" && !col.note && !col.tag) {
        const find = empty.createEl("button", { cls: "feedian-column-find", text: t("view.findFeeds") });
        if (hidden) find.tabIndex = -1;
        find.addEventListener("click", () => this.plugin.openAddFeed(col.base));
      }
      // タグの列・ノートの列が空なら、読み取った話題ごとに、その話題のフィードを探せるようにする（重いものから3つまで）
      if ((col.note || col.tag) && col.spec?.senses.length) {
        const topics = [...new Set([...col.spec.senses].sort((x, y) => y.weight - x.weight).map((x) => x.concept))].slice(0, 3);
        for (const concept of topics) {
          const topic = conceptLabel(concept, this.plugin.uiContentLang);
          const find = empty.createEl("button", { cls: "feedian-column-find", text: t("columns.findTopic", { topic }) });
          if (hidden) find.tabIndex = -1;
          find.addEventListener("click", () => this.plugin.openAddFeed(topic));
          // その話題のニュース（Bing ニュースの検索結果）を、その話題の分野の列として購読する
          const news = empty.createEl("button", { cls: "feedian-column-find", text: t("news.columnButton", { topic }) });
          if (hidden) news.tabIndex = -1;
          news.addEventListener("click", () => {
            void runBusy(news, t("search.adding"), () => this.plugin.subscribeNews(topic, topField(concept)));
          });
        }
      }
    }
    // ノートの列：カードに、当てはまったタグとその意味を一行で出す
    const hits = col.hits;
    col.items.forEach((a, i) => {
      const card = list.createEl("button", { cls: "feedian-card" });
      card.dataset.col = String(c);
      card.dataset.idx = String(i);
      if (hidden) card.tabIndex = -1;
      if (this.sel.c === c && this.sel.i === i) card.addClass("is-selected");
      if (a.read) card.addClass("is-read");
      const thumb = card.createDiv("feedian-thumb");
      const placeholder = () => thumb.prepend(createDiv({ cls: "feedian-thumb-placeholder", text: (this.plugin.feedNameOf(a) || "?").slice(0, 1) }));
      if (a.thumbnail) {
        // サイトのロゴは、写真のように切り抜かず、枠の中に収める
        if (a.thumbPage === "logo") thumb.addClass("is-logo");
        const img = thumb.createEl("img", { attr: { src: a.thumbnail, alt: "", loading: "lazy", referrerpolicy: "no-referrer" } });
        // 読めなかった画像は、空の枠のままにせず頭文字に替え、記事のページの画像を探し直す
        img.onerror = () => {
          img.remove();
          thumb.removeClass("is-logo");
          placeholder();
          this.plugin.thumbnailBroken(a.path);
        };
      } else placeholder();
      if (a.video) {
        const p = thumb.createDiv({ cls: "feedian-badge feedian-badge-video", attr: { "aria-label": t("card.video") } });
        setIcon(p, "play");
      }
      if (a.saved) {
        const s = thumb.createDiv({ cls: "feedian-badge feedian-badge-saved", attr: { "aria-label": t("card.saved") } });
        setIcon(s, "bookmark");
      }
      if (a.rating) {
        const r = thumb.createDiv({ cls: `feedian-badge feedian-badge-rating is-${a.rating}`, attr: { "aria-label": t(a.rating === "good" ? "card.good" : "card.bad") } });
        setIcon(r, a.rating === "good" ? "thumbs-up" : "thumbs-down");
      }
      const text = card.createDiv("feedian-card-text");
      const shownTitle = this.plugin.displayTitle(a);
      text.createDiv({ cls: "feedian-card-title", text: shownTitle });
      const meta = text.createDiv("feedian-card-meta");
      meta.createSpan({ text: this.plugin.feedNameOf(a) });
      meta.createSpan({ text: "·" });
      const { locale, dateStyle } = this.plugin.i18n;
      const age = meta.createSpan({ text: timeAgo(a.published, locale, dateStyle) });
      // 正確な日時（時刻まで）は大きいカードだけ。細長いカードは経過時間か日付で十分
      if (this.plugin.settings.cardStyle !== "compact") age.setAttr("title", formatDateTime(a.published, locale, dateStyle));
      if (a.lang) meta.createSpan({ cls: "feedian-lang", text: a.lang.toUpperCase() });
      const tip = () => this.showTip(card, a);
      // 元の記事を開くアイコン：行の右端に、いつも見えるように置く（画像の上は、印が使う）。カード自体がボタンなので、中にはボタンを入れない
      if (a.url) {
        const original = meta.createSpan({ cls: "feedian-card-original", attr: { role: "button", "aria-label": t("popup.original") } });
        setIcon(original, "external-link");
        original.addEventListener("mouseenter", () => this.hideTip());
        // アイコンから同じカードの中に戻ったとき（カードの外に出たときは、続くカードの mouseleave が消す）
        original.addEventListener("mouseleave", tip);
        original.addEventListener("click", (e) => {
          // カードのクリック（記事を開く）にはしない
          e.stopPropagation();
          this.hideTip();
          this.plugin.openOriginal(a);
        });
      }
      const hit = hits?.get(a.path);
      if (hit) text.createDiv({ cls: "feedian-card-why", text: t("columns.noteWhy", { tag: hit.tag, topic: conceptLabel(hit.concept, this.plugin.uiContentLang) }) });
      card.addEventListener("mouseleave", () => this.hideTip());
      // カードのどこに重ねても、題の全文と概要文をまとめて出す
      card.addEventListener("mouseenter", tip);
      // キーで選んだときにも出す
      card.addEventListener("focus", () => {
        if (!card.matches(":focus-visible")) return;
        this.focusTip = tip;
        tip();
      });
      card.addEventListener("blur", () => {
        if (this.focusTip !== tip) return;
        this.focusTip = null;
        this.hideTip();
      });
      card.addEventListener("click", () => {
        this.hideTip();
        this.sel = { c, i };
        this.openSelected();
      });
      // 右クリック：訳して開く。タイトルと概要がまだ訳されていなければ、カードのまま訳す
      card.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        this.hideTip();
        const menu = new Menu();
        menu.addItem((it) =>
          it.setTitle(t("menu.translateOpen")).setIcon("languages").onClick(() => {
            this.sel = { c, i };
            this.openSelected(true);
          }),
        );
        if (!(a.titleTr && this.plugin.translationCurrent(a)))
          menu.addItem((it) => it.setTitle(t("menu.translateCard")).setIcon("languages").onClick(() => void this.plugin.translateTitle(a.path)));
        menu.showAtMouseEvent(e);
      });
      card.addEventListener("focus", () => {
        if (this.sel.c !== c || this.sel.i !== i) {
          this.contentEl.querySelectorAll(".feedian-card.is-selected").forEach((e) => e.removeClass("is-selected"));
          card.addClass("is-selected");
          this.sel = { c, i };
        }
      });
    });
  }

  /** 題の全文と概要文の吹き出しを、カードの横の端に少し重ねて（入らなければカードの下か上に）、少し遅れて出す */
  private showTip(card: HTMLElement, a: ArticleMeta): void {
    this.hideTip();
    this.tipPath = a.path;
    const win = card.win;
    this.tipWin = win;
    this.tipTimer = win.setTimeout(() => {
      if (!card.isConnected) return;
      // 送られて列の外に隠れたカードには出さない
      const box = card.parentElement?.getBoundingClientRect();
      const at = card.getBoundingClientRect();
      if (box && (at.bottom <= box.top || at.top >= box.bottom)) return;
      const tip = card.doc.body.createDiv("feedian-tip");
      tip.toggleClass("is-translucent", this.plugin.settings.tipStyle === "translucent");
      this.tipEl = tip;
      this.tipFill = () => this.fillTip(card, tip, this.plugin.store.get(a.path) ?? a);
      this.tipFill();
      tip.addClass("is-shown");
      // 概要文の無い記事は、本文の冒頭を取りに行く（届いたら "summary" の知らせで差し替わる）
      void this.plugin.ensureSummary(a.path);
    }, 250);
  }

  /** 吹き出しの中身を書き、位置を決める */
  private fillTip(card: HTMLElement, tip: HTMLElement, a: ArticleMeta): void {
    const win = card.win;
    const at = card.getBoundingClientRect();
    const summary = this.plugin.displaySummary(a);
    tip.empty();
    tip.createDiv({ cls: "feedian-tip-title", text: this.plugin.displayTitle(a) });
    if (summary) tip.createDiv({ cls: "feedian-tip-summary", text: summary });
    const { left, top, width } = placeTip(at, card.querySelector(".feedian-card-meta")?.getBoundingClientRect().top ?? at.bottom, { width: win.innerWidth, height: win.innerHeight }, (w) => {
      tip.setCssProps({ "--feedian-tip-width": `${w}px` });
      return tip.offsetHeight;
    });
    tip.setCssProps({ "--feedian-tip-left": `${left}px`, "--feedian-tip-top": `${top}px`, "--feedian-tip-width": `${width}px` });
  }

  private hideTip(): void {
    if (this.tipTimer) this.tipWin.clearTimeout(this.tipTimer);
    this.tipTimer = 0;
    this.tipEl?.remove();
    this.tipEl = null;
    this.tipPath = "";
    this.tipFill = null;
  }

  /**
   * 関心のタグの欄。タグは札で並べ、× で外す。札の並び順が優先順位で、ドラッグで並べ替える。カンマ・読点・Enter で札にし、
   * 空のまま Backspace で最後の札を外し、Esc で入力中の文字を捨てる。
   * ふだんは 1 行に収め、入力するときだけ広げて下のカードに重ねる（並びは動かさない）。
   */
  private renderTags(parent: HTMLElement): HTMLInputElement {
    const { t } = this.plugin.i18n;
    const tags = this.plugin.settings.interestTags;
    const set = (list: string[]) => void this.plugin.setInterestTags(list.join("\n"));
    const slot = parent.createDiv({ cls: "feedian-tags" + (tags.length ? "" : " is-missing") });
    const box = slot.createDiv("feedian-tags-box");
    const head = box.createSpan({ cls: "feedian-tags-icon" });
    setIcon(head.createSpan({ cls: "feedian-sort-icon" }), "tag");
    if (tags.length) head.createSpan({ cls: "feedian-tags-count", text: String(tags.length) });
    const list = box.createDiv("feedian-tags-list");
    const input = list.createEl("input", {
      type: "text",
      cls: "feedian-tags-input",
      attr: {
        placeholder: t(tags.length ? "view.tagsAdd" : "view.tagsPlaceholder", { examples: this.tagExamples(tags).join(", ") }),
        "aria-label": t("view.tags"),
        title: t("view.tagsDesc"),
        spellcheck: "false",
      },
    });
    // 札は並べた順が優先順位（左ほど優先）。ドラッグで並べ替える。順位の番号は、欄を広げたときだけ出す
    let dragFrom = -1;
    const clearMarks = () => list.querySelectorAll(".is-drop-before, .is-drop-after").forEach((e) => e.removeClass("is-drop-before", "is-drop-after"));
    for (const [i, tag] of tags.entries()) {
      // 札を掴んだときにフォーカスが欄の外へ出ると、広げた欄が閉じてドラッグの途中で並びが跳ねる。札自体にフォーカスを受けさせる
      const chip = list.createSpan({ cls: "feedian-tag", attr: { title: t("view.tagDrag"), tabindex: "0" } });
      chip.draggable = tags.length > 1;
      chip.createSpan({ cls: "feedian-tag-num", text: String(i + 1) });
      chip.createSpan({ cls: "feedian-tag-text", text: tag });
      // 札の後ろ半分に落とせばその後ろへ（右から左へ書く言語では向きが逆）
      const after = (e: DragEvent) => {
        const r = chip.getBoundingClientRect();
        const right = e.clientX > r.left + r.width / 2;
        return getComputedStyle(chip).direction === "rtl" ? !right : right;
      };
      chip.addEventListener("dragstart", (e) => {
        dragFrom = i;
        chip.addClass("is-dragging");
        e.dataTransfer?.setData("text/plain", tag);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      });
      chip.addEventListener("dragend", () => {
        dragFrom = -1;
        chip.removeClass("is-dragging");
        clearMarks();
      });
      chip.addEventListener("dragover", (e) => {
        if (dragFrom < 0) return;
        e.preventDefault();
        clearMarks();
        chip.addClass(after(e) ? "is-drop-after" : "is-drop-before");
      });
      chip.addEventListener("drop", (e) => {
        if (dragFrom < 0) return;
        e.preventDefault();
        let to = after(e) ? i + 1 : i;
        if (dragFrom < to) to--;
        const from = dragFrom;
        dragFrom = -1;
        clearMarks();
        if (to !== from) set(moveItem(tags, from, to));
      });
      // キーボード：Alt+← / Alt+→ で前後へ（右から左へ書く言語では向きが逆）
      chip.addEventListener("keydown", (e) => {
        if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        const rtl = getComputedStyle(chip).direction === "rtl";
        const to = i + ((e.key === "ArrowRight") !== rtl ? 1 : -1);
        if (to < 0 || to >= tags.length) return;
        this.tagFocus = to;
        set(moveItem(tags, i, to));
      });
      chip.addEventListener("focus", () => (this.tagFocus = i));
      chip.addEventListener("blur", () => {
        if (chip.isConnected) this.tagFocus = null;
      });
      if (this.tagFocus === i) window.setTimeout(() => chip.isConnected && chip.focus(), 0);
      const x = chip.createEl("button", { cls: "feedian-tag-remove", attr: { "aria-label": t("view.tagRemove", { tag }) } });
      setIcon(x, "x");
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        set(tags.filter((g) => g !== tag));
      });
    }
    // 欄を広げたとき（入力中）だけ出す説明：どう入れるか、並び順が優先順位であること
    box.createDiv({ cls: "feedian-tags-hint", text: t("view.tagsDesc") });
    input.value = this.tagDraft ?? "";
    // 広げたとき、入力欄が見えるところまで送る
    input.addEventListener("focus", () => input.scrollIntoView({ block: "nearest" }));
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target === list || head.contains(e.target as Node)) input.focus();
    });
    // 入力中の文字を札にする（二度呼ばれても一度だけ反映する）
    const commit = (text: string | null = this.tagDraft) => {
      this.tagDraft = null;
      if (text?.trim()) set([...tags, text]);
    };
    // カンマ・読点を打つか貼り付けたら、そこまでを札にして続きは入力中に残す
    const split = () => {
      const m = /^(.*)[,、，\n]([^,、，\n]*)$/s.exec(input.value);
      if (!m) return;
      input.value = m[2] ?? "";
      this.tagDraft = input.value || null;
      commit(m[1] ?? "");
    };
    input.addEventListener("input", (e) => {
      this.tagDraft = input.value || null;
      // 型の断定は使わない：input イベントの型は TypeScript の版で Event か InputEvent に分かれ、断定が不要と判定される版がある
      if (!("isComposing" in e && e.isComposing)) split();
    });
    input.addEventListener("compositionend", split);
    input.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
        input.value = "";
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.tagDraft = null;
        input.value = "";
        this.focusSelected();
      } else if (e.key === "Backspace" && !input.value && tags.length) {
        e.preventDefault();
        set(tags.slice(0, -1));
      }
    });
    input.addEventListener("blur", () => {
      // 描き直しで外されたときは確定しない（入力中の文字は tagDraft に残る）
      if (input.isConnected) commit();
    });
    return input;
  }

  /**
   * 入力欄に薄く出すタグの例。カタログの話題から、表示の言語の名前があるものを、
   * もう入れたタグとは別の分野から 2 つ選ぶ（例どおりに入れれば合うフィードが見つかる）。
   * 1 行の欄で読み切れるよう、短い名前（「・」で並べたものを除く）を選ぶ。
   */
  private tagExamples(tags: string[]): string[] {
    const lang = this.plugin.uiContentLang as ContentLang;
    const taken = new Set(tags.map((g) => TERM_INDEX.get(normalizeTerm(g))).filter((id): id is string => !!id));
    const usedFields = new Set([...taken].map(topField));
    const hash = (s: string) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, this.exampleSeed);
    const short = (id: string) => {
      const label = conceptLabel(id, lang);
      const wide = /[\u3000-\u9fff\uac00-\ud7af]/.test(label);
      return !/[・&/]/.test(label) && label.length <= (wide ? 5 : 12);
    };
    const pool = VOCAB.filter((c) => c.broader && !taken.has(c.id) && (c.labels[lang] || lang === "en") && short(c.id)).sort(
      (a, b) => hash(a.id) - hash(b.id),
    );
    const picks: string[] = [];
    for (const fresh of [true, false]) {
      for (const c of pool) {
        if (picks.length >= 2) break;
        const field = topField(c.id);
        if (fresh && usedFields.has(field)) continue;
        if (picks.includes(c.id)) continue;
        picks.push(c.id);
        usedFields.add(field);
      }
    }
    return picks.map((id) => conceptLabel(id, lang));
  }

  private cardEl(): HTMLElement | null {
    return this.contentEl.querySelector<HTMLElement>(`.feedian-card[data-col="${this.sel.c}"][data-idx="${this.sel.i}"]`);
  }

  private focusSelected(force = true): void {
    if (this.stream && this.isStream()) {
      if (force) this.stream.focus();
      return;
    }
    const el = this.cardEl();
    if (!el) {
      if (force) this.contentEl.focus();
      return;
    }
    this.contentEl.querySelectorAll(".feedian-card.is-selected").forEach((e) => e.removeClass("is-selected"));
    el.addClass("is-selected");
    // 空の列だけが見えているとき（1列しか入らない幅）：隠れた列のカードへ画面を引き戻さない
    if (this.expanded === null && (this.sel.c < this.off || this.sel.c >= this.off + this.visible())) {
      if (force) this.contentEl.focus();
      return;
    }
    if (force) el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
  }

  private clampSel(): void {
    if (!this.columns.length) {
      this.sel = { c: 0, i: 0 };
      return;
    }
    this.sel.c = Math.min(Math.max(0, this.sel.c), this.columns.length - 1);
    const n = this.columns[this.sel.c]?.items.length ?? 0;
    this.sel.i = Math.min(Math.max(0, this.sel.i), Math.max(0, n - 1));
  }

  /** フィードのバーで選んだフィードの記事だけを見せる（null で元の列に戻す） */
  showFeed(id: string | null): void {
    this.feedOnly = id;
    if (!id) this.expanded = null;
    this.sel = { c: 0, i: 0 };
    this.off = 0;
    this.render();
    this.focusSelected();
  }

  /** タグの欄の下に、購読中のフィードをジャンルのフォルダごとに並べる（Chrome のブックマークバーのように）。
   *  フォルダを押すと、その中のフィードがメニューで出る。入りきらないフォルダは右端の「»」にまとめる */
  private renderFeedBar(root: HTMLElement): void {
    const { t } = this.plugin.i18n;
    const s = this.plugin.settings;
    const ui = this.plugin.uiContentLang;
    const unread = new Map<string, number>();
    for (const a of this.plugin.store.all()) if (!a.read) unread.set(a.subId, (unread.get(a.subId) ?? 0) + 1);
    const folders = new Map<string, typeof s.subscriptions>();
    for (const sub of s.subscriptions) for (const k of columnsOf(sub)) folders.set(k, [...(folders.get(k) ?? []), sub]);
    // 足した列は、フィードが無くてもフォルダを出す（フィードを移したり貼り付けたりできるように）
    for (const k of s.customColumns) if (canHoldFeeds(k) && !folders.has(k)) folders.set(k, []);
    // 列と同じ順に並べる（フィードだけを見ているときは、ふだんの列の順）
    const colOrder = this.feedOnly ? this.normalOrder : this.allKeys;
    if (!this.feedOnly) this.normalOrder = colOrder;
    const keys = [...folders.keys()].sort((a, b) => {
      const ia = colOrder.indexOf(a);
      const ib = colOrder.indexOf(b);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      if (!a) return 1;
      if (!b) return -1;
      return (folders.get(b)?.length ?? 0) - (folders.get(a)?.length ?? 0) || a.localeCompare(b);
    });
    const label = (k: string) => this.plugin.columnName(k, groupLabel(k, ui, { other: t("view.otherGroup"), video: t("columns.video") }));
    const current = this.feedOnly ? s.subscriptions.find((x) => x.id === this.feedOnly) : undefined;

    const bar = root.createDiv({ cls: "feedian-feedbar", attr: { role: "toolbar", "aria-label": t("view.feedBar") } });
    // フォルダの無いところを右クリックしても、列を足せる
    bar.addEventListener("contextmenu", (e) => {
      if (e.target === bar) this.folderMenu(e, null, "");
    });
    const openFolder = (k: string, at: HTMLElement) => {
      const name = (sub: Subscription) => this.plugin.feedName(sub);
      const subs = [...(folders.get(k) ?? [])].sort((a, b) => name(a).localeCompare(name(b)));
      const rows: PopRow[] = subs.map((sub) => ({
        icon: (box) => this.favicon(box, sub),
        text: name(sub),
        count: unread.get(sub.id) ?? 0,
        checked: sub.id === this.feedOnly,
        pick: () => this.showFeed(sub.id),
        feed: { sub, folder: k },
        menu: (e) => this.feedMenu(e, sub, k, label(k)),
      }));
      // そのジャンルの列があれば、列ごと広げて見ることもできる
      if (!this.feedOnly && this.columns.some((c) => c.key === k)) {
        if (rows.length) rows.push("sep");
        rows.push({ icon: (box) => setIcon(box, "maximize-2"), text: t("view.feedBarOpenColumn"), pick: () => this.expand(k) });
      }
      this.openPop(k, at, rows);
    };
    const buttons = keys.map((k) => {
      const btn = bar.createEl("button", { cls: "feedian-feedbar-folder", attr: { title: label(k), "aria-haspopup": "menu" } });
      if (current && columnsOf(current).includes(k)) btn.addClass("is-active");
      setIcon(btn.createSpan({ cls: "feedian-feedbar-icon" }), current && columnsOf(current).includes(k) ? "folder-open" : "folder");
      btn.createSpan({ cls: "feedian-feedbar-label", text: label(k) });
      // 開いているフォルダをもう一度押すと閉じる。開いたまま隣のフォルダに動くと、そちらに切り替わる（ブラウザのブックマークバーと同じ）
      btn.addEventListener("click", () => (this.pop?.key === k ? this.closePop() : openFolder(k, btn)));
      this.acceptFeed(btn, k, label(k));
      this.dragFolder(btn, k, label(k));
      btn.addEventListener("contextmenu", (e) => this.folderMenu(e, k, label(k)));
      btn.addEventListener("mouseenter", () => {
        if (this.pop && this.pop.key !== k && this.pop.key !== MORE_KEY) openFolder(k, btn);
      });
      return { k, btn };
    });
    // 入りきらないフォルダを「»」にまとめる（描いたあとに幅を測る）
    const more = bar.createEl("button", { cls: "feedian-feedbar-more clickable-icon", attr: { "aria-label": t("view.feedBarMore"), "aria-haspopup": "menu" } });
    setIcon(more, "chevrons-right");
    more.hide();
    const media = this.renderMediaSwitch(bar);
    const reopen = this.reopenMore;
    this.reopenMore = false;
    window.requestAnimationFrame(() => {
      if (!bar.isConnected) return;
      // 切り替えの分を右端に空けておく（フォルダが多いと、切り替えはバーの外に押し出されている）
      const limit = bar.getBoundingClientRect().right - media.getBoundingClientRect().width - 8;
      const hidden = buttons.filter(({ btn }) => btn.getBoundingClientRect().right > limit - 32);
      if (!hidden.length) return;
      hidden.forEach(({ btn }) => btn.hide());
      more.show();
      // 「»」を右に寄せたので、切り替えはそのすぐ右に置く
      media.addClass("is-after-more");
      const openMore = () =>
        this.openPop(
          MORE_KEY,
          more,
          hidden.map(({ k }) => ({
            icon: (box) => setIcon(box, "folder"),
            text: label(k),
            pick: () => openFolder(k, more),
            menu: (e) => this.folderMenu(e, k, label(k)),
            column: { key: k, label: label(k) },
          })),
        );
      more.onclick = () => (this.pop?.key === MORE_KEY ? this.closePop() : openMore());
      // 列をドラッグしたまま「»」に重ねるとメニューが開き、隠れた列の間にも離せる
      more.addEventListener("dragenter", () => {
        if (this.dragKey !== null && this.pop?.key !== MORE_KEY) openMore();
      });
      if (reopen) openMore();
    });
  }

  /** フィードのバーのドロップダウンを閉じる */
  private closePop(): void {
    if (!this.pop) return;
    this.pop.off();
    this.pop.el.remove();
    this.pop.anchor.removeClass("is-open");
    this.pop = null;
  }

  /** フィードのバーのドロップダウンを開く。ファビコンを出すため、Obsidian のメニュー（macOS では OS のメニューになり画像を出せない）ではなく自前で描く */
  private openPop(key: string, anchor: HTMLElement, rows: PopRow[]): void {
    this.closePop();
    const doc = anchor.doc;
    const win = doc.defaultView ?? window;
    const el = doc.body.createDiv({ cls: "feedian-feedbar-pop", attr: { role: "menu" } });
    const items: HTMLButtonElement[] = [];
    for (const row of rows) {
      if (row === "sep") {
        el.createDiv({ cls: "feedian-feedbar-pop-sep", attr: { role: "separator" } });
        continue;
      }
      const item = el.createEl("button", { cls: "feedian-feedbar-pop-item", attr: { role: "menuitem", title: row.text } });
      if (row.checked) item.addClass("is-checked");
      if (row.feed) this.dragFrom(item, row.feed.sub, row.feed.folder, el);
      if (row.column) this.dragFolder(item, row.column.key, row.column.label, true);
      const menu = row.menu;
      if (menu) item.addEventListener("contextmenu", menu);
      row.icon(item.createSpan({ cls: "feedian-feedbar-pop-icon" }));
      item.createSpan({ cls: "feedian-feedbar-pop-text", text: row.text });
      if (row.count) item.createSpan({ cls: "feedian-feedbar-pop-count", text: String(row.count) });
      item.addEventListener("click", () => {
        this.closePop();
        row.pick();
      });
      items.push(item);
    }
    // フォルダの真下に出し、画面の右端と下端からはみ出さないようにする
    const r = anchor.getBoundingClientRect();
    const top = r.bottom + 4;
    el.setCssProps({ "--feedian-pop-left": `${r.left}px`, "--feedian-pop-top": `${top}px`, "--feedian-pop-max": `${Math.max(160, win.innerHeight - top - 12)}px` });
    const w = el.getBoundingClientRect().width;
    if (r.left + w > win.innerWidth - 8) el.setCssProps({ "--feedian-pop-left": `${Math.max(8, win.innerWidth - w - 8)}px` });
    anchor.addClass("is-open");

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!el.contains(target) && !anchor.contains(target)) this.closePop();
    };
    const onKey = (e: KeyboardEvent) => {
      const i = items.indexOf(doc.activeElement as HTMLButtonElement);
      const go = (n: number) => items[(n + items.length) % items.length]?.focus();
      if (e.key === "ArrowDown") go(i + 1);
      else if (e.key === "ArrowUp") go(i < 0 ? -1 : i - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(-1);
      else if (e.key === "Escape") {
        this.closePop();
        anchor.focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    // ドラッグ中に閉じると、つかんでいる項目が消えてドラッグの終わりを受け取れない
    const onLeave = () => {
      if (!this.dragFeed && this.dragKey === null) this.closePop();
    };
    doc.addEventListener("mousedown", onDown, true);
    el.addEventListener("keydown", onKey);
    win.addEventListener("resize", onLeave);
    win.addEventListener("blur", onLeave);
    this.pop = {
      key,
      el,
      anchor,
      off: () => {
        doc.removeEventListener("mousedown", onDown, true);
        win.removeEventListener("resize", onLeave);
        win.removeEventListener("blur", onLeave);
      },
    };
    items[0]?.focus({ preventScroll: true });
  }

  /** 右クリックのメニュー（フィード）：コピー・貼り付け・名前の変更・この列から外す・購読の解除 */
  private feedMenu(e: MouseEvent, sub: Subscription, folder: string, label: string): void {
    const { t } = this.plugin.i18n;
    e.preventDefault();
    const name = this.plugin.feedName(sub);
    const menu = new Menu();
    menu.addItem((i) =>
      i
        .setTitle(t("menu.copyFeed"))
        .setIcon("copy")
        .onClick(() => {
          this.copied = sub.id;
          this.closePop();
          new Notice(t("notice.feedCopied", { feed: name }));
        }),
    );
    this.addPaste(menu, folder, label);
    menu.addItem((i) =>
      i
        .setTitle(t("rename.feedTitle"))
        .setIcon("pencil")
        .onClick(() => {
          this.closePop();
          this.plugin.promptRenameFeed(sub.id);
        }),
    );
    menu.addSeparator();
    // 複数の列にあるフィードは、この列から外すだけ（購読は続く）と、購読の解除（すべての列から消える）を、別の項目にする
    const several = columnsOf(sub).length > 1;
    if (several) {
      menu.addItem((i) =>
        i
          .setTitle(t("menu.removeHere", { column: label }))
          .setIcon("folder-minus")
          .onClick(() => {
            this.closePop();
            void this.plugin.takeFeedOut(sub.id, folder).then(() => new Notice(t("notice.feedTakenOut", { feed: name, column: label })));
          }),
      );
      menu.addSeparator();
    }
    menu.addItem((i) =>
      i
        .setTitle(several ? t("menu.unsubscribeAll") : t("settings.unsubscribe"))
        .setIcon("trash")
        .setWarning(true)
        .onClick(() => {
          this.closePop();
          void this.plugin.unsubscribe(sub.id).then(() => new Notice(t("notice.feedRemoved", { feed: name })));
        }),
    );
    menu.showAtMouseEvent(e);
  }

  /** 右クリックのメニュー（フォルダ＝列）：貼り付け・列の追加・名前の変更・削除。key が null ならバーの空いたところ */
  private folderMenu(e: MouseEvent, key: string | null, label: string): void {
    const { t } = this.plugin.i18n;
    e.preventDefault();
    const menu = new Menu();
    if (key !== null) this.addPaste(menu, key, label);
    menu.addItem((i) =>
      i
        .setTitle(t("view.addColumn"))
        .setIcon("columns-3")
        .onClick(() => {
          this.closePop();
          this.plugin.openColumns();
        }),
    );
    if (key !== null) {
      const base = groupLabel(key, this.plugin.uiContentLang, { other: t("view.otherGroup"), video: t("columns.video") });
      menu.addItem((i) =>
        i
          .setTitle(t("rename.columnTitle"))
          .setIcon("pencil")
          .onClick(() => {
            this.closePop();
            this.plugin.promptRenameColumn(key, base);
          }),
      );
      menu.addSeparator();
      menu.addItem((i) =>
        i
          .setTitle(t("view.removeColumn"))
          .setIcon("trash")
          .setWarning(true)
          .onClick(() => {
            this.closePop();
            this.removeColumnOf({ key, label, custom: this.plugin.settings.customColumns.includes(key) });
          }),
      );
    }
    menu.showAtMouseEvent(e);
  }

  /** コピーしたフィードがあれば「貼り付け」を足す。すでにその列にあれば押せない */
  private addPaste(menu: Menu, key: string, label: string): void {
    const sub = this.plugin.settings.subscriptions.find((s) => s.id === this.copied);
    if (!sub) return;
    menu.addItem((i) =>
      i
        .setTitle(this.plugin.i18n.t("menu.pasteFeed", { feed: this.plugin.feedName(sub) }))
        .setIcon("clipboard-paste")
        .setDisabled(columnsOf(sub).includes(key))
        .onClick(() => {
          this.closePop();
          void this.plugin.copyFeed(sub.id, key, label);
        }),
    );
  }

  // ---- 1列モード ----

  private isStream(): boolean {
    return this.plugin.settings.readingMode === "stream";
  }

  private dropStream(): void {
    this.stream?.destroy();
    this.stream = null;
  }

  private dropAside(): void {
    this.streamAside?.destroy();
    this.streamAside = null;
  }

  /** 1列モード：「全フィード」と「列ごと」の切り替え、列ごとなら列のタブ、そして記事の流れ */
  private renderStream(root: HTMLElement, keep: ArticleStream | null): void {
    const { t } = this.plugin.i18n;
    const s = this.plugin.settings;
    const scope = this.feedOnly ? "all" : s.streamScope;
    const bar = root.createDiv("feedian-stream-bar");
    // このモードのときだけ出す切り替え。選んでいるものは背景・枠・太字でも示す（色だけに頼らない）
    if (!this.feedOnly) {
      this.renderScope(bar, scope, (v) => void this.plugin.setStreamScope(v));
    }
    const col = this.columns.find((c) => c.key === this.streamCol) ?? this.columns[this.sel.c] ?? this.columns[0]!;
    this.streamCol = col.key;
    if (scope === "column" && this.columns.length > 1) {
      const tabs = bar.createDiv({ cls: "feedian-stream-tabs", attr: { role: "tablist" } });
      for (const c of this.columns) {
        const on = c.key === col.key;
        const tab = tabs.createEl("button", { cls: "feedian-stream-tab" + (on ? " is-active" : ""), text: c.label, attr: { role: "tab", "aria-selected": String(on) } });
        tab.onclick = () => this.streamColumn(c.key);
        this.acceptFeed(tab, c.key, c.label);
      }
      window.requestAnimationFrame(() => tabs.querySelector(".is-active")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    }
    let list: ArticleMeta[];
    if (scope === "column") list = col.items;
    else {
      // すべての列を混ぜる。2つの列にある記事は1つだけ
      const seen = new Set<string>();
      list = [];
      for (const c of this.columns)
        for (const a of c.items)
          if (!seen.has(a.path)) {
            seen.add(a.path);
            list.push(a);
          }
      list = this.sortItems(list);
    }
    const key = [scope, scope === "column" ? col.key : "", s.mediaFilter, s.sortOrder, this.feedOnly ?? ""].join("|");
    // 並べる記事がまだ無かった（ノートの列の読み込み中など）なら、届いたところで作り直す
    const arrows = (st: ArticleStream) => {
      const near = (d: 1 | -1) => {
        const to = this.sidewaysTarget(d);
        if (to === null) return null;
        const label = to === "all" ? t("stream.all") : `${t(d < 0 ? "view.prevColumn" : "view.nextColumn")}: ${this.columns[to]!.label}`;
        return { label, go: () => this.streamSideways(d) };
      };
      st.setArrows(near(-1), near(1));
    };
    if (keep && keep.key === key && (keep.size > 0 || !list.length)) {
      this.stream = keep;
      keep.update(list);
      keep.refreshActions();
      keep.syncAside();
      arrows(keep);
      return;
    }
    keep?.destroy();
    this.streamAside ??= new StreamAside(this.plugin, {
      openArticle: (path) => this.openPath(path, false),
      openNote: (file) => void this.app.workspace.getLeaf("tab").openFile(file),
    });
    this.stream = new ArticleStream(this.plugin, key, list, {
      aside: this.streamAside,
      open: (path, translate) => this.openPath(path, translate),
      reload: () => {
        this.dropStream();
        this.render();
      },
    });
    root.appendChild(this.stream.el);
    this.stream.attach();
    arrows(this.stream);
  }

  /** 「全フィード」と「列ごと」の切り替え（1列モードとカードの表示で共通）。選んでいるものは背景・枠・太字でも示す（色だけに頼らない） */
  private renderScope(bar: HTMLElement, scope: "all" | "column", pick: (v: "all" | "column") => void): void {
    const { t } = this.plugin.i18n;
    const group = bar.createDiv({ cls: "feedian-media feedian-stream-scope", attr: { role: "group", "aria-label": t("stream.scope") } });
    for (const it of [
      { v: "all" as const, icon: "layers", text: t("stream.all") },
      { v: "column" as const, icon: "columns-3", text: t("stream.byColumn") },
    ]) {
      const on = it.v === scope;
      const b = group.createEl("button", { cls: "feedian-media-btn" + (on ? " is-active" : ""), attr: { "aria-pressed": String(on), "aria-label": it.text } });
      setIcon(b.createSpan({ cls: "feedian-media-icon" }), it.icon);
      b.createSpan({ cls: "feedian-stream-scope-text", text: it.text });
      b.onclick = () => {
        if (!on) pick(it.v);
      };
    }
  }

  /** カードの表示で、全フィードの記事を1つの格子にしているか */
  private cardAll(): boolean {
    return !this.feedOnly && !this.isStream() && this.plugin.settings.cardScope === "all";
  }

  /** 1列モードの「列ごと」で、読む列を変える */
  private streamColumn(key: string): void {
    this.streamCol = key;
    const c = this.columns.findIndex((col) => col.key === key);
    if (c >= 0) this.sel = { c, i: 0 };
    this.render();
    this.stream?.focus();
  }

  /** 記事をポップアップで開く（1列モードから） */
  private openPath(path: string, translate: boolean): void {
    const at = this.locate(path);
    if (at) this.sel = at;
    this.openArticle(path, translate, false);
  }

  /** 見せる記事の種類の切り替え（すべて・テキスト・動画）。選んでいるものは、色に加えて背景・枠・太字で示す */
  private renderMediaSwitch(parent: HTMLElement): HTMLElement {
    const { t } = this.plugin.i18n;
    const now = this.plugin.settings.mediaFilter;
    const group = parent.createDiv({ cls: "feedian-media", attr: { role: "group", "aria-label": t("view.media") } });
    const items: { v: typeof now; icon: string; text: string; tip: string }[] = [
      { v: "all", icon: "layout-dashboard", text: t("view.mediaAll"), tip: t("view.mediaAllTip") },
      { v: "text", icon: "file-text", text: t("view.mediaText"), tip: t("view.mediaTextTip") },
      { v: "video", icon: "play", text: t("view.mediaVideo"), tip: t("view.mediaVideoTip") },
    ];
    for (const it of items) {
      const on = it.v === now;
      const b = group.createEl("button", { cls: "feedian-media-btn" + (on ? " is-active" : ""), attr: { "aria-pressed": String(on), "aria-label": `${it.text}: ${it.tip}` } });
      setIcon(b.createSpan({ cls: "feedian-media-icon" }), it.icon);
      b.createSpan({ cls: "feedian-media-text", text: it.text });
      b.onclick = () => {
        if (!on) void this.plugin.setMediaFilter(it.v);
      };
    }
    return group;
  }

  /** フィードのバーのフォルダや、拡大表示中のタブをドラッグして、列を並べ替える（列の見出しとも行き来できる）。
   *  inMenu は「»」のメニューの項目：縦に並ぶので、上半分なら前、下半分なら後ろに入れる */
  private dragFolder(btn: HTMLElement, key: string, label: string, inMenu = false): void {
    const { t } = this.plugin.i18n;
    btn.setAttr("title", `${label}\n${t("view.dragFolder")}`);
    btn.draggable = true;
    btn.addEventListener("dragstart", (e) => {
      // メニューの項目をつかんだときは閉じない（つかんだ要素が消えると、ドラッグの終わりを受け取れない）
      if (!inMenu) this.closePop();
      this.dragKey = key;
      this.dragFeed = null;
      e.dataTransfer?.setData("text/plain", key);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      btn.addClass("is-dragging");
    });
    btn.addEventListener("dragend", () => {
      this.dragKey = null;
      btn.removeClass("is-dragging");
      this.closePop();
      this.contentEl.querySelectorAll(".is-drop-before, .is-drop-after").forEach((el) => el.removeClasses(["is-drop-before", "is-drop-after"]));
    });
    const after = (e: DragEvent) => {
      const r = btn.getBoundingClientRect();
      return inMenu ? e.clientY >= r.top + r.height / 2 : e.clientX >= r.left + r.width / 2;
    };
    btn.addEventListener("dragover", (e) => {
      if (this.dragKey === null || this.dragKey === key) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      btn.toggleClass("is-drop-before", !after(e));
      btn.toggleClass("is-drop-after", after(e));
    });
    btn.addEventListener("dragleave", (e) => {
      if (!btn.contains(e.relatedTarget as Node | null)) btn.removeClasses(["is-drop-before", "is-drop-after"]);
    });
    btn.addEventListener("drop", (e) => {
      const from = this.dragKey;
      if (from === null || from === key) return;
      e.preventDefault();
      e.stopPropagation();
      this.dragKey = null;
      this.reopenMore = inMenu;
      void this.plugin.setColumnOrder(placeColumn(this.allKeys.length ? this.allKeys : this.normalOrder, from, key, after(e)));
    });
  }

  /** メニューのフィードの項目を、ドラッグで別の列へ移せるようにする */
  private dragFrom(item: HTMLElement, sub: Subscription, folder: string, pop: HTMLElement): void {
    const { t } = this.plugin.i18n;
    item.setAttr("title", `${this.plugin.feedName(sub)}\n${t("view.feedBarTip")}`);
    item.draggable = true;
    item.addEventListener("dragstart", (e) => {
      if (!e.dataTransfer) return;
      this.dragKey = null;
      this.dragFeed = { id: sub.id, from: folder, has: columnsOf(sub) };
      e.dataTransfer.setData(FEED_MIME, sub.id);
      e.dataTransfer.effectAllowed = "move";
      // メニューの下に隠れている列にも離せるよう、ドラッグのあいだはメニューを見えなくする（始まる前に隠すと、ドラッグが取り消される）
      item.win.setTimeout(() => {
        if (this.dragFeed) pop.addClass("is-dragging");
      }, 0);
    });
    item.addEventListener("dragend", () => {
      this.dragFeed = null;
      this.closePop();
    });
  }

  /** メニューからドラッグしてきたフィードを、この場所（フォルダ・列・列のバーの名前）で離すと、列 key へ移す */
  private acceptFeed(el: HTMLElement, key: string, label: string): void {
    if (!canHoldFeeds(key)) return;
    const fits = (e: DragEvent) => !!this.dragFeed && !this.dragFeed.has.includes(key) && !!e.dataTransfer?.types.includes(FEED_MIME);
    el.addEventListener("dragover", (e) => {
      if (!fits(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      el.addClass("is-feed-drop");
    });
    el.addEventListener("dragleave", (e) => {
      if (!el.contains(e.relatedTarget as Node | null)) el.removeClass("is-feed-drop");
    });
    el.addEventListener("drop", (e) => {
      const feed = this.dragFeed;
      if (!feed || !fits(e)) return;
      e.preventDefault();
      e.stopPropagation();
      this.dragFeed = null;
      el.removeClass("is-feed-drop");
      this.closePop();
      void this.plugin.moveFeed(feed.id, feed.from, key, label);
    });
  }

  /** フィードのファビコン。サイトの /favicon.ico、無ければページの <link rel="icon">、それも無ければ頭文字。見つけた先は覚えておく */
  private favicon(box: HTMLElement, sub: Subscription): void {
    const host = this.plugin.siteHost(sub);
    const letter = () => {
      box.empty();
      box.addClass("is-letter");
      box.setText((this.plugin.feedName(sub).trim()[0] ?? "?").toUpperCase());
    };
    const known = this.plugin.knownFavicon(host);
    if (!host || known === "") return letter();
    const img = box.createEl("img", { attr: { alt: "", referrerpolicy: "no-referrer", draggable: "false" } });
    let searched = false;
    const fail = () => {
      if (searched) return letter();
      searched = true;
      void this.plugin.findFavicon(sub).then((u) => (u && u !== img.src && img.isConnected ? (img.src = u) : letter()));
    };
    img.addEventListener("load", () => (img.naturalWidth > 1 ? this.plugin.rememberFavicon(host, img.src) : fail()));
    img.addEventListener("error", fail);
    img.src = known ?? `https://${host}/favicon.ico`;
  }

  /** 列を消す（フィードの列は確かめてから）。拡大していたら元に戻す */
  /** 列の名前を変える画面を開く（フィードだけを見ているときは、そのフィードの名前） */
  private renameColumnOf(col: Column): void {
    if (col.all) return;
    if (this.feedOnly === SAVED_VIEW) return;
    if (col.feed && this.feedOnly) this.plugin.promptRenameFeed(this.feedOnly);
    else this.plugin.promptRenameColumn(col.key, col.base);
  }

  /** 選択した列の名前を変える（コマンドから） */
  renameSelectedColumn(): void {
    const col = this.columns[this.sel.c];
    if (col) this.renameColumnOf(col);
  }

  private removeColumnOf(col: Pick<Column, "key" | "label" | "custom">): void {
    const done = () => {
      if (this.expanded === col.key) this.collapse();
    };
    if (col.custom) {
      done();
      void this.plugin.removeColumn(col.key);
    } else this.plugin.confirmRemoveFeedColumn(col.key, col.label, done);
  }

  // ---- コマンドとキーの両方から使う操作 ----

  /** 選択を上下に動かす（拡大表示ではグリッドの1行ぶん） */
  moveRow(d: 1 | -1): void {
    // 列の一番上からさらに上へ：列のスライダーに移る（スライダーがあるのは、隠れた列があるときだけ）
    if (d < 0 && this.sel.i === 0 && this.focusSlider()) return;
    this.sel.i += d * (this.expanded !== null ? this.gridColumns() : 1);
    this.clampSel();
    this.focusSelected();
  }

  /** 選択を左右に動かす（拡大表示ではグリッドの中で1つ） */
  moveSideways(d: 1 | -1): void {
    if (this.expanded !== null) {
      this.sel.i += d;
      this.clampSel();
      this.focusSelected();
      return;
    }
    this.sel = { c: this.sel.c + d, i: this.sel.i };
    this.clampSel();
    this.follow();
  }

  /** 列の最初・最後の記事を選ぶ */
  moveToEdge(last: boolean): void {
    this.sel.i = last ? (this.columns[this.sel.c]?.items.length ?? 1) - 1 : 0;
    this.focusSelected();
  }

  /** 次・前の記事を開く（記事を開いているときはその記事から、そうでなければ選択から） */
  openStep(d: 1 | -1): void {
    if (this.modal) return this.modal.go(d);
    const a = this.selected();
    if (a && this.step(a.path, d)) {
      this.follow();
      this.openSelected();
    }
  }

  /** 選択した列を拡大する。拡大中なら元に戻す */
  toggleExpand(): void {
    if (this.expanded !== null) return this.collapse();
    const col = this.columns[this.sel.c];
    if (col && !col.feed && !col.all) this.expand(col.key);
  }

  /** タグの欄に移る */
  focusTags(): void {
    this.contentEl.querySelector<HTMLInputElement>(".feedian-tags-input")?.focus();
  }

  /** 選択した列を消す。フィードだけを見ているときは、絞り込みを解く */
  removeSelectedColumn(): void {
    const col = this.columns[this.sel.c];
    if (!col || col.all) return;
    if (col.feed) this.showFeed(null);
    else this.removeColumnOf(col);
  }

  /** 選択した列がノートの列か */
  hasSelectedColumnNote(): boolean {
    return !!this.columns[this.sel.c]?.note;
  }

  /** 選択した列がノートの列なら、そのノートを開く */
  openSelectedColumnNote(): void {
    const note = this.columns[this.sel.c]?.note;
    if (note) void this.app.workspace.openLinkText(note, "", "tab");
  }

  /** フィードだけを見ているか */
  isFeedOnly(): boolean {
    return this.feedOnly !== null;
  }

  /** その分野の列だけを、画面いっぱいのグリッドで表示する */
  expand(key: string): void {
    const c = this.columns.findIndex((col) => col.key === key);
    if (c < 0) return;
    if (this.sel.c !== c) this.sel = { c, i: 0 };
    this.expanded = key;
    this.render();
    this.focusSelected();
  }

  /** 通常の列表示に戻す。拡大していた列が見える位置にずらす */
  collapse(): void {
    if (this.feedOnly) return this.showFeed(null);
    if (this.expanded === null || this.expanded === ALL_KEY) return;
    this.expanded = null;
    const v = this.visible();
    if (this.sel.c < this.off || this.sel.c >= this.off + v) this.off = clampOffset(this.sel.c - Math.floor(v / 2), v, this.places());
    this.render();
    this.focusSelected();
  }

  isExpanded(): boolean {
    return this.expanded !== null;
  }

  /** 拡大表示のグリッドの1行あたりのカード数 */
  private gridColumns(): number {
    const list = this.contentEl.querySelector<HTMLElement>(".feedian-column.is-expanded .feedian-column-list");
    if (!list) return 1;
    return Math.max(1, getComputedStyle(list).gridTemplateColumns.split(" ").filter(Boolean).length);
  }

  /** 選択した列が見える範囲に入るよう、表示をずらす */
  private follow(): void {
    if (this.expanded !== null) {
      // 拡大表示中に J/K で別の分野の記事へ移ったら、その分野を拡大する
      const key = this.columns[this.sel.c]?.key;
      if (key !== undefined && key !== this.expanded) {
        this.expanded = key;
        this.render();
      } else this.focusSelected();
      return;
    }
    const before = this.off;
    this.off = offsetToShow(this.sel.c, this.off, this.visible(), this.places());
    if (this.off !== before) this.render();
    else this.focusSelected();
  }

  // ---- 列のスライダー ----

  private sliderEl(): HTMLElement | null {
    return this.contentEl.querySelector<HTMLElement>(".feedian-slider.is-window");
  }

  private isOnSlider(): boolean {
    const el = this.sliderEl();
    return !!el && el === activeDocument.activeElement;
  }

  /** スライダーに移る。隠れた列が無くてスライダーが出ていなければ false */
  private focusSlider(): boolean {
    const el = this.sliderEl();
    if (!el) return false;
    this.hideTip();
    el.focus({ preventScroll: true });
    return true;
  }

  /** 押した列を選ぶ。隠れている列なら、見えるところまで表示をずらす */
  private showColumn(c: number): void {
    if (!this.columns[c]) {
      // 右端の空の列
      if (c === this.columns.length && this.hasFree()) this.slide(this.places());
      return;
    }
    if (this.sel.c !== c) this.sel = { c, i: 0 };
    this.follow();
    this.focusSelected();
  }

  /** 列の並べ替えの途中なら、やめる関数 */
  private cancelLift: (() => void) | null = null;

  /** スライダーを押した：そのまま離せば押した列へ、軽く横に引けば引いた分だけ表示をずらす。
   *  動かさずに SLIDER_HOLD のあいだ押し続けるか、列の名前を上か下に引き出すと、その列の並べ替えになり、離したところ（列の名前の前か後ろ）へ移す。
   *  横に引き始めたら、離すまで並べ替えにはしない */
  private onSliderDown(e: PointerEvent, bar: HTMLElement): void {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest(".feedian-slider-arrow")) return;
    const seg = target?.closest<HTMLElement>(".feedian-slider-seg");
    const x = e.clientX;
    const y = e.clientY;
    const from = this.off;
    const width = bar.clientWidth / this.places();
    let dragged = false;
    // 横に引き始めたか（列1つ分に届かなくても）
    let panning = false;
    // 並べ替え中：持ち上げた列と、ポインタについて動く名前
    let lift: { key: string; ghost: HTMLElement; drop: { key: string; after: boolean } | null } | null = null;
    e.preventDefault();
    bar.focus({ preventScroll: true });
    // ずらすたびにスライダーは描き直されるので、続きは文書で受け取る
    const doc = bar.ownerDocument;
    const segs = () => Array.from(this.sliderEl()?.querySelectorAll<HTMLElement>(".feedian-slider-seg") ?? []);
    const clearMarks = () => segs().forEach((el) => el.removeClasses(["is-drop-before", "is-drop-after"]));
    let last = e;
    const startLift = (ev: PointerEvent) => {
      window.clearTimeout(hold);
      const c = Number(seg?.dataset.col);
      const col = this.columns[c];
      if (lift || !seg || !col) return;
      // ここまでに横へ引いた分は戻す（並べ替えるだけで、見ている場所は変えない）
      if (this.off !== from) this.slide(from - this.off);
      const ghost = doc.body.createDiv({ cls: "feedian-slider-ghost", text: col.label });
      lift = { key: col.key, ghost, drop: null };
      this.cancelLift = () => {
        stop();
        endLift(false);
      };
      // 表示をずらすとスライダーは描き直されるので、いまの要素を探し直す
      segs()[c]?.addClass("is-lifted");
      this.sliderEl()?.addClass("is-reordering");
      moveLift(ev);
    };
    const hold = window.setTimeout(() => startLift(last), SLIDER_HOLD);
    const moveLift = (ev: PointerEvent) => {
      if (!lift) return;
      lift.ghost.setCssProps({ "--feedian-ghost-x": `${ev.clientX}px`, "--feedian-ghost-y": `${ev.clientY}px` });
      // 上下の位置は問わず、横の位置で離す先を決める（バーから外れても並べ替えられるように）
      const over = segs().find((el) => {
        const r = el.getBoundingClientRect();
        return ev.clientX >= r.left && ev.clientX < r.right;
      });
      clearMarks();
      const key = over ? this.columns[Number(over.dataset.col)]?.key : undefined;
      if (!over || key === undefined || key === lift.key) {
        lift.drop = null;
        return;
      }
      const r = over.getBoundingClientRect();
      const after = ev.clientX >= r.left + r.width / 2;
      over.addClass(after ? "is-drop-after" : "is-drop-before");
      lift.drop = { key, after };
    };
    const endLift = (apply: boolean) => {
      if (!lift) return;
      const { key, ghost, drop } = lift;
      lift = null;
      this.cancelLift = null;
      ghost.remove();
      clearMarks();
      segs().forEach((el) => el.removeClass("is-lifted"));
      this.sliderEl()?.removeClass("is-reordering");
      if (apply && drop) void this.plugin.setColumnOrder(placeColumn(this.allKeys, key, drop.key, drop.after));
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      last = ev;
      if (lift) return moveLift(ev);
      const dx = ev.clientX - x;
      const dy = ev.clientY - y;
      // 横にずらし始める前に、縦に引いたら並べ替え
      if (!panning && seg && Math.abs(dy) >= SLIDER_SLOP && Math.abs(dy) > Math.abs(dx)) return startLift(ev);
      if (!panning && Math.abs(dx) >= SLIDER_SLOP) {
        panning = true;
        window.clearTimeout(hold);
      }
      const d = Math.round(dx / width);
      if (d) dragged = true;
      if (dragged) this.slide(from + d - this.off);
    };
    const stop = () => {
      window.clearTimeout(hold);
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
      doc.removeEventListener("pointercancel", cancel);
      doc.removeEventListener("keydown", esc, true);
    };
    // 並べ替えの途中で Esc を押すと、やめる
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !lift) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.cancelLift?.();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      stop();
      if (lift) return endLift(true);
      if (!dragged && seg) this.showColumn(Number(seg.dataset.col));
    };
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      stop();
      endLift(false);
    };
    doc.addEventListener("keydown", esc, true);
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    doc.addEventListener("pointercancel", cancel);
  }

  /** スライダーにいるときのキー：←→ で表示をずらし、↓ で記事に戻る。記事への操作（保存など）は受け付けない */
  private onSliderKey(key: string): boolean {
    if (key === "ArrowLeft" || key === "[") this.slide(-1);
    else if (key === "ArrowRight" || key === "]") this.slide(1);
    else if (key === "Home") this.slide(-this.places());
    else if (key === "End") this.slide(this.places());
    else if (key === "ArrowDown" || key === "n" || key === "Enter" || key === "Escape") this.focusSelected();
    else if (key === "#") this.focusTags();
    else if (key === "/") this.openSelected(false, true);
    else return key === "ArrowUp" || key === "p";
    return true;
  }

  /** 列を1つ横にずらす（拡大表示中は隣の分野を拡大する） */
  slide(d: number): void {
    if (this.expanded !== null) {
      // 拡大表示中は、隣の分野の拡大に切り替える
      const c = this.columns.findIndex((col) => col.key === this.expanded) + d;
      const next = this.columns[c];
      if (next) this.expand(next.key);
      return;
    }
    const v = this.visible();
    const before = this.off;
    this.off = clampOffset(this.off + d, v, this.places());
    if (this.off === before) return;
    if (this.sel.c < this.off) this.sel = { c: this.off, i: 0 };
    if (this.sel.c >= this.off + v) this.sel = { c: this.off + v - 1, i: 0 };
    this.clampSel();
    this.render();
  }

  // ---- 記事 ----

  selected(): ArticleMeta | undefined {
    // 1列モードでは、読んでいる記事
    if (this.stream && this.isStream()) return this.stream.currentArticle();
    return this.columns[this.sel.c]?.items[this.sel.i];
  }

  /** 選んだ記事を開く。ask なら「AI に聞く」の欄に移る（/ キー）。開いていれば、その記事のまま欄に移る */
  openSelected(translate = false, ask = false): void {
    if (ask && this.modal) return this.modal.focusAsk();
    // 1列モードで右の欄が出ていれば、ポップアップを開かずにその欄へ
    if (ask && this.isStream() && this.streamAside?.focusAsk()) return;
    const a = this.selected();
    if (a) this.openArticle(a.path, translate, ask);
  }

  private openArticle(path: string, translate: boolean, ask: boolean): void {
    this.hideTip();
    if (this.modal) this.modal.close();
    this.modal = new ArticleModal(this.plugin, this, path, translate);
    this.modal.askOnOpen = ask;
    this.rowMemo.clear();
    this.modal.onClosed = () => {
      this.modal = null;
      this.rowMemo.clear();
      this.focusSelected();
    };
    this.modal.open();
  }

  /** 記事のポップアップの J/K から呼ぶ：次・前の記事へ選択を移し、その path を返す */
  step(path: string, d: number): string | null {
    // 同じ記事が2つの列にあることがあるので、記事ではなく選択の位置から進む
    const spots = this.columns.flatMap((col, c) => col.items.map((a, i) => ({ c, i, a })));
    let k = spots.findIndex((x) => x.c === this.sel.c && x.i === this.sel.i);
    if (spots[k]?.a.path !== path) k = spots.findIndex((x) => x.a.path === path);
    const next = spots[k + d];
    if (k < 0 || !next) return null;
    this.sel = { c: next.c, i: next.i };
    return next.a.path;
  }

  /** 記事のポップアップで、左右に移って離れた列ごとに、最後に開いていた記事（ポップアップを閉じると忘れる） */
  private rowMemo = new Map<string, string>();

  /**
   * 記事のポップアップの方向（↑↓←→・画面の三角のボタン）で移る先。↑↓は同じ列の前後の記事、
   * ←→は隣の列（空の列は飛ばす）の先頭の記事。ただし、ポップアップを開いたままその列から離れていたなら、そのとき開いていた記事。無ければ null
   */
  private gridTarget(path: string, dir: GridDir): { c: number; i: number } | null {
    const here = this.locate(path);
    if (!here) return null;
    const { c, i } = here;
    if (dir === "up" || dir === "down") {
      const n = i + (dir === "down" ? 1 : -1);
      return this.columns[c]?.items[n] ? { c, i: n } : null;
    }
    const d = dir === "right" ? 1 : -1;
    for (let k = c + d; k >= 0 && k < this.columns.length; k += d) {
      const col = this.columns[k]!;
      if (!col.items.length) continue;
      const back = this.rowMemo.get(col.key);
      const at = back === undefined ? -1 : col.items.findIndex((a) => a.path === back);
      return { c: k, i: Math.max(at, 0) };
    }
    return null;
  }

  /** 開いている記事の位置。同じ記事が2つの列にあれば、選択しているほう */
  private locate(path: string): { c: number; i: number } | null {
    const { c, i } = this.sel;
    if (this.columns[c]?.items[i]?.path === path) return { c, i };
    const k = this.columns.findIndex((col) => col.items.some((a) => a.path === path));
    return k < 0 ? null : { c: k, i: this.columns[k]!.items.findIndex((a) => a.path === path) };
  }

  /** その方向に移ったときの記事（選択は動かさない。ボタンの説明と、押せるかの判断に使う） */
  peekGrid(path: string, dir: GridDir): ArticleMeta | null {
    const t = this.gridTarget(path, dir);
    return t ? (this.columns[t.c]?.items[t.i] ?? null) : null;
  }

  /** その方向の記事へ選択を移し（後ろの列の表示も合わせる）、その path を返す */
  stepGrid(path: string, dir: GridDir): string | null {
    const t = this.gridTarget(path, dir);
    if (!t) return null;
    // 描き直しで列が作り直されることがあるので、移る先は先に決めておく
    const next = this.columns[t.c]?.items[t.i]?.path ?? null;
    // 列を離れるときは、いま開いている記事を覚えておく（戻ってきたら、その記事に戻す）
    const from = this.locate(path);
    const col = from ? this.columns[from.c] : undefined;
    if (col && from && from.c !== t.c) this.rowMemo.set(col.key, path);
    this.sel = t;
    this.follow();
    return next;
  }

  /** 選択中の記事の、列の中での位置 */
  selectedIndex(): number {
    return this.sel.i;
  }

  isArticleOpen(): boolean {
    return !!this.modal;
  }
  get articleModal(): ArticleModal | null {
    return this.modal;
  }

  // ---- 移動（Feedly の G に続くキー・Ctrl/Cmd+K・Shift+J/K） ----

  /** 最初の画面へ（Feedly の Today に当たる）：絞り込みと拡大を解き、最初の列の先頭を選ぶ */
  goHome(): void {
    this.feedOnly = null;
    this.expanded = null;
    this.sel = { c: 0, i: 0 };
    this.off = 0;
    this.streamCol = null;
    this.render();
    if (this.stream && this.isStream()) this.stream.focus();
    else this.focusSelected();
  }

  /** すべての記事を1列で（Feedly の All） */
  goAll(): void {
    this.feedOnly = null;
    this.expanded = null;
    const s = this.plugin.settings;
    if (s.readingMode === "stream" && s.streamScope === "all") return this.render();
    // 2つの設定を変えるので、描き直しは最後の1回にまとめる
    s.readingMode = "stream";
    s.streamScope = "all";
    void this.plugin.saveAll().then(() => this.plugin.rerender());
  }

  /** 保存した記事だけを見る（Feedly の Read Later） */
  showSaved(): void {
    this.showFeed(SAVED_VIEW);
  }

  /** 保存した記事だけを見ているか */
  isSavedView(): boolean {
    return this.feedOnly === SAVED_VIEW;
  }

  /** 移動先を名前で選ぶ（Feedly の Go To） */
  openGoTo(): void {
    const { t } = this.plugin.i18n;
    const items: GoToItem[] = [{ kind: "saved", label: t("view.savedArticles"), go: () => this.showSaved() }];
    // 列（フィードだけを見ているときは、ふだんの列）
    const cols = this.feedOnly || this.cardAll() ? this.allKeys : this.columns.map((c) => c.key);
    const ui = this.plugin.uiContentLang;
    for (const key of cols) {
      const col = this.columns.find((c) => c.key === key);
      const label = col?.label ?? this.plugin.columnName(key, groupLabel(key, ui, { other: t("view.otherGroup"), video: t("columns.video") }));
      items.push({ kind: "column", label, go: () => this.goColumnKey(key) });
    }
    for (const sub of this.plugin.settings.subscriptions) items.push({ kind: "feed", label: this.plugin.feedName(sub), go: () => this.showFeed(sub.id) });
    new GoToModal(this.app, this.plugin.i18n, items).open();
  }

  /** その列へ移る（1列モードの「列ごと」ならその列を読む。「全フィード」なら、列の表示に戻さず先頭の記事を選ぶだけ） */
  private goColumnKey(key: string): void {
    // 「全フィード」の格子からは、「列ごと」に切り替えてその列へ
    if (this.cardAll()) {
      this.plugin.settings.cardScope = "column";
      void this.plugin.saveAll();
      this.expanded = null;
      this.columns = this.buildColumns();
    }
    if (this.feedOnly) {
      this.feedOnly = null;
      this.expanded = null;
      this.columns = this.buildColumns();
    }
    const c = this.columns.findIndex((col) => col.key === key);
    if (c < 0) return this.render();
    if (this.isStream()) {
      if (this.plugin.settings.streamScope === "column") return this.streamColumn(key);
      this.sel = { c, i: 0 };
      return this.render();
    }
    if (this.expanded !== null) return this.expand(key);
    this.sel = { c, i: 0 };
    this.off = offsetToShow(c, this.off, this.visible(), this.places());
    this.render();
    this.focusSelected();
  }

  /**
   * 次・前の列へ（Feedly の Shift+J/K「次・前のフィードかフォルダ」）。
   * フィードだけを見ているときは、フィードのバーの並び（列の順、その中は名前順）で次・前のフィードへ
   */
  goColumn(d: 1 | -1): void {
    if (this.feedOnly === SAVED_VIEW) return;
    if (this.feedOnly) {
      const order = this.feedOrder();
      const k = order.findIndex((sub) => sub.id === this.feedOnly);
      const next = order[k + d];
      if (next) this.showFeed(next.id);
      return;
    }
    if (this.isStream()) return this.streamSideways(d);
    if (this.cardAll()) return;
    const next = this.columns[this.sel.c + d];
    if (next) this.goColumnKey(next.key);
  }

  /** フィードのバーと同じ並びの購読（列の順、同じ列の中は名前順。2つの列にあるフィードは最初の列で） */
  private feedOrder(): Subscription[] {
    const subs = this.plugin.settings.subscriptions;
    const name = (sub: Subscription) => this.plugin.feedName(sub);
    const rank = (sub: Subscription) => {
      const ks = columnsOf(sub).map((k) => this.normalOrder.indexOf(k)).filter((i) => i >= 0);
      return ks.length ? Math.min(...ks) : 999;
    };
    return [...subs].sort((a, b) => rank(a) - rank(b) || name(a).localeCompare(name(b)));
  }

  /** いま並んでいる記事（1列モードなら流れている記事、列の表示なら選んだ列）をすべて既読にする（Feedly の Shift+A） */
  markAllRead(): void {
    const list = this.stream && this.isStream() ? this.stream.articles() : (this.columns[this.sel.c]?.items ?? []);
    void this.plugin.markAllRead(list);
  }

  /** 選んだ（読んでいる）記事を既読にして隠す（Feedly の X）。1列モードでは次の記事へ進む */
  hideSelected(): void {
    const a = this.selected();
    if (!a) return;
    if (this.stream && this.isStream()) this.stream.step(1);
    void this.plugin.hideArticle(a);
  }

  /** キーの一覧を出す（Feedly の ?） */
  showShortcuts(): void {
    new ShortcutsModal(this.plugin).open();
  }

  /** G に続くキー。移動したら true */
  private onGoKey(key: string): boolean {
    if (key === "t") this.goHome();
    else if (key === "a") this.goAll();
    else if (key === "l") this.showSaved();
    else if (key === "o") this.plugin.openSubscriptionSettings();
    else if (key === "p") this.plugin.openSettings();
    else return false;
    return true;
  }

  // ---- 貼り付け ----

  /** URL を貼ったら購読する（タグの欄に貼ったときも、アドレスならタグではなく購読にする。ほかの入力欄はそのまま） */
  private onPaste(e: ClipboardEvent): void {
    const target = e.target as HTMLElement | null;
    const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
    if (typing && !target.hasClass("feedian-tags-input")) return;
    if (!this.plugin.subscribePasted(e.clipboardData?.getData("text/plain") ?? "")) return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---- キー操作 ----

  /** 1列モードのキー：J/K（N/P）で前後の記事の頭へ、←→ で列を変える（「全フィード」との行き来も）。ほかのキー（保存など）は、読んでいる記事に効く。
   *  ↑↓ は受け取らず、ふつうのスクロールにする（onKey が素通しする） */
  private onStreamKey(key: string, repeat: boolean): boolean {
    const st = this.stream;
    if (!st) return false;
    if (key === "n" || key === "j") st.step(1);
    else if (key === "p" || key === "k") st.step(-1);
    else if (key === "Home" || key === "End") st.edge(key === "End");
    else if (key === "ArrowLeft" || key === "ArrowRight") {
      // 押し続けたときは「全フィード」で止める（通り過ぎて反対側の列へ回らない）
      if (!repeat || this.plugin.settings.streamScope !== "all") this.streamSideways(key === "ArrowRight" ? 1 : -1);
    } else if (key === "t") st.translateCurrent();
    else return false;
    return true;
  }

  /** 方向キーと左右の三角のボタンで移る先。両端の列の外側は「全フィード」（streamNeighbor） */
  private sidewaysTarget(d: 1 | -1): number | "all" | null {
    if (this.feedOnly) return null;
    const at = this.plugin.settings.streamScope === "all" ? null : Math.max(0, this.columns.findIndex((col) => col.key === this.streamCol));
    return streamNeighbor(at, this.columns.length, d);
  }

  private streamSideways(d: 1 | -1): void {
    const to = this.sidewaysTarget(d);
    if (to === null) return;
    if (to === "all") return void this.plugin.setStreamScope("all");
    const key = this.columns[to]!.key;
    if (this.plugin.settings.streamScope === "column") return this.streamColumn(key);
    this.streamCol = key;
    this.sel = { c: to, i: 0 };
    void this.plugin.setStreamScope("column");
  }

  /**
   * 記事のポップアップの中で押したキーのうち、リーダー全体の移動に当たるもの（⌘K・G に続くキー・Shift+J/K・Shift+A）。
   * ポップアップの中のキーは、ポップアップの Scope にしか届かないので、そこから呼ぶ。処理したら true。移るときは close でポップアップを閉じる
   */
  popupKey(e: KeyboardEvent, close: () => void): boolean {
    if (e.isComposing) return false;
    const el = e.target as HTMLElement | null;
    if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return false;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      close();
      this.openGoTo();
      return true;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const shift = e.shiftKey && e.key.length === 1 && e.key.toLowerCase() !== e.key.toUpperCase();
    const g = this.gAt && Date.now() - this.gAt < G_WAIT;
    this.gAt = 0;
    if (g && !shift && ["t", "a", "l", "o", "p"].includes(k)) {
      close();
      this.onGoKey(k);
    } else if (k === "g" && !shift) this.gAt = Date.now();
    else if (shift && (k === "j" || k === "k")) {
      close();
      this.goColumn(k === "j" ? 1 : -1);
    } else if (shift && k === "a") this.markAllRead();
    else return false;
    return true;
  }

  /** リーダーのキー。処理したら true */
  private onKey(e: KeyboardEvent): boolean {
    const target = e.target as HTMLElement | null;
    if (e.isComposing) return false;
    // 列の並べ替えの途中の Esc：リーダーが前面だと、キーは文書より先にここへ来る
    if (e.key === "Escape" && this.cancelLift) {
      this.cancelLift();
      return true;
    }
    if (this.streamAside && target && this.streamAside.el.contains(target)) {
      // 1列モードの右の欄：Esc で記事に戻る。ボタンの上の Enter とスペースは、そのボタンを押す
      if (e.key === "Escape") {
        this.stream?.focus();
        return true;
      }
      if ((e.key === "Enter" || e.key === " ") && target.closest("button, a")) return false;
    }
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return false;
    // Ctrl/Cmd+K：移動先を選ぶ（Feedly の Go To）
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      this.openGoTo();
      return true;
    }
    // Ctrl/Cmd+A：1列表示では、読んでいる記事だけを選ぶ（そのまま Ctrl/Cmd+C でコピーできる）
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a" && this.stream && this.isStream()) return this.stream.selectCurrent();
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const key = e.key;
    // 文字のキーは小文字にそろえる（Caps Lock が入っていても同じに働く）。Shift との組み合わせは shift で見分ける
    const k = key.length === 1 ? key.toLowerCase() : key;
    const shift = e.shiftKey && key.length === 1 && key.toLowerCase() !== key.toUpperCase();
    let handled = true;
    // G のあとのキー（G T・G A など）
    const g = this.gAt && Date.now() - this.gAt < G_WAIT;
    this.gAt = 0;
    if (g && !shift && this.onGoKey(k)) handled = true;
    else if (k === "g" && !shift) this.gAt = Date.now();
    else if (key === "?") this.showShortcuts();
    else if (shift && k === "j") this.goColumn(1);
    else if (shift && k === "k") this.goColumn(-1);
    else if (shift && k === "a") this.markAllRead();
    else if (this.isOnSlider()) handled = this.onSliderKey(key);
    // 1列モードの ↑↓ は、ブラウザのふつうのスクロールに任せる
    else if (this.stream && this.isStream() && (key === "ArrowUp" || key === "ArrowDown")) return false;
    else if (this.stream && this.isStream() && this.onStreamKey(k, e.repeat)) handled = true;
    else if (key === "Escape" && this.expanded !== null) this.collapse();
    else if (key === "[" || (e.shiftKey && key === "ArrowLeft")) this.slide(-1);
    else if (key === "]" || (e.shiftKey && key === "ArrowRight")) this.slide(1);
    else if (key === "ArrowDown" || k === "n") this.moveRow(1);
    else if (key === "ArrowUp" || k === "p") this.moveRow(-1);
    else if (key === "ArrowRight") this.moveSideways(1);
    else if (key === "ArrowLeft") this.moveSideways(-1);
    else if (key === "Home") this.moveToEdge(false);
    else if (key === "End") this.moveToEdge(true);
    else if (key === "Enter" || k === "o") this.openSelected();
    else if (k === "j" || k === "k") this.openStep(k === "j" ? 1 : -1);
    else if (k === "v") this.plugin.openOriginal(this.selected());
    else if (k === "s") void this.plugin.toggleSaved(this.selected());
    else if (k === "m") void this.plugin.toggleRead(this.selected());
    else if (k === "x") this.hideSelected();
    else if (key === "+" || key === "=") void this.plugin.rate(this.selected(), "good");
    else if (key === "-") void this.plugin.rate(this.selected(), "bad");
    else if (k === "r") void this.plugin.refreshAll(true);
    else if (k === "t") this.openSelected(true);
    else if (key === "/") this.openSelected(false, true);
    else if (key === "#") this.focusTags();
    else handled = false;
    return handled;
  }
}
