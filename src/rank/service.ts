// パーソナライズ順の計算を Obsidian につなぐ。行動の記録、表示の回数、並べ替えの再計算。
// 並びは読んでいるあいだに動くと困るので、計算し直すのは新しい記事が届いたときと、
// 関心のタグや並べ方を変えたときだけにする。

import { Events, debounce } from "obsidian";
import type FeedianPlugin from "../main";
import { resolveTag, tagWeight } from "../catalog/catalog";
import {
  DEFAULT_PARAMS,
  baseLevel,
  classifyDwell,
  orderArticles,
  scoreArticles,
  FEED_HALF_LIFE,
  type EventKind,
  type FeedStat,
  type Interaction,
  type RankArticle,
  type RankContext,
  type RankParams,
  type Scored,
} from "./rank";

const MAX_EVENTS = 5000;
const EVENT_DAYS = 180;
const NOTE_SEEDS = 60;
/** 1つのノートについて覚えておく、開いた時刻の数 */
const NOTE_USES = 8;
const NOTE_PATHS = 300;
/** 同じノートをこの時間内に開き直しても、1回と数える */
const NOTE_GAP = 10 * 60_000;
/** 記事が消えたあとも関心を保つために、記事ごとに覚えておく特徴の数と、語の重みの数 */
const SNAPSHOT = 8;
const SNAPSHOT_TERMS = 24;

/** 保存する形：目にした数・開いた数・最後に更新した時刻 */
export interface StoredFeedStat {
  s: number;
  o: number;
  t: number;
}

function decayed(st: StoredFeedStat, now: number): FeedStat {
  const k = Math.pow(0.5, Math.max(0, now - st.t) / FEED_HALF_LIFE);
  return { shown: st.s * k, opened: st.o * k };
}

export class RankService extends Events {
  /** 記事のパス → 列の中での順位 */
  private ranks = new Map<string, number>();
  /** 評価用：直前の入力を、別のパラメータで並べ直す（列 → 記事のパスの順） */
  orderWith(overrides: Partial<RankParams>): Map<string, string[]> {
    const out = new Map<string, string[]>();
    const last = this.lastInput;
    if (!last) return out;
    for (const [g, list] of last.byGroup) out.set(g, orderArticles(list, last.scores, last.ctx, { ...DEFAULT_PARAMS, ...overrides }));
    return out;
  }

  /**
   * 評価・診断用：直前の入力から、行動の一部（たとえば評価）がなかったものとして並べ直す（列 → 記事のパスの順）。
   * 記録は書き換えない
   */
  orderWithout(kinds: EventKind[]): Map<string, string[]> {
    const out = new Map<string, string[]>();
    const last = this.lastInput;
    if (!last) return out;
    const skip = new Set(kinds);
    const ctx = { ...last.ctx, interactions: last.ctx.interactions.filter((e) => !skip.has(e.k)) };
    const all = [...last.byGroup.values()].flat();
    const scores = scoreArticles(all, ctx, DEFAULT_PARAMS);
    for (const [g, list] of last.byGroup) out.set(g, orderArticles(list, scores, ctx, DEFAULT_PARAMS));
    return out;
  }

  /** 直前の並べ替えの入力（評価・診断用） */
  lastInput: { byGroup: Map<string, RankArticle[]>; scores: Map<string, Scored>; ctx: RankContext } | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  /** 今回の計算以降に数えた表示（同じ記事を何度も数えない） */
  private counted = new Set<string>();
  private opened: { path: string; t: number; pos?: number; expected: number; stream: boolean } | null = null;

  constructor(private plugin: FeedianPlugin) {
    super();
  }

  private get interactions(): Interaction[] {
    return (this.plugin.data.interactions ??= []);
  }
  private get impressions(): Record<string, number> {
    return (this.plugin.data.impressions ??= {});
  }
  private get snapshots(): Record<string, string[]> {
    return (this.plugin.data.eventFeatures ??= {});
  }
  private get termSnapshots(): Record<string, [string, number][]> {
    return (this.plugin.data.eventTerms ??= {});
  }
  private get noteUses(): Record<string, number[]> {
    return (this.plugin.data.noteUses ??= {});
  }
  private get feedStats(): Record<string, StoredFeedStat> {
    return (this.plugin.data.feedStats ??= {});
  }

  private save = debounce(() => void this.plugin.saveAll(), 3000, true);

