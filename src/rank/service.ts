// パーソナライズ順の計算を Obsidian につなぐ。行動の記録、表示の回数、並べ替えの再計算。
// 並びは読んでいるあいだに動くと困るので、計算し直すのは新しい記事が届いたときと、
// 関心のタグや並べ方を変えたときだけにする。

import { Events, TFile, debounce } from "obsidian";
import type FeedianPlugin from "../main";
import { resolveTag } from "../catalog/catalog";
import { DEFAULT_PARAMS, baseLevel, orderArticles, scoreArticles, type EventKind, type Interaction, type RankContext } from "./rank";

const MAX_EVENTS = 5000;
const EVENT_DAYS = 180;
const NOTE_SEEDS = 60;
/** これより短く閉じたら「すぐ戻った」、これより長ければ「読んだ」とみなす（秒） */
const BOUNCE_SEC = 8;
const READ_SEC = 30;

export class RankService extends Events {
  /** 記事のパス → 列の中での順位 */
  private ranks = new Map<string, number>();
  private running: Promise<void> | null = null;
  private again = false;
  /** 今回の計算以降に数えた表示（同じ記事を何度も数えない） */
  private counted = new Set<string>();
  private opened: { path: string; feed: string; t: number } | null = null;

  constructor(private plugin: FeedianPlugin) {
    super();
  }

  private get interactions(): Interaction[] {
    return (this.plugin.data.interactions ??= []);
  }
  private get impressions(): Record<string, number> {
    return (this.plugin.data.impressions ??= {});
  }

  private save = debounce(() => void this.plugin.saveAll(), 3000, true);

  /** 行動を記録する */
  log(path: string, kind: EventKind): void {
    const a = this.plugin.store.get(path);
    if (!a) return;
    this.interactions.push({ p: path, f: a.subId, k: kind, t: Date.now() });
    if (this.interactions.length > MAX_EVENTS) this.interactions.splice(0, this.interactions.length - MAX_EVENTS);
    // 開いた記事は「目にしたが開かなかった」には当たらない
    if (kind !== "bounce") delete this.impressions[path];
    this.save();
  }

  /** ポップアップで記事を開いた。前に開いていた記事の滞在時間を記録する */
  opening(path: string): void {
    this.closing();
    const a = this.plugin.store.get(path);
    if (a) this.opened = { path, feed: a.subId, t: Date.now() };
  }

  /** ポップアップを閉じた・別の記事へ移った */
  closing(): void {
    const o = this.opened;
    this.opened = null;
    if (!o) return;
    const sec = (Date.now() - o.t) / 1000;
    this.log(o.path, sec < BOUNCE_SEC ? "bounce" : sec >= READ_SEC ? "read" : "open");
  }

  /** カードが画面に一定時間見えていた（開かなかった記事の「慣れ」に使う） */
  impression(path: string): void {
    if (this.counted.has(path)) return;
    const a = this.plugin.store.get(path);
    if (!a || a.read) return;
    this.counted.add(path);
    this.impressions[path] = (this.impressions[path] ?? 0) + 1;
    this.save();
  }

  rankOf(path: string): number | undefined {
    return this.ranks.get(path);
  }

  get hasRanks(): boolean {
    return this.ranks.size > 0;
  }

  /** 並びを計算し直す。計算中に呼ばれたら、終わってからもう一度計算する */
  async recompute(): Promise<void> {
    if (this.plugin.settings.sortOrder !== "personal") return;
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.compute();
        } while (this.again);
      } catch (e) {
        console.error("Feedian: ranking", e);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  private async compute(): Promise<void> {
    const { plugin } = this;
    await plugin.related.ensure();
    const engine = plugin.related.engine;
    const now = Date.now();
    const articles = plugin.store.all();
    const live = new Set(articles.map((a) => a.path));

    // 古い記録と、消えた記事の表示回数を片づける
    const since = now - EVENT_DAYS * 86400_000;
    plugin.data.interactions = this.interactions.filter((e) => e.t >= since);
    for (const p of Object.keys(this.impressions)) if (!live.has(p)) delete this.impressions[p];

    // 関心のタグ → 概念・タグ・語のノード
    const tagSeeds = new Map<string, number>();
    for (const tag of plugin.settings.interestTags) {
      const nodes = engine.termNodes(tag, resolveTag(tag));
      for (const n of nodes) tagSeeds.set(n, (tagSeeds.get(n) ?? 0) + 1 / nodes.length);
    }

    // 最近使ったノート：作成・更新の時刻と、最近開いたファイル（新しい順に30分ずつさかのぼる）
    const uses = new Map<string, number[]>();
    const add = (path: string, t: number) => {
      const arr = uses.get(path) ?? [];
      arr.push(t);
      uses.set(path, arr);
    };
    const folder = plugin.settings.folder.replace(/\/+$/, "") + "/";
    for (const f of plugin.app.vault.getMarkdownFiles()) {
      if (f.path.startsWith(folder)) continue;
      add(f.path, f.stat.ctime);
      if (f.stat.mtime - f.stat.ctime > 60_000) add(f.path, f.stat.mtime);
    }
    plugin.app.workspace.getLastOpenFiles().forEach((p, i) => {
      if (!p.startsWith(folder) && plugin.app.vault.getAbstractFileByPath(p) instanceof TFile) add(p, now - i * 1800_000);
    });
    // 活性の高いものだけを出発点にする
    const noteUses = new Map(
      [...uses]
        .map(([p, ts]) => [p, ts, baseLevel(ts.map((t) => ({ t, w: 1 })), now)] as const)
        .sort((a, b) => b[2] - a[2])
        .slice(0, NOTE_SEEDS)
        .map(([p, ts]) => [p, ts]),
    );

    // フィードごとに取り込んだ記事の数（seen の鍵は「フィード id|guid」）
    const ingested = new Map<string, number>();
    for (const k of Object.keys(plugin.data.seen)) {
      const f = k.slice(0, k.indexOf("|"));
      ingested.set(f, (ingested.get(f) ?? 0) + 1);
    }

    const ctx: RankContext = {
      now,
      spread: (seeds) => engine.spread(seeds),
      features: (p) => engine.features(p),
      tagSeeds,
      noteUses,
      interactions: this.interactions,
      impressions: this.impressions,
      ingested,
    };
    const scores = scoreArticles(articles, ctx, DEFAULT_PARAMS);

    // 列ごとに並べる（列は購読の group）
    const groupOf = new Map(plugin.settings.subscriptions.map((s) => [s.id, s.group]));
    const byGroup = new Map<string, typeof articles>();
    for (const a of articles) {
      const g = groupOf.get(a.subId) ?? "";
      const arr = byGroup.get(g) ?? [];
      arr.push(a);
      byGroup.set(g, arr);
    }
    const ranks = new Map<string, number>();
    for (const list of byGroup.values()) {
      orderArticles(list, scores, ctx, DEFAULT_PARAMS).forEach((p, i) => ranks.set(p, i));
      // 長い計算で画面を止めないよう、列ごとに手放す
      await new Promise((r) => window.setTimeout(r, 0));
    }
    this.ranks = ranks;
    this.counted.clear();
    this.trigger("ranked");
  }
}
