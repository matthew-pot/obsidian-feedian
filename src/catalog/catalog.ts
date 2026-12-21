// 共有カタログと、利用者のタグからの購読候補の選び方。
// タグと概念・フィードをつないだネットワーク上のパーソナライズド PageRank で順位を付け、
// 言語ごとの比重に合わせて枠を割り当てる。

import { isNewsFeedUrl } from "../feeds/news";
import { Graph, personalizedPageRank } from "../graph/graph";
import { CONCEPTS, NAME_TERMS, TERM_INDEX, VAGUE_TERMS, VOCAB, currentTags, mainTopic, normalizeTerm, topField } from "./vocab";
import { REGIONAL_FIELDS, regionFactor } from "./regions";
import { LANGUAGE_LEAD, PRIORITY_BETA, betaFromLead, rankWeight } from "./priority";

export { PRIORITY_BETA, rankWeight };

export interface CatalogFeed {
  /** 一意でない（YouTube は全部同じ）ので、見分けには url を使う。同梱の一覧には入れない（pack.ts） */
  id?: string;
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
  /** 運営の主体：state＝政府が運営・管理（編集の独立が法で保障されない）、public＝法で編集の独立が保障された公共メディア。どちらでもなければ無し */
  ownership?: "state" | "public";
  /** 通信の遮断で読めない見込みの国（ISO 3166-1）。住んでいる国に当たれば、自動の購読とおすすめから外す（検索には出す） */
  blockedIn?: string[];
  /** 1日あたりの記事の数（確認のときの推定）。多すぎるフィードは一つで列を埋め尽くす */
  perDay?: number;
  /** フィードの無いサイト：更新の見つけ方。url はサイトマップか、記事の並ぶページ */
  watch?: "sitemap" | "page";
  /** 宗教の媒体の、宗教と宗派（"christianity/catholic"、"judaism"、"interfaith" など）。候補で一つの宗教に偏らないように使う */
  tradition?: string;
}

export interface Catalog {
  version: string;
  feeds: CatalogFeed[];
}

const current = new WeakMap<Catalog, Catalog>();
/** 配られたカタログを、この版の分野の分け方で読む（同じカタログには同じものを返す） */
export function currentCatalog(catalog: Catalog): Catalog {
  let c = current.get(catalog);
  if (!c) {
    c = { ...catalog, feeds: catalog.feeds.map((f) => ({ ...f, tags: currentTags(f.tags) })) };
    current.set(catalog, c);
  }
  return c;
}

/** 取りに行った一覧が、カタログとして読める形か */
export function isCatalog(c: unknown): c is Catalog {
  const x = c as Catalog | null;
  return typeof x?.version === "string" && Array.isArray(x.feeds) && x.feeds.every((f) => typeof f?.url === "string" && typeof f.title === "string" && Array.isArray(f.tags));
}

/**
 * 「検索のみ」の一覧（catalog/search-only.json）を読む。利用者が探したときだけ出し、自動の購読にもおすすめにも使わない。
 * feeds.json と分けるのは、この区別を知らない古い版が自動で購読しないように。この版の知らない受け取り方のものは外す
 */
export function searchOnlyCatalog(c: Catalog): Catalog {
  const known = (f: CatalogFeed) => !f.watch || f.watch === "sitemap" || f.watch === "page";
  return currentCatalog({ ...c, feeds: c.feeds.filter(known) });
}

