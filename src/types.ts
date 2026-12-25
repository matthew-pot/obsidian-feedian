import type { Interaction } from "./rank/rank";
import type { XNames } from "./feeds/x";
import type { XSpend } from "./feeds/x-spend";
import type { StoredFeedStat } from "./rank/service";

export interface Subscription {
  id: string;
  url: string;
  /** フィード自身の題（購読したときのもの） */
  title: string;
  /** 利用者が付けた名前（あれば title の代わりに出す。空なら title） */
  name?: string;
  siteUrl?: string;
  lang?: string;
  kind: "article" | "video";
  /** 列（分野の概念 id、または利用者が付けた名前）。空なら「その他」 */
  group: string;
  /**
   * 利用者がこのフィードを別の列へ移したとき、その前の列（移していなければ無い）。
   * あれば、記事を話題の列に振り分けず、必ず group の列に入れる。移した先の列を外したら、ここへ戻す
   */
  movedFrom?: string;
  /** group のほかに、このフィードを入れている列（利用者がコピーして貼り付けたもの）。購読と記事は一つのまま、両方の列に出す */
  also?: string[];
  /** フィードに全文があるか（カタログの値。手動のものは自動判定） */
  fulltext?: "feed" | "page" | "none";
  /** カタログから自動で登録したときの、もとのタグ */
  fromTag?: string;
  etag?: string;
  lastModified?: string;
  lastFetched?: number;
  lastError?: string;
  /** X：前回取り込んだいちばん新しい投稿の id（次はそれより新しいものだけを取る） */
  sinceId?: string;
  /**
   * フィードの無いサイト：更新の見つけ方。sitemap：サイトマップ（url はサイトマップ）、page：ページの記事のリンク（url はそのページ）、
   * news：Google ニュースと Bing ニュースの site: 検索（url は Google ニュースの RSS）。無ければふつうのフィード
   */
  watch?: "sitemap" | "page" | "news";
}

/** claude：利用者の端末の Claude Code（デスクトップ版だけ） */
export type ClaudeEffort = "low" | "medium" | "high" | "xhigh" | "max";

export type TranslationProvider = "none" | "deepl" | "google" | "proton" | "claude" | "codex" | "gateway" | "local";
/** ウェブでフィードを探すのに使う AI（auto：翻訳に使っている AI、なければ使えるもの） */
export type SearchEngine = "auto" | "claude" | "codex" | "gateway";
/** 記事について聞く AI（auto：使えるものを Claude Code・Codex・ゲートウェイ・ローカルの順に選ぶ） */
export type AskEngine = "auto" | "claude" | "codex" | "gateway" | "local";

