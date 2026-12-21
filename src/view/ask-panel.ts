// 記事のポップアップと1列モードの右側の「AI に聞く」の欄（Feedly の Ask AI に当たる。/ キーで開く）。
// 使う AI・モデル・思考量はここでも選べ、選んだものは設定にも残る（設定の「AI に聞く」と同じ値）。
// やりとりは記事ごとに、Obsidian を閉じるまで覚えておく。答えは「ノートに保存」で記事のノートに書き足せる。

import { Component, MarkdownRenderer, setIcon } from "obsidian";
import type FeedianPlugin from "../main";
import { AbortError, listLocalModels, type AskEngineId } from "../ai";
import type { MessageKey } from "../i18n";

interface Turn {
  q: string;
  a?: string;
  /** 答えた AI（モデルつき） */
  label?: string;
  error?: string;
  saved?: boolean;
  /** 答えを待っているあいだだけ（止めるのに使う） */
  ctrl?: AbortController;
}

/** 記事ごとのやりとり（path → 質問と答え）。Obsidian を閉じるまで覚えておく */
const threads = new Map<string, Turn[]>();

/** 出ている欄。答えは、聞いた欄と違う欄（ポップアップと1列モード）で待っていることもあるので、みな描き直す */
const panels = new Set<AskPanel>();

/** AI ごとの思考量の選択肢（"" はその AI の既定。ローカルには無い） */
const EFFORTS: Record<Exclude<AskEngineId, "local">, string[]> = {
  claude: ["low", "medium", "high", "xhigh", "max"],
  codex: ["low", "medium", "high", "xhigh"],
  gateway: ["", "low", "medium", "high"],
};
const EFFORT_LABEL: Record<string, MessageKey> = {
  "": "ask.effortDefault",
  low: "settings.effortLow",
  medium: "settings.effortMedium",
  high: "settings.effortHigh",
  xhigh: "settings.effortXhigh",
  max: "settings.effortMax",
};
const SUGGESTIONS: MessageKey[] = ["ask.suggestSummary", "ask.suggestBackground", "ask.suggestPoints"];

export class AskPanel {
  readonly el: HTMLElement;
  private path = "";
  private listEl!: HTMLElement;
  private input!: HTMLTextAreaElement;
  private sendBtn!: HTMLButtonElement;
  /** 描いたときの AI の設定（変わっていなければ、記事を替えても入力欄は作り直さない） */
  private drawn = "";
  /** この欄を出しているあいだだけのウェブ検索の許可（既定はオフ） */
  private webSearch = false;

  constructor(
    private plugin: FeedianPlugin,
    private component: Component,
  ) {
    this.el = createDiv("feedian-ask");
    panels.add(this);
    component.register(() => panels.delete(this));
  }

  /** 記事を替えたとき。入力欄は残し（打っている途中でも途切れないように）、やりとりだけを替える */
  setArticle(path: string): void {
    this.path = path;
    if (this.drawn !== this.state()) return this.render();
    this.refresh(path);
  }

  /** 欄の形を決める、AI の設定 */
  private state(): string {
    const engine = this.plugin.askEngine();
    const { models, efforts } = this.plugin.settings.ask;
    return JSON.stringify([engine, this.plugin.askEngines(), engine && models[engine], engine && efforts[engine]]);
  }

  /** この欄で選んだものを設定に残す。欄はもうその形なので、描き直しの対象にしない */
  private async save(change: Parameters<FeedianPlugin["setAsk"]>[0]): Promise<void> {
    await this.plugin.setAsk(change);
    this.drawn = this.state();
  }

  /** 質問欄にカーソルを移す（/ キー） */
  focus(): void {
    this.input?.focus();
  }

  private turns(): Turn[] {
    let list = threads.get(this.path);
    if (!list) threads.set(this.path, (list = []));
    return list;
  }