/** 住所のサイト（ホスト名。www. は除く）。住所として読めなければ "" */
function siteOf(url: string | undefined): string {
  try {
    return new URL(url ?? "").hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 記事のページを読んではいけないもの（カタログの fulltext "none"：規約で禁じるか、自動の読み込みを断るサイト）。
 * 購読は、追加したときの fulltext を覚えたままなので、ページを読む前にカタログとも照らし合わせる。
 * ニュースの検索など、別のフィードから届いた同じサイトの記事も、記事のサイトで見分ける
 */
export class ClosedPages {
  private feeds = new Set<string>();
  private sites = new Set<string>();

  constructor(feeds: readonly CatalogFeed[]) {
    for (const f of feeds) {
      if (f.fulltext !== "none") continue;
      this.feeds.add(f.url);
      const site = siteOf(f.siteUrl || f.url);
      if (site) this.sites.add(site);
    }
  }

  /** feedUrl のフィードから届いた記事などで、pageUrl のページを読んではいけないか */
  has(feedUrl: string | undefined, pageUrl: string | undefined): boolean {
    return (!!feedUrl && this.feeds.has(feedUrl)) || this.sites.has(siteOf(pageUrl));
  }
}

export interface LanguageWeight {
  lang: string;
  weight: number;
}

/** 関心のタグの重み（前のタグほど重い） */
export function tagWeight(index: number): number {
  return rankWeight(index, PRIORITY_BETA.tags);
}

/**
 * 自動購読の件数を、タグの優先順位で配る。合計（タグの数 × タグあたりの件数）は変えず、比重 tagWeight に比例させ、
 * 端数は大きいものから足す（最大剰余法）。どのタグにも最低 1 件。例：3 タグ × 3 件 → 4・3・2 件。
 */
export function tagQuotas(count: number, perTag: number): number[] {
  if (count <= 0) return [];
  const total = count * perTag;
  const w = Array.from({ length: count }, (_, i) => tagWeight(i));
  const sum = w.reduce((a, x) => a + x, 0);
  const exact = w.map((x) => Math.max(1, (total * x) / sum));
  const out = exact.map(Math.floor);
  let rest = total - out.reduce((a, n) => a + n, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (rest <= 0) break;
    out[i] = (out[i] ?? 0) + 1;
    rest--;
  }
  return out;
}

/**
 * 読む言語は、並べた順が優先順位。順位から比重を決める：重み = 順位^−β。β は利用者がスライダーで決める配分 lead から求める
 * （既定の 67 なら 2言語で 67% と 33%、3言語で 55%・27%・18%。51 ならほぼ均等、90 なら 90% と 10%）。上の言語ほど多く、下の言語も外れはしない。
 */
export function rankedLanguages(languages: readonly string[], lead: number = LANGUAGE_LEAD.default): LanguageWeight[] {
  const beta = betaFromLead(lead);
  return [...new Set(languages)].map((lang, i) => ({ lang, weight: rankWeight(i, beta) }));
}

/**
 * 保存された言語の設定を、優先順の言語コードの一覧にする。
 * 0.9 までは { lang, weight } の一覧（スライダーの比重）だったので、比重の大きい順に並べ、比重 0 のものは外す。
 */
export function languageOrder(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const items = raw
    .map((x: unknown, i) =>
      typeof x === "string"
        ? { lang: x, weight: Infinity, i }
        : x && typeof x === "object" && typeof (x as { lang?: unknown }).lang === "string"
          ? { lang: (x as { lang: string }).lang, weight: Number((x as { weight?: unknown }).weight ?? 1), i }
          : null,
    )
    .filter((x): x is { lang: string; weight: number; i: number } => !!x && x.weight > 0);
  items.sort((a, b) => (a.weight === b.weight ? a.i - b.i : b.weight - a.weight));
  return [...new Set(items.map((x) => x.lang))];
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
    if (term.length < 2 || VAGUE_TERMS.has(term)) continue;
    if ((n.includes(term) && term.length >= 2) || (term.includes(n) && n.length >= 3 && !NAME_TERMS.has(term))) {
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
  // id は YouTube のフィードでは全部同じになる（URL のクエリを含まない）ので、重ならない URL を点の名前にする
  for (const f of feeds) for (const t of f.tags) if (CONCEPTS.has(t)) g.addEdge(`f:${f.url}`, `c:${t}`, 1);
  return g;
}

export interface SuggestOptions {
  /** 読む言語（優先順） */
  languages: readonly string[];
  /** 言語の配分（2言語のときの1番目の割合 %。priority.ts の LANGUAGE_LEAD） */
  languageLead?: number;
  /** 選ぶ件数の合計 */
  limit: number;
  /** 除外するフィードの URL（購読中・外したもの） */
  exclude?: Set<string>;
  /** 利用者が選んだ国・地域 */
  regions?: readonly string[];
}

/** 選んだ話題を直接持たず、関連の話題を経て届いたフィードの点の割合 */
const INDIRECT = 0.5;

/** 中身のほとんどがチャンネルの分野。動画であることや個人の発信であることを、点を下げる理由にしない */
const CHANNEL_FIELDS = new Set(["vtuber", "streamer"]);

/**
 * 分野そのもの（「ニュース」「テクノロジー」など）を選んだ人に、そのフィードがどれだけ合うか（0〜1）。
 * グラフを歩いた点は話題ごとのフィードの数で割られるので、分野の中では、フィードの少ない狭い話題（機械工学など）ほど高くなる。
 * 広い分野を選んだ人が期待するのはその逆なので、分野を全体として扱う、ほどよく更新される媒体を高くする
 */
export function fieldFit(f: CatalogFeed, field: string): number {
  const own = f.tags.filter((t) => isUnder(t, field));
  if (!own.length) return 0;
  let fit: number;
  if (field === "news") fit = own.includes("general-news") ? 1 : own.includes("world-news") ? 0.8 : 0.5;
  else {
    fit = own.includes(field) ? (own.length > 1 ? 0.75 : 1) : 0.5;
    // 主にほかの分野を扱うフィード（["law", "technology"] など）
    if (!isUnder(f.tags[0] ?? "", field)) fit *= 0.7;
    // 政治も扱うもの（省庁など）は、国ごとの重みが大きく付いて総合的な媒体より前に出てしまう
    else if (field !== "politics-society" && f.tags.some((t) => topField(t) === "politics-society")) fit *= 0.8;
  }
  const channels = CHANNEL_FIELDS.has(field);
  if (f.nature === "official") fit *= 0.8;
  else if (f.nature === "personal" && !channels) fit *= 0.75;
  if (f.kind === "video" && !channels) fit *= 0.8;
  // めったに更新されないものと、一つで列を埋め尽くすもの。この分野のチャンネルは、10日に1本出ていればよい
  if (f.perDay !== undefined && (f.perDay < (channels && f.kind === "video" ? 0.1 : 0.5) || f.perDay > 40)) fit *= 0.7;
  return fit;
}

export function suggestFeeds(catalog: Catalog, tags: string[], opts: SuggestOptions): Suggestion[] {
  const langs = rankedLanguages(opts.languages, opts.languageLead);
  const langSet = new Set(langs.map((l) => l.lang));
  // 国の一覧の先頭を、住んでいる国とみなす。そこで読めない見込みのものは候補にしない
  const home = opts.regions?.[0];
  const usable = catalog.feeds.filter((f) => f.status !== "stopped" && langSet.has(f.lang) && !opts.exclude?.has(f.url) && !(home && f.blockedIn?.includes(home)));
  if (usable.length === 0 || tags.length === 0) return [];
  const g = buildGraph(usable);

  // タグごとに歩き、合計する（どのタグから来たかを理由に使う）
  const total = new Map<string, number>();
  const via = new Map<string, { tag: string; score: number }>();
  for (const [rank, tag] of tags.entries()) {
    const w = tagWeight(rank);
    const concept = resolveTag(tag);
    let seeds: Map<string, number>;
    if (concept) {
      seeds = new Map([[`c:${concept}`, 1]]);
    } else {
      // 語彙にないタグは、フィードの名前に含まれるかで直接つなぐ
      const n = normalizeTerm(tag);
      seeds = new Map(usable.filter((f) => normalizeTerm(f.title).includes(n)).map((f) => [`f:${f.url}`, 1]));
      if (seeds.size === 0) continue;
    }
    const pr = personalizedPageRank(g, seeds, {
      alpha: 0.3,
      iterations: 30,
      stepWeight: (v) => (v.startsWith("c:") ? 1 / Math.max(1, g.degree(v)) : 1),
    });
    if (concept && !CONCEPTS.get(concept)?.broader) {
      // 分野のタグ：歩いて得た点のいちばん高いものを上限に、分野への合い方で付け直す（ほかのタグの点との釣り合いは保つ）
      const inField = usable.filter((f) => f.tags.some((t) => isUnder(t, concept)));
      const top = Math.max(0, ...inField.map((f) => pr.get(`f:${f.url}`) ?? 0));
      for (const f of inField) pr.set(`f:${f.url}`, top * fieldFit(f, concept));
    }
    for (const [node, s] of pr) {
      if (!node.startsWith("f:")) continue;
      total.set(node, (total.get(node) ?? 0) + s * w);
      const cur = via.get(node);
      if (!cur || s * w > cur.score) via.set(node, { tag, score: s * w });
    }
  }

  const byId = new Map(usable.map((f) => [`f:${f.url}`, f]));
  // 選んだ話題（かその下位の話題）を直接持つフィードを、関連の話題を経て届いただけのフィードより先にする。
  // グラフを歩くだけでは、フィードの少ない話題（神経科学など）の1件に点が集まり、
  // フィードの多い話題（政治など）の1件あたりの点は薄まるので、「政治」を選んだ人に神経科学のフィードが先に出ることがある
  const chosen = tags.map((t) => resolveTag(t)).filter((c): c is string => !!c);
  const direct = (f: CatalogFeed) => chosen.length === 0 || f.tags.some((t) => chosen.some((c) => isUnder(t, c)));
  const regionalFeeds = new Set<CatalogFeed>();
  const ranked: Suggestion[] = [];
  for (const [node, s] of total) {
    const feed = byId.get(node);
    if (!feed || s <= 0) continue;
    const trial = feed.status === "trial" ? 0.85 : 1;
    const regional = feed.tags.some((t) => REGIONAL_FIELDS.has(topField(t)));
    if (regional) regionalFeeds.add(feed);
    const place = regionFactor(feed.region, opts.regions ?? [], regional);
    const tag = via.get(node)!.tag;
    const c = resolveTag(tag);
    const concept = c && feed.tags.includes(c) ? c : (feed.tags.find((t) => c && isUnder(t, c)) ?? mainTopic(feed.tags));
    ranked.push({ feed, score: s * trial * place * (direct(feed) ? 1 : INDIRECT), viaTag: tag, concept });
  }
  ranked.sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return [];
  // 弱すぎる候補は出さない（最上位の5%未満）
  const floor = (ranked[0]?.score ?? 0) * 0.05;
  const strong = spreadTraditions(
    spreadRegions(
      ranked.filter((r) => r.score >= floor),
      opts.regions ?? [],
      (f) => regionalFeeds.has(f),
    ),
  );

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
    const rest = strong.filter((r) => !out.includes(r));
    for (const r of rest) {
      if (out.length >= opts.limit) break;
      out.push(r);
    }
  }
  return out;
}

/**
 * 国ごとに違う分野の候補（選んだ国・地域のもの）を、国の優先順位に沿って並べ直す。
 * 点を掛けるだけでは、点の高いフィードを持つ国がいつも先に来て、優先順位が効かない。そこで
 * ① その候補たちが占めていた位置（点）はそのままにし、② どの国のものを入れるかを、国の順位の比重（1、1/2、1/3…）による
 * 議席配分（ドント方式）で決める。2か国なら 2:1 の割合で、1番目の国が先。国の中では点の高い順。
 * 国際的なフィード・選んでいない国のものは動かさない。
 */
export function spreadRegions(list: Suggestion[], regions: readonly string[], regional: (f: CatalogFeed) => boolean): Suggestion[] {
  if (regions.length < 2) return list;
  const counted = (s: Suggestion) => !!s.feed.region && regions.includes(s.feed.region) && regional(s.feed);
  const queues = new Map<string, Suggestion[]>(regions.map((r) => [r, []]));
  for (const s of list) if (counted(s)) queues.get(s.feed.region!)!.push(s);
  const taken = new Map<string, number>();
  const nextRegional = (): Suggestion | undefined => {
    let best: string | null = null;
    let bestValue = -1;
    for (const [rank, r] of regions.entries()) {
      if (!queues.get(r)?.length) continue;
      const v = rankWeight(rank, PRIORITY_BETA.regions) / ((taken.get(r) ?? 0) + 1);
      if (v > bestValue) {
        best = r;
        bestValue = v;
      }
    }
    if (best === null) return undefined;
    taken.set(best, (taken.get(best) ?? 0) + 1);
    return queues.get(best)!.shift();
  };
  // 選んだ国の候補がいた位置に、配分の順で入れ直す（入れた候補は、その位置の点を受け継ぐ）
  return list.map((s) => {
    if (!counted(s)) return s;
    const next = nextRegional()!;
    return next === s ? s : { ...next, score: s.score };
  });
}

/**
 * 宗教の媒体（tradition の付いたもの）を、一つの宗教・宗派に偏らないように並べ直す。
 * 点が同じくらいだと、カタログの並び順や国の重みで、同じ宗教のものばかりが先に来る。そこで spreadRegions と同じく
 * ① その候補たちが占めていた位置（点）はそのままにし、② 入れる候補を、まだ出ていない宗教（"/" の前）から、
 * 同じ宗教の中ではまだ出ていない宗派から選ぶ。どちらも同じなら点の高い順。宗派を問わないもの（"interfaith"）を最初に置く。
 * tradition の無いフィードは動かさない。
 */
export function spreadTraditions(list: Suggestion[]): Suggestion[] {
  const pool = list.filter((s) => s.feed.tradition);
  if (pool.length < 2) return list;
  const religionOf = (t: string) => t.split("/")[0] ?? t;
  // 宗派を問わない宗教の報道（"interfaith"）は、どの宗教にも寄らないので、最初の枠を先に譲る
  const religions = new Map<string, number>([["interfaith", -1]]);
  const traditions = new Map<string, number>();
  const next = (): Suggestion => {
    let best = 0;
    for (let i = 1; i < pool.length; i++) {
      const a = pool[i]!.feed.tradition!;
      const b = pool[best]!.feed.tradition!;
      const byReligion = (religions.get(religionOf(a)) ?? 0) - (religions.get(religionOf(b)) ?? 0);
      if (byReligion < 0 || (byReligion === 0 && (traditions.get(a) ?? 0) < (traditions.get(b) ?? 0))) best = i;
    }
    const s = pool.splice(best, 1)[0]!;
    const t = s.feed.tradition!;
    religions.set(religionOf(t), (religions.get(religionOf(t)) ?? 0) + 1);
    traditions.set(t, (traditions.get(t) ?? 0) + 1);
    return s;
  };
  return list.map((s) => {
    if (!s.feed.tradition) return s;
    const n = next();
    return n === s ? s : { ...n, score: s.score };
  });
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
  /** 名前は合わず、話題も語の一部が合うだけ（「study of war」の war など）。探しているものとは違うことが多い */
  loose?: boolean;
}

export interface SearchOptions {
  /** 読む言語（優先順） */
  languages: readonly string[];
  /** 言語の配分（2言語のときの1番目の割合 %） */
  languageLead?: number;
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
    else if (VAGUE_TERMS.has(term)) continue;
    else if (q.length >= 2 && term.startsWith(q)) note(id, 0.8);
    else if (q.length >= 3 && term.includes(q)) note(id, 0.6);
    else if (term.length >= 3 && q.includes(term)) note(id, 0.5);
  }
  // 名前がそのまま合う話題があれば、一部だけ合う話題（machine learning の learning など）は外す
  const best = Math.max(0, ...conceptScore.values());
  for (const [id, s] of conceptScore) if (s < best * 0.75) conceptScore.delete(id);
  const looseTopic = best < 0.8;
  // ラテン文字の語は、語の頭から合うときだけ「名前が合う」とみなす（ISW が「this week」や「Kiswahili」に合うのは偶然）
  const raw = query.normalize("NFKC").toLowerCase().trim();
  const latin = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u.test(raw);
  const wordStart = new RegExp(`(^|[^\\p{L}\\p{N}])${raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u");
  const weights = new Map(rankedLanguages(opts.languages, opts.languageLead).map((l) => [l.lang, l.weight]));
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
    const named = !latin || title.startsWith(q) || normalizeTerm(host).startsWith(q) || wordStart.test(feed.title.normalize("NFKC").toLowerCase());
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
    // 読む言語は、上に並べた言語ほど上に。読まない言語は下に回す
    const w = weights.get(feed.lang);
    const lang = w ? 0.6 + 0.4 * w : 0.3;
    const regional = feed.tags.some((t) => REGIONAL_FIELDS.has(topField(t)));
    const place = Math.min(1.3, Math.max(0.5, regionFactor(feed.region, opts.regions ?? [], regional)));
    const trial = feed.status === "trial" ? 0.9 : 1;
    // 同じくらい合うなら、フィードのあるものを上に（軽く、早く届く）
    const site = feed.watch || isNewsFeedUrl(feed.url) ? 0.9 : 1;
    hits.push({ feed, score: match * lang * place * trial * site, concept: concept || mainTopic(feed.tags), loose: looseTopic && !(text && named) });
  }
  return hits.sort((a, b) => b.score - a.score || a.feed.title.localeCompare(b.feed.title)).slice(0, opts.limit ?? 40);
}