export interface FeedianSettings {
  folder: string;
  /** 記事のフォルダを Obsidian の「除外するファイル」に入れて、検索などに出さない（src/ignore.ts） */
  hideFromSearch: boolean;
  /** Feedian が「除外するファイル」に足したもの（外すときに、利用者が入れたものを消さないため） */
  ignoreAdded: string | null;
  /** 記事のノートの上限。超えると古いものから削除（保存したものと、他のノートからリンクされたものは残す） */
  maxArticles: number;
  refreshMinutes: number;
  /** 最低限表示する列の数。画面が狭くても、列を細くしてこの数は並べる。0 なら自動（画面の幅に入るだけ） */
  minColumns: number;
  /** カードの見た目。large：サムネイルが大きいカード、compact：小さなサムネイルとタイトルだけの細長いカード */
  cardStyle: "large" | "compact";
  /** カードの吹き出し（題の全文と概要文）の背景。opaque：不透明、translucent：後ろの画面がぼけて透ける */
  tipStyle: "opaque" | "translucent";
  /** フィードに画像の無い記事は、記事のページの代表の画像（og:image など）をサムネイルにする */
  pageThumbnails: boolean;
  /** 元の記事を開く先。auto：Obsidian の設定に従う、internal：Web ビューア、external：既定のブラウザ（src/browser.ts） */
  openOriginalIn: "auto" | "internal" | "external";
  /** openOriginalIn にかかわらず、外部ブラウザで開くサイト（Web ビューアでは認証を通らないサイト。src/web/blocked.ts） */
  externalSites: string[];
  /** タグの欄の下に、購読中のフィードをジャンルのフォルダごとに並べる（ブックマークバーのように） */
  showFeedBar: boolean;
  /** 読み方。columns：列に並べる、stream：1列に全文を並べて続けて読む（src/view/stream.ts） */
  readingMode: "columns" | "stream";
  /** 1列モードで並べる記事。all：すべての列を混ぜる、column：列ごと */
  streamScope: "all" | "column";
  /** カードの表示で並べる記事。column：分野ごとの列、all：全フィードの記事を混ぜて、画面いっぱいの格子に */
  cardScope: "all" | "column";
  /** 見せる記事の種類。all：区別しない、text：動画以外、video：動画（YouTube など）だけ */
  mediaFilter: "all" | "text" | "video";
  /** 列の中の並べ方。time：届いた順（新しい順）、personal：関心に合う順 */
  sortOrder: "time" | "personal";
  /** 列の並び順（group の配列） */
  columnOrder: string[];
  /** 利用者が付けた列の名前（列のキー → 名前） */
  columnNames: Record<string, string>;
  /** 利用者が足した列（概念の id、"video"、"word:言葉"）。記事は最初に当てはまる列に入る（src/view/columns.ts） */
  customColumns: string[];
  /** 最初の列を一度用意したか（src/starter.ts）。全部外した人に、もう一度入れないため */
  starterOffered: boolean;
  /** 列の右端に、自分で選ぶための空の列を出す（画面の幅が足りなくても）。列を足すか、空の列を外すと消える */
  freeColumn: boolean;
  subscriptions: Subscription[];
  /** 自動登録のもとになるタグ */
  interestTags: string[];
  autoRegister: boolean;
  feedsPerTag: number;
  /** 購読する言語。並べた順が優先順位（上の言語ほど多く購読する。比重は catalog.ts の rankedLanguages） */
  languages: string[];
  /** 言語の配分：上の言語にどれだけ寄せるか。2言語のときの1番目の割合（%）で持つ（51〜90。priority.ts の LANGUAGE_LEAD） */
  languageLead: number;
  /** 自分の国や、関心のある国・地域（ISO 3166-1 の国コード）。並べた順が優先順位。国ごとに違う話題のフィードを選ぶのに使う */
  regions: string[];
  /** 言語と国・地域を、利用者が一度確かめたか（まだなら、リーダーを開いたときに選ぶ画面を出す） */
  localeConfirmed: boolean;
  /** 利用者が外した、カタログのフィードの URL（再び自動登録しない） */
  dismissedFeeds: string[];
  catalogAutoUpdate: boolean;
  /** X（利用者自身の X の API の鍵。OAuth 1.0a のユーザーの認証） */
  x: {
    apiKey: string;
    apiSecret: string;
    accessToken: string;
    accessSecret: string;
    /** X を取りに行く間隔（分）。速報性が大事で、費用は読んだ投稿の数で決まるので、ふつうのフィードとは別に短くする */
    refreshMinutes: number;
    /** 1回に取る投稿の数の上限 */
    maxPosts: number;
    /** X の月の費用の上限（ドル）。見積もりがこれに達したら、翌月まで X を読まない。0 なら上限なし */
    monthlyLimit: number;
    /** 自分のアカウントの id（ホームのタイムラインに要る。一度調べたら覚えておく） */
    meId: string;
  };
  /** 記事について AI に聞く（src/ask.ts・src/view/ask-panel.ts）。ポップアップの欄で変えても、ここが変わる */
  ask: {
    engine: AskEngine;
    /** AI ごとのモデル。空ならその AI の既定（ゲートウェイとローカルは、翻訳の設定のモデル） */
    models: Partial<Record<Exclude<AskEngine, "auto">, string>>;
    /** AI ごとの思考量。空なら AI の既定（ローカルには無い） */
    efforts: Partial<Record<Exclude<AskEngine, "auto">, string>>;
  };
  translation: {
    provider: TranslationProvider;
    /** DeepL か Google のキー */
    apiKey: string;
    /** Proton のキー。サービスを切り替えたとき、ほかの会社のキーを送らないように分けておく */
    protonKey: string;
    /** 訳す先の言語（空なら Obsidian の表示言語） */
    target: string;
    autoTitles: boolean;
    /** 記事を開いたとき、他の言語なら本文を自動で翻訳する */
    autoFullText: boolean;
    /** Feedian から Web ビューアで開いた元の記事を、他の言語なら自動で翻訳する（src/web/translator.ts） */
    autoOriginal: boolean;
    /** Claude Code の場所（空なら、よくある場所から探す） */
    claudePath: string;
    /** Claude Code で使うモデル（haiku・sonnet・opus。空なら Claude Code の既定） */
    claudeModel: string;
    /** Claude Code の思考量 */
    claudeEffort: ClaudeEffort;
    /** Codex の場所（空なら、よくある場所から探す） */
    codexPath: string;
    /** Codex で使うモデル（空なら Codex の既定） */
    codexModel: string;
    /** API ゲートウェイ（OpenAI 互換）の URL（/chat/completions の手前まで） */
    gatewayUrl: string;
    gatewayKey: string;
    gatewayModel: string;
    /** ゲートウェイにウェブ検索を頼む（web_search_options） */
    gatewayWebSearch: boolean;
    /** ローカル LLM のサーバー（OpenAI 互換。/chat/completions の手前まで）。例：Ollama は http://localhost:11434/v1 */
    localUrl: string;
    /** ローカル LLM のモデル */
    localModel: string;
    /** ローカル LLM の API キー（求めるサーバーだけ） */
    localKey: string;
    /** 自動翻訳には遅すぎると判定した、サーバーとモデル（ai.ts の LOCAL_MIN_CHARS_PER_SEC）。手動の翻訳には使う */
    localSlow: { url: string; model: string; charsPerSec: number } | null;
    /** ウェブでフィードを探すのに使う AI */
    searchEngine: SearchEngine;
  };
}

