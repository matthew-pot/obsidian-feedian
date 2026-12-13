// 共有カタログと、利用者のタグからの購読候補の選び方。
// タグと概念・フィードをつないだネットワーク上のパーソナライズド PageRank で順位を付け、
// 言語ごとの比重に合わせて枠を割り当てる。

import { Graph, personalizedPageRank } from "../graph/graph";
import { CONCEPTS, TERM_INDEX, VOCAB, normalizeTerm, topField } from "./vocab";
import { REGIONAL_FIELDS, regionFactor } from "./regions";

export interface CatalogFeed {
  id: string;
  url: string;
  title: string;
  siteUrl?: string;
  lang: string;
  /** 主な読者の国（ISO 3166-1）。国際的に読まれるものは空 */
  region?: string;
  kind: "article" | "video";
  nature?: string;
  tags: string[];
  fulltext: "feed" | "page" | "none";
  status: "trial" | "active" | "stopped";
  addedAt?: string;
  lastPublished?: string | null;
  /** 運営の主体：state＝政府が運営・管理（編集の独立が法で保障されない）、public＝法で編集の独立が保障された公共メディア。どちらでもなければ無し */
  ownership?: "state" | "public";
  /** 1日あたりの記事の数（確認のときの推定）。多すぎるフィードは一つで列を埋め尽くす */
  perDay?: number;
}

export interface Catalog {
  version: string;
  feeds: CatalogFeed[];
}

export interface LanguageWeight {
  lang: string;
  weight: number;
}

export interface Suggestion {
  feed: CatalogFeed;
  score: number;
  /** 利用者のタグのうち、この候補につながったもの */
  viaTag: string;
  /** 経由した概念 */
  concept: string;
}

/** 利用者のタグ（自由な表記）を概念 id に対応づける。見つからなければ null。 */
export function resolveTag(tag: string): string | null {
  const n = normalizeTerm(tag);
  if (!n) return null;
  const exact = TERM_INDEX.get(n);
  if (exact) return exact;
  // 部分一致（「AI関連」→ AI など）。短すぎる表記は誤って当たるので3文字以上
  let best: string | null = null;
  let bestLen = 0;
  for (const [term, id] of TERM_INDEX) {
    if (term.length < 2) continue;
    if ((n.includes(term) && term.length >= 2) || (term.includes(n) && n.length >= 3)) {
      if (term.length > bestLen) {
        best = id;
        bestLen = term.length;
      }
    }
  }
  return best;
}

function buildGraph(feeds: CatalogFeed[]): Graph {
  const g = new Graph();
  for (const c of VOCAB) {
    g.addNode(`c:${c.id}`);
    if (c.broader) g.addEdge(`c:${c.id}`, `c:${c.broader}`, 1);
    for (const r of c.related ?? []) g.addEdge(`c:${c.id}`, `c:${r}`, 0.5);
  }
  for (const f of feeds) for (const t of f.tags) if (CONCEPTS.has(t)) g.addEdge(`f:${f.id}`, `c:${t}`, 1);
  return g;
}

export interface SuggestOptions {
  languages: LanguageWeight[];
  /** 選ぶ件数の合計 */
  limit: number;
  /** 除外するフィードの URL（購読中・外したもの） */
  exclude?: Set<string>;
  /** 利用者が選んだ国・地域 */
  regions?: readonly string[];
}

export function suggestFeeds(catalog: Catalog, tags: string[], opts: SuggestOptions): Suggestion[] {
  const langs = opts.languages.filter((l) => l.weight > 0);
  const langSet = new Set(langs.map((l) => l.lang));
  const usable = catalog.feeds.filter((f) => f.status !== "stopped" && langSet.has(f.lang) && !opts.exclude?.has(f.url));
  if (usable.length === 0 || tags.length === 0) return [];
  const g = buildGraph(usable);

  // タグごとに歩き、合計する（どのタグから来たかを理由に使う）
  const total = new Map<string, number>();
  const via = new Map<string, { tag: string; score: number }>();
  for (const tag of tags) {
    const concept = resolveTag(tag);
    let seeds: Map<string, number>;
    if (concept) {
      seeds = new Map([[`c:${concept}`, 1]]);
    } else {
      // 語彙にないタグは、フィードの名前に含まれるかで直接つなぐ
      const n = normalizeTerm(tag);
      seeds = new Map(usable.filter((f) => normalizeTerm(f.title).includes(n)).map((f) => [`f:${f.id}`, 1]));
      if (seeds.size === 0) continue;
    }
    const pr = personalizedPageRank(g, seeds, {
      alpha: 0.3,
      iterations: 30,
      stepWeight: (v) => (v.startsWith("c:") ? 1 / Math.max(1, g.degree(v)) : 1),
    });
    for (const [node, s] of pr) {
      if (!node.startsWith("f:")) continue;
      total.set(node, (total.get(node) ?? 0) + s);
      const cur = via.get(node);
      if (!cur || s > cur.score) via.set(node, { tag, score: s });
    }
  }

  const byId = new Map(usable.map((f) => [`f:${f.id}`, f]));
  const ranked: Suggestion[] = [];
  for (const [node, s] of total) {
    const feed = byId.get(node);
    if (!feed || s <= 0) continue;
    const trial = feed.status === "trial" ? 0.85 : 1;
    const regional = feed.tags.some((t) => REGIONAL_FIELDS.has(topField(t)));
    const place = regionFactor(feed.region, opts.regions ?? [], regional);
    const tag = via.get(node)!.tag;
    const c = resolveTag(tag);
    const concept = c && feed.tags.includes(c) ? c : (feed.tags.find((t) => c && isUnder(t, c)) ?? feed.tags[0] ?? "");
    ranked.push({ feed, score: s * trial * place, viaTag: tag, concept });
  }
  ranked.sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return [];
  // 弱すぎる候補は出さない（最上位の5%未満）
  const floor = (ranked[0]?.score ?? 0) * 0.05;
  const strong = ranked.filter((r) => r.score >= floor);

  // 言語ごとの枠：比重に比例して割り当て、各言語の上位から交互に取る
  const sum = langs.reduce((a, l) => a + l.weight, 0);
  const quota = new Map(langs.map((l) => [l.lang, Math.max(1, Math.round((opts.limit * l.weight) / sum))]));
  const perLang = new Map<string, Suggestion[]>();
  for (const r of strong) {
    const arr = perLang.get(r.feed.lang) ?? [];
    arr.push(r);
    perLang.set(r.feed.lang, arr);
  }
  const out: Suggestion[] = [];
  let progressed = true;
  while (out.length < opts.limit && progressed) {
    progressed = false;
    for (const l of langs) {
      const arr = perLang.get(l.lang);
      const q = quota.get(l.lang) ?? 0;
      const taken = out.filter((o) => o.feed.lang === l.lang).length;
      if (arr && arr.length && taken < q && out.length < opts.limit) {
        out.push(arr.shift()!);
        progressed = true;
      }
    }
  }
  // 枠が余った言語の分は、残りの上位で埋める
  if (out.length < opts.limit) {
    const rest = [...perLang.values()].flat().sort((a, b) => b.score - a.score);
    for (const r of rest) {
      if (out.length >= opts.limit) break;
      out.push(r);
    }
  }
  return out;
}