  private render(): void {
    const { t } = this.plugin.i18n;
    const draft = this.input?.value ?? "";
    const typing = !!this.input && this.input === this.el.doc.activeElement;
    this.drawn = this.state();
    this.el.empty();
    const head = this.el.createDiv("feedian-ask-head");
    setIcon(head.createSpan({ cls: "feedian-ask-icon" }), "sparkles");
    head.createEl("h3", { text: t("ask.title") });
    const engine = this.plugin.askEngine();
    if (!engine) {
      // 使える AI が無い：設定で選べることを伝える
      this.el.createDiv({ cls: "feedian-muted", text: t("ask.noEngine") });
      const open = this.el.createEl("button", { cls: "feedian-ask-setup", text: t("ask.openSettings") });
      open.onclick = () => this.plugin.openSettings();
      return;
    }
    this.renderControls(engine);
    this.listEl = this.el.createDiv("feedian-ask-list");
    this.renderTurns();
    const form = this.el.createDiv("feedian-ask-form");
    this.input = form.createEl("textarea", { cls: "feedian-ask-input", attr: { rows: "2", placeholder: t("ask.placeholder"), "aria-label": t("ask.title") } });
    this.input.value = draft;
    // Enter で送り、Shift+Enter で改行。変換中の Enter は確定なので送らない
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        void this.send(this.input.value);
      }
    });
    this.sendBtn = form.createEl("button", { cls: "mod-cta feedian-ask-send" });
    this.updateSend();
    this.sendBtn.onclick = () => {
      const running = this.turns().find((x) => x.ctrl);
      if (running) running.ctrl?.abort();
      else void this.send(this.input.value);
    };
    if (typing) this.input.focus();
  }

  /** 使う AI・モデル・思考量・ウェブ検索。変えたら設定にも残す */
  private renderControls(engine: AskEngineId): void {
    const { t } = this.plugin.i18n;
    const bar = this.el.createDiv("feedian-ask-controls");
    const engines = this.plugin.askEngines();
    const eng = bar.createEl("select", { cls: "dropdown", attr: { "aria-label": t("ask.engine") } });
    for (const e of engines) eng.createEl("option", { value: e, text: this.plugin.askEngineName(e) });
    eng.value = engine;
    eng.onchange = () => void this.save({ engine: eng.value as AskEngineId }).then(() => this.render());

    // モデル：Claude Code は名前で選ぶ。ローカルはサーバーにあるモデルから。ほかは書き込む（空ならその AI の既定）
    const model = this.plugin.settings.ask.models[engine] ?? "";
    if (engine === "claude") {
      const sel = bar.createEl("select", { cls: "dropdown", attr: { "aria-label": t("ask.model") } });
      for (const [v, label] of [
        ["haiku", "Haiku"],
        ["sonnet", "Sonnet"],
        ["opus", "Opus"],
        ["", t("settings.claudeModelDefault")],
      ] as const)
        sel.createEl("option", { value: v, text: label });
      sel.value = model;
      sel.onchange = () => void this.save({ model: sel.value });
    } else {
      const fallback = this.plugin.askModel(engine);
      const inp = bar.createEl("input", { cls: "feedian-ask-model", attr: { type: "text", "aria-label": t("ask.model"), placeholder: fallback || t("ask.modelDefault"), spellcheck: "false" } });
      inp.value = model;
      inp.onchange = () => void this.save({ model: inp.value.trim() });
      if (engine === "local") {
        // サーバーにあるモデルを候補に出す
        const list = bar.createEl("datalist", { attr: { id: `feedian-ask-models-${Date.now()}` } });
        inp.setAttr("list", list.id);
        const tr = this.plugin.settings.translation;
        void listLocalModels(tr.localUrl, tr.localKey).then((models) => {
          for (const m of models ?? []) list.createEl("option", { value: m });
        });
      }
    }

    if (engine !== "local") {
      const efforts = EFFORTS[engine];
      const sel = bar.createEl("select", { cls: "dropdown", attr: { "aria-label": t("ask.effort"), title: t("ask.effort") } });
      for (const v of efforts) sel.createEl("option", { value: v, text: t(EFFORT_LABEL[v]!) });
      const cur = this.plugin.settings.ask.efforts[engine] ?? "";
      sel.value = efforts.includes(cur) ? cur : (efforts[0] ?? "");
      sel.onchange = () => void this.save({ effort: sel.value });
      // ウェブ検索：アイコンだけでは何のボタンか分かりにくいので「検索」と書く。
      // 押してある状態は、送信のボタンと紛れないよう塗りつぶさず、チェックの印・枠・aria-pressed で示す
      const web = bar.createEl("button", { cls: "feedian-ask-web" + (this.webSearch ? " is-active" : ""), attr: { "aria-label": t(this.webSearch ? "ask.webOn" : "ask.webOff"), "aria-pressed": String(this.webSearch) } });
      if (this.webSearch) setIcon(web.createSpan({ cls: "feedian-ask-web-check" }), "check");
      web.createSpan({ text: t("ask.web") });
      web.onclick = () => {
        this.webSearch = !this.webSearch;
        this.render();
      };
    }
  }

  private renderTurns(): void {
    const { t } = this.plugin.i18n;
    this.listEl.empty();
    const turns = this.turns();
    if (!turns.length) {
      // まだ何も聞いていない：よく聞くことを押せるようにする
      const tips = this.listEl.createDiv("feedian-ask-suggest");
      for (const key of SUGGESTIONS) {
        const b = tips.createEl("button", { cls: "feedian-ask-chip", text: t(key) });
        b.onclick = () => void this.send(t(key));
      }
      return;
    }
    for (const turn of turns) {
      const box = this.listEl.createDiv("feedian-ask-turn");
      box.createDiv({ cls: "feedian-ask-q", text: turn.q });
      if (turn.ctrl) {
        box.createDiv({ cls: "feedian-ask-wait", text: t("ask.thinking") });
        continue;
      }
      if (turn.error) {
        const err = box.createDiv({ cls: "feedian-ask-error", text: turn.error });
        const again = err.createEl("button", { cls: "feedian-ask-retry", text: t("ask.retry") });
        again.onclick = () => {
          turns.remove(turn);
          void this.send(turn.q);
        };
        continue;
      }
      const ans = box.createDiv("feedian-ask-a markdown-rendered");
      void MarkdownRenderer.render(this.plugin.app, turn.a ?? "", ans, this.path, this.component);
      const foot = box.createDiv("feedian-ask-foot");
      foot.createSpan({ cls: "feedian-ask-label", text: turn.label ?? "" });
      const save = foot.createEl("button", { cls: "feedian-ask-save" + (turn.saved ? " is-done" : ""), text: t(turn.saved ? "ask.saved" : "ask.save") });
      save.onclick = () => {
        if (turn.saved) return;
        const path = this.path;
        void this.plugin.saveAsk(path, { q: turn.q, a: turn.a ?? "" }, turn.label ?? "").then((ok) => {
          if (!ok) return;
          turn.saved = true;
          this.refreshAll(path);
        });
      };
    }
    this.listEl.lastElementChild?.scrollIntoView({ block: "nearest" });
  }

  private updateSend(): void {
    if (!this.sendBtn) return;
    const { t } = this.plugin.i18n;
    const running = this.turns().some((x) => x.ctrl);
    this.sendBtn.setText(t(running ? "ask.stop" : "ask.send"));
    this.sendBtn.toggleClass("is-running", running);
  }

  private async send(text: string): Promise<void> {
    const q = text.trim();
    if (!q || this.turns().some((x) => x.ctrl)) return;
    const path = this.path;
    const turns = this.turns();
    const history = turns.filter((x) => x.a).map((x) => ({ q: x.q, a: x.a! }));
    const turn: Turn = { q, ctrl: new AbortController() };
    turns.push(turn);
    if (this.input) this.input.value = "";
    this.refreshAll(path);
    try {
      const { answer, label } = await this.plugin.askArticle(path, history, q, this.webSearch, turn.ctrl!.signal);
      turn.a = answer;
      turn.label = label;
    } catch (e) {
      // 止めたときは、その質問ごと消す（質問は入力欄に戻す）
      if (e instanceof AbortError) {
        turns.remove(turn);
        if (this.path === path && this.input && !this.input.value) this.input.value = q;
      } else turn.error = e instanceof Error ? e.message : String(e);
    } finally {
      delete turn.ctrl;
      this.refreshAll(path);
    }
  }

  private refreshAll(path: string): void {
    for (const p of panels) p.refresh(path);
  }

  /** その記事を見ているときだけ描き直す（ほかの記事へ移っていたら、戻ったときに描く） */
  private refresh(path: string): void {
    if (this.path !== path || !this.listEl) return;
    this.renderTurns();
    this.updateSend();
  }
}
