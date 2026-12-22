// 「似ている記事」の採点。関連度のネットワーク（engine.ts）が意外なつながりを探すのに対し、ここでは話題が同じかを直接比べる。
//
// - 語の重みは BM25 と同じく、出現回数を頭打ちにし、珍しい語ほど重くする（idf）。題名の語は重く数える。
// - 記事どうしの近さは、重みのベクトルの余弦。共通の語だけでなく、片方にしかない語も効く（トベルスキーの対比の考え方）。
// - 訳のある記事は、原文と訳文を別々のベクトルにして、近いほうを採る。言語の違う記事どうしも、訳があれば比べられる。
// - 同じフィードの記事どうしは、そのフィードの中での珍しさも見る（毎回出てくる決まり文句や、フィードの主題そのものを除く）。
// - 基準に届かないものは、数が足りなくても出さない。同じ記事は出さず、同じ出来事の記事は1件にまとめる。
// Obsidian に依存しない。

import { wordsOf } from "./terms";

export interface ArticleInput {
  id: string;
  title: string;
  summary?: string;
  /** 本文（Markdown） */
  body: string;
  lang?: string;
  /** 訳した題名・要約・本文と、その言語 */
  translated?: { title: string; summary?: string; body?: string; lang?: string };
  feed?: string;
  url?: string;
  /** 公開日時（ミリ秒） */
  published?: number;
}

export const SIMILAR_PARAMS = {
  k1: 1.2,
  b: 0.3,
  titleWeight: 3,
  bodyLimit: 6000,
  /** 送りがなで終わる語（「読む」「新しい」など、話題を表しにくい用言）の重み */
  verb: 0.5,
  /** これより遠い記事は出さない */
  minScore: 0.07,
  /** これより近ければ、共通の語を調べずに出す */
  sureScore: 0.18,
  /** その間の記事に求める、共通の語の珍しさの合計（1つの記事にしかない語の珍しさを1とする） */
  minEvidence: 1.95,
  /** 同じ出来事とみなす近さと、公開日の差 */
  sameEvent: 0.35,
  sameEventDays: 3,
};
export type SimilarParams = typeof SIMILAR_PARAMS;

const DAY = 86400_000;
/** フィードの中での珍しさを見るのに要る記事の数 */
const FEED_MIN = 5;

/** 語 → 重みをつけた出現回数 */
interface Face {
  tf: Map<string, number>;
  title: Set<string>;
  length: number;
}

interface Doc {
  input: ArticleInput;
  faces: Face[];
  url: string;
  titleKey: string;
}

interface Vec {
  doc: Doc;
  title: Set<string>;
  w: Map<string, number>;
  norm: number;
}

interface Index {
  byDoc: Map<Doc, Vec[]>;
  postings: Map<string, Vec[]>;
  df: Map<string, number>;
  feeds: Map<string, { size: number; df: Map<string, number> }>;
}

interface Match {
  score: number;
  /** 共通の語と、その寄与 */
  parts: [string, number][];
  /** どちらの題名にもある語があるか */
  titled: boolean;
}

export interface SimilarHit {
  id: string;
  /** 近さ（0〜1） */
  score: number;
  /** 共通の語（文章に出てきたままの形）。よく効いた順 */
  shared: string[];
  /** 同じ出来事を伝えるほかの記事 */
  also: string[];
}