export function isUnder(id: string, ancestor: string): boolean {
  let c = CONCEPTS.get(id);
  while (c) {
    if (c.id === ancestor) return true;
    c = c.broader ? CONCEPTS.get(c.broader) : undefined;
  }
  return false;
}

export interface SearchHit {
  feed: CatalogFeed;
  score: number;
  /** 合った話題（話題で見つかったとき） */
  concept: string;
}

export interface SearchOptions {
  languages: LanguageWeight[];
  regions?: string[];
  limit?: number;
}

function hostOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * カタログを言葉で探す。話題（どの言語の名前・別名でも）・フィード名・ドメインに合うものを、
 * 読む言語と国のものを上にして返す。読まない言語のフィードも、下の方に出す。
 */
export function searchCatalog(catalog: Catalog, query: string, opts: SearchOptions): SearchHit[] {
  const q = normalizeTerm(query);
  if (!q) return [];
  // 話題：表記がそのまま合えば 1、一部が合えば少し下げる（短すぎる語の部分一致は拾わない）
  const conceptScore = new Map<string, number>();
  const note = (id: string, s: number) => conceptScore.set(id, Math.max(conceptScore.get(id) ?? 0, s));
  for (const [term, id] of TERM_INDEX) {
    if (term === q) note(id, 1);
    else if (q.length >= 2 && term.startsWith(q)) note(id, 0.8);
    else if (q.length >= 3 && term.includes(q)) note(id, 0.6);
    else if (term.length >= 3 && q.includes(term)) note(id, 0.5);
  }
  // 名前がそのまま合う話題があれば、一部だけ合う話題（machine learning の learning など）は外す
  const best = Math.max(0, ...conceptScore.values());
  for (const [id, s] of conceptScore) if (s < best * 0.75) conceptScore.delete(id);
  const weights = new Map(opts.languages.filter((l) => l.weight > 0).map((l) => [l.lang, l.weight]));
  const maxWeight = Math.max(1, ...weights.values());
  const hits: SearchHit[] = [];
  for (const feed of catalog.feeds) {
    if (feed.status === "stopped") continue;
    const title = normalizeTerm(feed.title);
    const host = hostOf(feed.siteUrl) || hostOf(feed.url);
    let text = 0;
    if (title === q) text = 1.2;
    else if (title.startsWith(q)) text = 1;
    else if (title.includes(q)) text = 0.85;
    else if (q.length >= 3 && normalizeTerm(host).includes(q)) text = 0.8;
    // 話題：フィードの話題か、その上位の話題が合えば（上位なら少し下げる）
    let topic = 0;
    let concept = "";
    for (const t of feed.tags) {
      for (const [id, s] of conceptScore) {
        const v = t === id ? s : isUnder(t, id) ? s * 0.8 : 0;
        if (v > topic) {
          topic = v;
          concept = t;
        }
      }
    }
    const match = Math.max(text, topic);
    if (match <= 0) continue;
    // 読む言語は比重に応じて上に。読まない言語は下に回す
    const w = weights.get(feed.lang);
    const lang = w ? 0.6 + 0.4 * (w / maxWeight) : 0.3;
    const regional = feed.tags.some((t) => REGIONAL_FIELDS.has(topField(t)));
    const place = Math.min(1.3, Math.max(0.5, regionFactor(feed.region, opts.regions ?? [], regional)));
    const trial = feed.status === "trial" ? 0.9 : 1;
    hits.push({ feed, score: match * lang * place * trial, concept: concept || feed.tags[0] || "" });
  }
  return hits.sort((a, b) => b.score - a.score || a.feed.title.localeCompare(b.feed.title)).slice(0, opts.limit ?? 40);
}