  /** フィードの観測を足す（古い分は割り引いてから） */
  private bump(feed: string, shown: number, opened: number): void {
    const now = Date.now();
    const cur = this.feedStats[feed];
    const d = cur ? decayed(cur, now) : { shown: 0, opened: 0 };
    this.feedStats[feed] = { s: d.shown + shown, o: d.opened + opened, t: now };
  }

  /** 記事の特徴を覚えておく（記事が上限で消えたあとも、関心の出発点に使う） */
  private snapshot(path: string): void {
    if (!this.plugin.related.isReady) return;
    if (!this.termSnapshots[path]) {
      const v = this.plugin.related.vector(path, SNAPSHOT_TERMS);
      if (v.length) this.termSnapshots[path] = v;
    }
    if (this.snapshots[path]) return;
    const engine = this.plugin.related.engine;
    if (!engine.hasDoc(path)) return;
    const f = engine.specificFeatures(path, SNAPSHOT);
    if (f.length) this.snapshots[path] = f;
  }

  /** 行動を記録する。pos は開いたときの列の中での位置。stream は1列表示で読んだもの */
  log(path: string, kind: EventKind, pos?: number, stream = false): void {
    const a = this.plugin.store.get(path);
    if (!a) return;
    if (kind === "open" || kind === "read" || kind === "bounce") {
      // この記事を初めて開いたときだけ、フィードの観測に数える
      const first = !this.interactions.some((e) => e.p === path && (e.k === "open" || e.k === "read" || e.k === "bounce"));
      const seen = this.impressions[path] !== undefined;
      if (first) this.bump(a.subId, seen ? 0 : 1, kind === "bounce" ? 0 : 1);
    }
    const e: Interaction = { p: path, f: a.subId, k: kind, t: Date.now() };
    if (pos !== undefined) e.r = pos;
    if (stream) e.s = 1;
    this.interactions.push(e);
    if (this.interactions.length > MAX_EVENTS) this.interactions.splice(0, this.interactions.length - MAX_EVENTS);
    this.snapshot(path);
    // 開いた記事は「目にしたが開かなかった」には当たらない
    if (kind !== "bounce") delete this.impressions[path];
    this.save();
  }

  /**
   * ポップアップで記事を開いた（stream なら、1列表示で読む位置に来た）。前に開いていた記事の滞在時間を記録する。
   * 1列表示では記事を上から順に目にするので、位置の補正はしない
   */
  opening(path: string, pos?: number, stream = false): void {
    this.closing();
    if (this.plugin.store.get(path)) this.opened = { path, t: Date.now(), pos: stream ? undefined : pos, expected: 60, stream };
  }

  /** 開いている記事を読むのにかかる見込みの秒数（本文を描いたあとに分かる） */
  expect(path: string, seconds: number): void {
    if (this.opened?.path === path && seconds > 0) this.opened.expected = seconds;
  }

  /** ポップアップを閉じた・別の記事へ移った */
  closing(): void {
    const o = this.opened;
    this.opened = null;
    if (!o) return;
    const kind = classifyDwell((Date.now() - o.t) / 1000, o.expected);
    // 1列表示で通り過ぎただけの記事は、見出しを目にして開かなかったのと同じに数える（関心がないしるしにはしない）
    if (o.stream && kind === "bounce") this.passed(o.path);
    else this.log(o.path, kind, o.pos, o.stream);
  }

  /** 1列表示で、読まずに通り過ぎた記事。フィードの「目にしたが開かなかった」に数える（記事ごとに1回） */
  private passed(path: string): void {
    const a = this.plugin.store.get(path);
    if (!a || this.impressions[path] !== undefined || this.interactions.some((e) => e.p === path)) return;
    this.impressions[path] = 1;
    this.bump(a.subId, 1, 0);
    this.save();
  }

  /** カードが画面に一定時間見えていた（開かなかった記事の「慣れ」と、フィードの観測に使う） */
  impression(path: string): void {
    if (this.counted.has(path)) return;
    const a = this.plugin.store.get(path);
    if (!a || a.read) return;
    this.counted.add(path);
    if (this.impressions[path] === undefined) this.bump(a.subId, 1, 0);
    this.impressions[path] = (this.impressions[path] ?? 0) + 1;
    this.save();
  }

  /** 利用者がノートを開いた */
  noteOpened(path: string): void {
    const now = Date.now();
    const arr = (this.noteUses[path] ??= []);
    const last = arr[arr.length - 1];
    if (last !== undefined && now - last < NOTE_GAP) return;
    arr.push(now);
    if (arr.length > NOTE_USES) arr.splice(0, arr.length - NOTE_USES);
    const paths = Object.keys(this.noteUses);
    if (paths.length > NOTE_PATHS) {
      const lastUse = (p: string) => this.noteUses[p]?.slice(-1)[0] ?? 0;
      paths.sort((x, y) => lastUse(x) - lastUse(y));
      for (const p of paths.slice(0, paths.length - NOTE_PATHS)) delete this.noteUses[p];
    }
    this.save();
  }