/** Markdown から、読む文章だけを取り出す（画像・リンク先・URL・HTML・コメントを除く） */
export function plainText(md: string): string {
  return md
    .replace(/%%[\s\S]*?%%/g, " ")
    .replace(/<(script|style|iframe)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/!\[\[[^\]]*\]\]/g, " ")
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/\b(?:https?:\/\/|www\.)[^\s<>"'）」]+/gi, " ")
    .replace(/&[a-z]+;|&#\d+;/gi, " ");
}

export class SimilarIndex {
  private docs = new Map<string, Doc>();
  private index: Index | null = null;
  private surfaces = new Map<string, string>();

  constructor(private readonly params: SimilarParams = SIMILAR_PARAMS) {}

  upsert(a: ArticleInput): void {
    // 既読の印などでノートが書き換わっただけなら、作り直さない
    const prev = this.docs.get(a.id);
    if (prev && JSON.stringify(prev.input) === JSON.stringify(a)) return;
    const faces = [this.face(a.title, a.summary, a.body, a.lang)];
    const tr = a.translated;
    if (tr?.title) faces.push(this.face(tr.title, tr.summary, tr.body, tr.lang));
    this.docs.set(a.id, { input: a, faces, url: (a.url ?? "").replace(/[?#].*$/, "").replace(/\/$/, ""), titleKey: a.title.replace(/ \d+$/, "").toLowerCase() });
    this.index = null;
  }

  remove(id: string): void {
    if (this.docs.delete(id)) this.index = null;
  }

  private face(title: string, summary = "", body = "", lang = ""): Face {
    const { titleWeight, bodyLimit } = this.params;
    const tf = new Map<string, number>();
    let length = 0;
    const add = (text: string, weight: number) => {
      for (const { key, surface } of wordsOf(text, lang || "und")) {
        tf.set(key, (tf.get(key) ?? 0) + weight);
        length += weight;
        if (!this.surfaces.has(key)) this.surfaces.set(key, surface);
      }
    };
    add(title, titleWeight);
    const inTitle = new Set(tf.keys());
    const text = plainText(body).slice(0, bodyLimit);
    // 要約は本文の書き出しと同じことが多いので、二重に数えない
    const squash = (s: string) => s.replace(/\s+/g, "");
    const head = plainText(summary);
    if (!squash(text).includes(squash(head).slice(0, 60))) add(head, 1);
    add(text, 1);
    return { tf, title: inTitle, length };
  }

  private build(): Index {
    if (this.index) return this.index;
    const { k1, b, verb } = this.params;
    const n = this.docs.size;
    const df = new Map<string, number>();
    const feeds: Index["feeds"] = new Map();
    let total = 0;
    let count = 0;
    for (const { input, faces } of this.docs.values()) {
      const keys = new Set(faces.flatMap((f) => [...f.tf.keys()]));
      for (const k of keys) df.set(k, (df.get(k) ?? 0) + 1);
      for (const f of faces) total += f.length;
      count += faces.length;
      if (!input.feed) continue;
      const feed = feeds.get(input.feed) ?? { size: 0, df: new Map<string, number>() };
      feed.size++;
      for (const k of keys) feed.df.set(k, (feed.df.get(k) ?? 0) + 1);
      feeds.set(input.feed, feed);
    }
    const average = total / Math.max(1, count) || 1;
    const index: Index = { byDoc: new Map(), postings: new Map(), df, feeds };
    for (const doc of this.docs.values()) {
      const own: Vec[] = [];
      for (const f of doc.faces) {
        const vec: Vec = { doc, title: f.title, w: new Map(), norm: 0 };
        let square = 0;
        for (const [k, c] of f.tf) {
          const d = df.get(k)!;
          let x = idf(n, d) * ((c * (k1 + 1)) / (c + k1 * (1 - b + (b * f.length) / average)));
          if (/[\u3040-\u309f]$/.test(k)) x *= verb;
          square += x * x;
          // 1つの記事にしかない語は、近さの分母（食い違い）にだけ効く
          if (d < 2) continue;
          vec.w.set(k, x);
          const list = index.postings.get(k);
          if (list) list.push(vec);
          else index.postings.set(k, [vec]);
        }
        vec.norm = Math.sqrt(square) || 1;
        own.push(vec);
      }
      index.byDoc.set(doc, own);
    }
    return (this.index = index);
  }

  /** 語の重みの割引。同じフィードの記事どうしで、そのフィードではありふれた語ほど小さい */
  private damping(a: Doc, b: Doc): ((k: string) => number) | null {
    const { feeds, df } = this.build();
    const feed = a.input.feed && a.input.feed === b.input.feed ? feeds.get(a.input.feed) : undefined;
    if (!feed || feed.size < FEED_MIN) return null;
    return (k) => Math.min(1, idf(feed.size, feed.df.get(k) ?? 0) / idf(this.docs.size, df.get(k) ?? 1));
  }

  /** 2つの記事の近さと、共通の語の寄与 */
  private compare(a: Doc, b: Doc): Match {
    const { byDoc } = this.build();
    const damp = this.damping(a, b);
    let best: Match = { score: 0, parts: [], titled: false };
    for (const q of byDoc.get(a)!)
      for (const v of byDoc.get(b)!) {
        const parts: [string, number][] = [];
        let dot = 0;
        for (const [k, w] of q.w) {
          const x = v.w.get(k);
          if (x === undefined) continue;
          const p = w * x * (damp?.(k) ?? 1);
          parts.push([k, p]);
          dot += p;
        }
        const score = dot / (q.norm * v.norm);
        if (score > best.score) best = { score, parts, titled: parts.some(([k]) => q.title.has(k) && v.title.has(k)) };
      }
    return best;
  }

  /** 出してよい近さか。中くらいの近さなら、ありふれた語がたまたま重なっただけでないかを確かめる */
  private relevant({ score, parts, titled }: Match): boolean {
    const { minScore, sureScore, minEvidence } = this.params;
    if (score < minScore || parts.length < 2) return false;
    if (score >= sureScore) return true;
    const { df } = this.build();
    const n = this.docs.size;
    const rarity = parts.map(([k]) => idf(n, df.get(k) ?? n)).sort((x, y) => y - x);
    return titled && rarity.slice(0, 5).reduce((sum, x) => sum + x, 0) >= minEvidence * idf(n, 1);
  }

  /** 同じ記事（別のフィードから届いたもの）か */
  private same(a: Doc, b: Doc): boolean {
    if (a.url && a.url === b.url) return true;
    return a.titleKey.length >= 12 && a.titleKey === b.titleKey && near(a, b, 1);
  }

  /**
   * 記事の語の重み（長さ 1 にそろえた値）を、重いものから limit 語。原文と訳文の重い方を採る。
   * 記事が消えたあとも関心の出発点に使えるよう、保存できる形で返す
   */
  vector(id: string, limit = 40): [string, number][] {
    const doc = this.docs.get(id);
    if (!doc) return [];
    const w = new Map<string, number>();
    for (const v of this.build().byDoc.get(doc)!)
      for (const [k, x] of v.w) {
        const y = x / v.norm;
        if (y > (w.get(k) ?? 0)) w.set(k, y);
      }
    return [...w]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([k, x]): [string, number] => [k, Math.round(x * 1000) / 1000]);
  }

  /** 語の重み（vector の形）と各記事の近さ（余弦）。共通の語がない記事は入らない */
  match(vec: [string, number][]): Map<string, number> {
    const { postings } = this.build();
    const dot = new Map<Vec, number>();
    for (const [k, w] of vec) for (const v of postings.get(k) ?? []) dot.set(v, (dot.get(v) ?? 0) + w * v.w.get(k)!);
    const out = new Map<string, number>();
    for (const [v, x] of dot) {
      const s = x / v.norm;
      const id = v.doc.input.id;
      if (s > (out.get(id) ?? 0)) out.set(id, s);
    }
    return out;
  }

  /** 公開日時（分からなければ undefined） */
  published(id: string): number | undefined {
    return this.docs.get(id)?.input.published;
  }

  /** 基準に届いた記事を、近い順に返す */
  query(id: string, limit = 3): SimilarHit[] {
    const src = this.docs.get(id);
    if (!src) return [];
    const { minScore, sameEvent, sameEventDays } = this.params;
    const { byDoc, postings } = this.build();
    // まず、フィードごとの割引をしない近さ（上限になる）で候補を絞る
    const upper = new Map<Doc, number>();
    for (const q of byDoc.get(src)!) {
      const dot = new Map<Vec, number>();
      for (const [k, w] of q.w) for (const v of postings.get(k) ?? []) dot.set(v, (dot.get(v) ?? 0) + w * v.w.get(k)!);
      for (const [v, x] of dot) {
        const s = x / (q.norm * v.norm);
        if (v.doc !== src && s >= minScore && s > (upper.get(v.doc) ?? 0)) upper.set(v.doc, s);
      }
    }
    const ranked = [...upper.keys()]
      .filter((d) => !this.same(src, d))
      .map((doc) => ({ doc, ...this.compare(src, doc) }))
      .filter((h) => this.relevant(h))
      .sort((x, y) => y.score - x.score);
    const out: { doc: Doc; hit: SimilarHit }[] = [];
    for (const { doc, score, parts } of ranked) {
      if (out.some((o) => this.same(o.doc, doc))) continue;
      const twin = out.find((o) => near(o.doc, doc, sameEventDays) && this.compare(o.doc, doc).score >= sameEvent);
      if (twin) {
        twin.hit.also.push(doc.input.id);
        continue;
      }
      if (out.length >= limit) continue;
      const shared = parts.sort((x, y) => y[1] - x[1]).map(([k]) => this.surfaces.get(k) ?? k);
      out.push({ doc, hit: { id: doc.input.id, score, shared, also: [] } });
    }
    return out.map((o) => o.hit);
  }
}

function near(a: Doc, b: Doc, days: number): boolean {
  const [x, y] = [a.input.published, b.input.published];
  return x === undefined || y === undefined || Math.abs(x - y) <= days * DAY;
}

function idf(n: number, d: number): number {
  return Math.log(1 + (n - d + 0.5) / (d + 0.5));
}