export interface FeedianData {
  settings: FeedianSettings;
  /** 済ませた設定の移行（loadAll を参照） */
  settingsVersion?: number;
  /** 取り込んだ記事の guid（削除した記事を再び取り込まないため）。値は取り込んだ時刻 */
  seen: Record<string, number>;
  /** 取得した新しいカタログ（自動更新を有効にしたときだけ）。圧縮して置く（catalog/pack.ts の PackedCatalog） */
  remoteCatalog?: unknown;
  /** 取得した新しい「検索のみ」の一覧 */
  remoteSearchOnly?: unknown;
  /** 記事への行動の記録（パーソナライズ順に使う） */
  interactions?: Interaction[];
  /** 記事を目にしたが開かなかった回数 */
  impressions?: Record<string, number>;
  /** 行動のあった記事の特徴（記事が消えたあとも関心を保つため） */
  eventFeatures?: Record<string, string[]>;
  /** 行動のあった記事の語の重み（記事が消えたあとも、おすすめ順の関心に使う） */
  eventTerms?: Record<string, [string, number][]>;
  /** ノートを開いた時刻 */
  noteUses?: Record<string, number[]>;
  /** フィードごとの、目にした記事の数と開いた数 */
  feedStats?: Record<string, StoredFeedStat>;
  /** サイト（ホスト名）ごとのファビコンの URL。"" は見つからなかったもの */
  favicons?: Record<string, string>;
  /** X の投稿者の名前（id ごと）。問い合わせるたびに課金されるので覚えておく */
  xNames?: XNames;
  /** X の今月の費用の見積もり */
  xSpend?: XSpend;
  /** 評価（Good・Bad）の説明の通知を出したか（最初の1回だけ出す） */
  ratingHintShown?: boolean;
  /** 元の記事の自動翻訳を、最初の1回の確認で許した（以後は確認しない） */
  webTranslateOk?: boolean;
}

/** 利用者の評価 */
export type Rating = "good" | "bad";

/** 記事のノートの frontmatter から読む情報 */
export interface ArticleMeta {
  path: string;
  title: string;
  subId: string;
  feedTitle: string;
  url: string;
  published: number;
  lang: string;
  thumbnail: string;
  /** 記事のページから画像を探したか（"found"・"none"。空ならまだ） */
  thumbPage: string;
  summary: string;
  /** 要約の無い記事で、本文の冒頭を探したか（"found"：summary は本文の冒頭、"none"：見つからなかった。空ならまだか、フィードの要約がある） */
  summaryPage: string;
  titleTr: string;
  summaryTr: string;
  /** 訳文（title_tr・summary_tr・本文の訳）の言語。空なら古い記事（言語は記録していない） */
  trLang: string;
  read: boolean;
  saved: boolean;
  /** 利用者が隠した記事（X。既読にして列から外す）。プロパティ hidden: true */
  hidden?: boolean;
  /** 利用者の評価（Good・Bad）。付けていなければ undefined。外には出さず、並び順だけに使う */
  rating?: Rating;
  fulltext: string;
  video: string;
}