  /** ファイルの名前が変わった・消えた */
  renamed(oldPath: string, newPath: string | null): void {
    const uses = this.noteUses[oldPath];
    if (uses) {
      delete this.noteUses[oldPath];
      if (newPath) this.noteUses[newPath] = uses;
    }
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

    // 古い記録を片づける
    const since = now - EVENT_DAYS * 86400_000;
    plugin.data.interactions = this.interactions.filter((e) => e.t >= since);
    for (const p of Object.keys(this.impressions)) if (!live.has(p)) delete this.impressions[p];
    const acted = new Set(this.interactions.map((e) => e.p));
    for (const p of acted) this.snapshot(p);
    for (const p of Object.keys(this.snapshots)) if (!acted.has(p)) delete this.snapshots[p];
    for (const p of Object.keys(this.termSnapshots)) if (!acted.has(p)) delete this.termSnapshots[p];
    const subIds = new Set(plugin.settings.subscriptions.map((s) => s.id));
    for (const f of Object.keys(this.feedStats)) if (!subIds.has(f)) delete this.feedStats[f];

    // 関心のタグ → 概念・タグ・語のノード。並べた順が優先順位なので、前のタグほど重くする
    const tagSeeds = new Map<string, number>();
    for (const [rank, tag] of plugin.settings.interestTags.entries()) {
      const nodes = engine.termNodes(tag, resolveTag(tag));
      for (const n of nodes) tagSeeds.set(n, (tagSeeds.get(n) ?? 0) + tagWeight(rank) / nodes.length);
    }

    // ノートを使った時刻：作成・更新と、実際に開いた時刻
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
    for (const [p, ts] of Object.entries(this.noteUses)) {
      if (!engine.hasDoc(p)) continue;
      for (const t of ts) add(p, t);
    }
    // 活性の高いものだけを出発点にする
    const noteUses = new Map(
      [...uses]
        .map(([p, ts]) => [p, ts, baseLevel(ts.map((t) => ({ t, w: 1 })), now)] as const)
        .sort((a, b) => b[2] - a[2])
        .slice(0, NOTE_SEEDS)
        .map(([p, ts]) => [p, ts]),
    );

    // フィードの更新の間隔（記事の日時の差の中央値）
    const times = new Map<string, number[]>();
    for (const a of articles) {
      const arr = times.get(a.subId) ?? [];
      arr.push(a.published);
      times.set(a.subId, arr);
    }
    const feedGapHours = new Map<string, number>();
    for (const [f, ts] of times) {
      if (ts.length < 3) continue;
      ts.sort((x, y) => x - y);
      const gaps = ts.slice(1).map((t, i) => t - (ts[i] ?? t)).sort((x, y) => x - y);
      feedGapHours.set(f, (gaps[Math.floor(gaps.length / 2)] ?? 0) / 3600_000);
    }

    const ctx: RankContext = {
      now,
      spread: (seeds) => engine.spread(seeds),
      baseline: (p) => engine.baseline(p),
      features: (p) => engine.features(p),
      seedNodes: (p) => (engine.hasDoc(p) ? [`d:${p}`] : engine.existing(this.snapshots[p] ?? [])),
      vector: (p) => {
        const v = plugin.related.vector(p);
        return v.length ? v : (this.termSnapshots[p] ?? []);
      },
      match: (v) => plugin.related.match(v),
      tagSeeds,
      noteUses,
      interactions: this.interactions,
      impressions: this.impressions,
      feedStats: new Map(Object.entries(this.feedStats).map(([f, st]) => [f, decayed(st, now)])),
      feedGapHours,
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
    // 評価・診断用に、直前の入力を覚えておく（並べ方を比べるとき、開発者が使う）
    this.lastInput = { byGroup, scores, ctx };
    const ranks = new Map<string, number>();
    for (const list of byGroup.values()) {
      orderArticles(list, scores, ctx, DEFAULT_PARAMS).forEach((p, i) => ranks.set(p, i));
      // 長い計算で画面を止めないよう、列ごとに手放す
      await new Promise((r) => window.setTimeout(r, 0));
    }
    this.ranks = ranks;
    this.counted.clear();
    this.save();
    this.trigger("ranked");
  }
}
