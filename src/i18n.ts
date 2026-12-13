// 表示の文言。英語（en）が基準で、13言語に訳してある（日本語はこのファイル、他は locales/）。
// 訳のない文言は英語を使う。

import type { DateStyle } from "./view/time";
import ko from "./locales/ko";
import zhHans from "./locales/zh-Hans";
import zhHant from "./locales/zh-Hant";
import es from "./locales/es";
import ptBR from "./locales/pt-BR";
import ar from "./locales/ar";
import hi from "./locales/hi";
import id from "./locales/id";
import fr from "./locales/fr";
import de from "./locales/de";
import it from "./locales/it";

const en = {
  "view.title": "Feedian",
  "view.empty": "No feeds yet. Add a feed, or set your interest tags in the settings to subscribe from the catalog.",
  "view.addFeed": "Add feed",
  "view.refresh": "Refresh",
  "view.settings": "Feedian settings",
  "cmd.settings": "Open settings",
  "view.status": "{columns} columns · {unread} unread",
  "view.range": "Columns {from}–{to} of {total}",
  "view.otherGroup": "Other",
  "view.sliderLabel": "Visible columns",
  "view.sortPersonal": "For you",
  "view.sortTime": "Newest first",
  "view.toSortPersonal": "Sort by your interests",
  "view.toSortTime": "Sort by arrival",
  "cmd.toggleSort": "Switch between newest first and sorting by your interests",
  "settings.sortOrder": "Order of articles",
  "settings.sortOrderDesc": "Sorting by your interests puts articles close to your interest tags, recent notes and the articles you read first. It learns from what you open, read to the end, save and skip. Nothing leaves your device.",
  "settings.sortPersonal": "By your interests",
  "settings.sortTime": "Newest first",
  "view.cardCompact": "Compact cards",
  "view.cardLarge": "Large cards",
  "cmd.toggleCardStyle": "Switch between large and compact cards",
  "settings.cardStyle": "Card style",
  "settings.cardStyleDesc": "Compact cards show only a small thumbnail and the title, so more articles fit.",
  "settings.cardLarge": "Large (thumbnail and summary)",
  "settings.cardCompact": "Compact (small thumbnail and title)",
  "view.expand": "Expand this column",
  "view.collapse": "Back to all columns",
  "view.hint.switchGenre": "Other column",
  "view.hint.collapse": "All columns",
  "view.columnEmpty": "No articles yet",
  "view.hint.move": "Move",
  "view.hint.open": "Open",
  "view.hint.original": "Original",
  "view.hint.save": "Save",
  "view.hint.read": "Read",
  "view.hint.slide": "Slide",
  "view.hint.translate": "Translate",
  "card.saved": "Saved",
  "card.video": "Video",
  "popup.close": "Close",
  "popup.save": "Save",
  "popup.saved": "Saved",
  "popup.original": "Read the original",
  "popup.translate": "Translate",
  "popup.translateTo": "Translate into",
  "settings.targetAuto": "Obsidian's language ({lang})",
  "settings.regions": "Countries and regions",
  "settings.regionsDesc": "Your own country and any others you follow. Even in one language, interests differ by country: politics, sports, business and local news from the countries you choose come first, and those from other countries are left out. International sources, such as most technology and science sites, are not affected.",
  "settings.regionsNone": "None chosen: feeds from every country are treated alike.",
  "settings.addRegion": "Add a country or region",
  "cmd.locale": "Choose languages and countries",
  "view.locale": "Languages and countries you read",
  "view.noRegions": "Choose countries",
  "locale.title": "Languages and countries",
  "locale.intro": "Feedian subscribes to feeds in these languages, putting first those from the countries and regions you choose.",
  "locale.introFirst": "First, tell Feedian which languages you read and which countries and regions you follow. Interests differ by country even in one language: news, politics and sports from the US, the UK and India are not the same. You can change this at any time from the button at the top of the reader.",
  "locale.languages": "Languages you read",
  "locale.languagesDesc": "The slider sets how much of each language you want.",
  "locale.addLanguage": "Add a language…",
  "locale.regions": "Countries and regions you follow",
  "locale.regionsDesc": "Your own country and any others you are interested in, even ones you do not live in. You can choose several.",
  "locale.noRegions": "None chosen: feeds from every country are treated alike.",
  "locale.quickAdd": "Main countries for your languages:",
  "locale.addRegion": "Add another country or region…",
  "locale.save": "Save",
  "locale.cancel": "Cancel",
  "notice.localeRemoved": "Feedian: unsubscribed from {count} feeds that no longer match your languages and countries.",
  "popup.showOriginal": "Show original",
  "popup.loadingFull": "Loading the full article…",
  "popup.fullFailed": "Could not load the full article. Showing the text from the feed.",
  "popup.minutes": "{n} min read",
  "popup.relatedNotes": "Notes in your vault",
  "popup.bridge": "Unexpected connection",
  "popup.bridgeHint": "A note from a different cluster of your notes",
  "popup.similar": "Similar articles",
  "popup.noRelated": "No related notes found",
  "popup.indexing": "Indexing your vault…",
  "popup.footnote": "Relatedness comes from a random walk with restart (personalized PageRank) over a network of articles, notes, words and concepts. Common words count less.",
  "why.shared": "Shared: {items}",
  "why.path": "Via {items}",
  "why.mention": "Mentioned in the article",
  "why.term": "“{term}”",
  "why.sep": ", ",
  "notice.translateNoKey": "Choose a translation service in the Feedian settings first.",
  "notice.translateFailed": "Translation failed: {error}",
  "notice.refreshed": "Feedian: {count} new articles",
  "notice.autoRegistered": "Feedian: subscribed to {count} feeds from the catalog",
  "notice.feedAdded": "Subscribed to {title}",
  "notice.feedFailed": "Could not add the feed: {error}",
  "notice.noFeedFound": "No feed was found at this address.",
  "notice.marked": "{state}",
  "notice.savedOn": "Saved",
  "notice.savedOff": "Removed from saved",
  "notice.readOn": "Marked as read",
  "notice.readOff": "Marked as unread",
  "modal.add.title": "Add a feed",
  "modal.add.url": "Feed, site or YouTube channel URL",
  "modal.add.column": "Column",
  "modal.add.columnDesc": "A field from the catalog, or any name",
  "modal.add.submit": "Subscribe",
  "modal.suggest.title": "Feeds from the catalog",
  "modal.suggest.desc": "Matched to your interest tags and languages.",
  "modal.suggest.none": "No matching feeds. Check your interest tags and languages.",
  "modal.suggest.subscribe": "Subscribe",
  "modal.suggest.via": "Tag “{tag}” → {concept}",
  "cmd.open": "Open reader",
  "cmd.refresh": "Refresh feeds",
  "cmd.add": "Add feed",
  "cmd.suggest": "Show feeds from the catalog for my tags",
  "cmd.openArticle": "Open selected article",
  "cmd.closeArticle": "Close article",
  "cmd.viewOriginal": "View original",
  "cmd.next": "Next article",
  "cmd.prev": "Previous article",
  "cmd.save": "Save or unsave article",
  "cmd.read": "Mark article as read or unread",
  "cmd.translate": "Translate article or show original",
  "settings.reading": "Reading",
  "settings.folder": "Article folder",
  "settings.folderDesc": "Each article is saved as a note in this folder.",
  "settings.max": "Maximum number of articles",
  "settings.maxDesc": "Above this, the oldest articles are deleted. Saved articles and articles linked from other notes are kept.",
  "settings.refresh": "Refresh interval (minutes)",
  "settings.columns": "Visible columns",
  "settings.columnsDesc": "Use the slider above the columns to see the rest.",
  "settings.subscriptions": "Subscriptions",
  "settings.unsubscribe": "Unsubscribe",
  "settings.catalog": "Catalog and interest tags",
  "settings.tags": "Interest tags",
  "settings.tagsDesc": "Comma-separated, in any language (for example: machine learning, 読書, Spiele). Feeds from the catalog are subscribed automatically.",
  "settings.autoRegister": "Subscribe automatically",
  "settings.autoRegisterDesc": "Subscribe to matching feeds from the catalog when your tags change.",
  "settings.perTag": "Feeds per tag",
  "settings.languages": "Languages",
  "settings.languagesDesc": "Languages to subscribe in, with a share for each. For example, Japanese 60 and English 40.",
  "settings.addLanguage": "Add language",
  "settings.remove": "Remove",
  "settings.catalogUpdate": "Update the catalog from GitHub",
  "settings.catalogUpdateDesc": "Downloads the latest catalog once a day from the Feedian repository on GitHub. Off: the catalog bundled with the plugin is used.",
  "settings.showSuggestions": "Show matching feeds",
  "settings.translation": "Translation",
  "settings.provider": "Translation service",
  "settings.providerDesc": "DeepL and Google use your own API key; Claude Code uses your own Claude sign-in. Article text is sent to the service you choose.",
  "settings.providerNone": "None",
  "settings.apiKey": "API key",
  "settings.providerClaude": "Claude Code (AI)",
  "settings.claudePath": "Location of Claude Code",
  "settings.claudePathAuto": "Find automatically",
  "settings.claudeFound": "Found: {path}. Translation uses your Claude Code sign-in and plan. Claude Code runs with no tools, so text in an article cannot make it do anything other than translate.",
  "settings.claudeMissing": "Claude Code was not found. Install it, or enter the full path to the claude command.",
  "settings.claudeModel": "Model",
  "settings.claudeModelDesc": "Haiku is fast and inexpensive, and is enough for most translations. Sonnet and Opus translate more carefully, but take longer and use more of your plan.",
  "settings.claudeModelDefault": "Claude Code default",
  "settings.claudeEffort": "Thinking",
  "settings.claudeEffortDesc": "How much Claude thinks before translating. More thinking can help with difficult text, but takes longer.",
  "settings.effortLow": "Low",
  "settings.effortMedium": "Medium",
  "settings.effortHigh": "High",
  "settings.effortXhigh": "Very high",
  "settings.effortMax": "Maximum",
  "settings.autoFullText": "Translate the full text when opening an article",
  "settings.autoFullTextDesc": "Articles in other languages open translated. Press T to switch to the original. Translations are saved in the article note and reused.",
  "settings.target": "Translate into",
  "settings.targetDesc": "The language of the original is detected automatically. You can also change this from the language menu in the article popup.",
  "settings.autoTitles": "Translate titles and summaries automatically",
  "settings.autoTitlesDesc": "Titles and summaries of articles in other languages are translated when they are fetched.",
} as const;

export type MessageKey = keyof typeof en;

const ja: Partial<Record<MessageKey, string>> = {
  "view.empty": "まだフィードがありません。フィードを追加するか、設定で関心のタグを指定するとカタログから購読します。",
  "view.addFeed": "フィードを追加",
  "view.refresh": "更新",
  "view.settings": "Feedian の設定",
  "cmd.settings": "設定を開く",
  "view.status": "{columns} 列 · 未読 {unread} 件",
  "view.range": "列 {from}–{to} / {total}",
  "view.otherGroup": "その他",
  "view.sliderLabel": "表示する列",
  "view.sortPersonal": "おすすめ順",
  "view.sortTime": "新着順",
  "view.toSortPersonal": "関心に合う順に並べる",
  "view.toSortTime": "届いた順に並べる",
  "cmd.toggleSort": "新着順とおすすめ順を切り替える",
  "settings.sortOrder": "記事の並べ方",
  "settings.sortOrderDesc": "おすすめ順では、関心のタグ・最近使ったノート・読んだ記事に近い記事を上に出します。開いた・最後まで読んだ・保存した・すぐ閉じた、といった行動から学びます。記録はこの端末の中だけに置きます。",
  "settings.sortPersonal": "おすすめ順（関心に合う順）",
  "settings.sortTime": "新着順（届いた順）",
  "view.cardCompact": "細長いカードで表示",
  "view.cardLarge": "大きいカードで表示",
  "cmd.toggleCardStyle": "大きいカードと細長いカードを切り替える",
  "settings.cardStyle": "カードの表示",
  "settings.cardStyleDesc": "細長いカードは、小さなサムネイルとタイトルだけを出すので、多くの記事が一度に見えます。",
  "settings.cardLarge": "大きいカード（サムネイルと要約）",
  "settings.cardCompact": "細長いカード（小さなサムネイルとタイトル）",
  "view.expand": "この列を拡大",
  "view.collapse": "すべての列に戻す",
  "view.hint.switchGenre": "隣の分野",
  "view.hint.collapse": "すべての列",
  "view.columnEmpty": "まだ記事がありません",
  "view.hint.move": "移動",
  "view.hint.open": "開く",
  "view.hint.original": "元記事",
  "view.hint.save": "保存",
  "view.hint.read": "既読",
  "view.hint.slide": "スライド",
  "view.hint.translate": "翻訳",
  "card.saved": "保存済み",
  "card.video": "動画",
  "popup.close": "閉じる",
  "popup.save": "保存",
  "popup.saved": "保存済み",
  "popup.original": "元の記事を読む",
  "popup.translate": "翻訳",
  "popup.translateTo": "翻訳先の言語",
  "settings.targetAuto": "Obsidian の表示言語（{lang}）",
  "settings.regions": "国・地域",
  "settings.regionsDesc": "自分の国と、関心のある国・地域。同じ言語でも、国によって関心は違います。選んだ国の政治・スポーツ・経済・地域のニュースなどを優先し、選んでいない国のものは外します。テクノロジーや科学の多くのように、国を問わず読まれる媒体には影響しません。",
  "settings.regionsNone": "選んでいないときは、どの国のフィードも同じに扱います。",
  "settings.addRegion": "国・地域を追加",
  "cmd.locale": "読む言語と国・地域を選ぶ",
  "view.locale": "読む言語と国・地域",
  "view.noRegions": "国・地域を選ぶ",
  "locale.title": "読む言語と国・地域",
  "locale.intro": "Feedian は、ここで選んだ言語のフィードを購読し、選んだ国・地域のものを優先します。",
  "locale.introFirst": "はじめに、読む言語と、関心のある国・地域を選んでください。同じ言語でも、国によって関心は違います。アメリカ・イギリス・インドでは、ニュースも政治もスポーツも別のものです。あとからリーダーの上のボタンでいつでも変えられます。",
  "locale.languages": "読む言語",
  "locale.languagesDesc": "スライダーで、それぞれの言語をどのくらい読みたいかを決めます。",
  "locale.addLanguage": "言語を追加…",
  "locale.regions": "関心のある国・地域",
  "locale.regionsDesc": "自分の国と、関心のある国・地域。住んでいない国でもかまいません。いくつでも選べます。",
  "locale.noRegions": "選んでいないときは、どの国のフィードも同じに扱います。",
  "locale.quickAdd": "選んだ言語の主な国：",
  "locale.addRegion": "ほかの国・地域を追加…",
  "locale.save": "保存",
  "locale.cancel": "キャンセル",
  "notice.localeRemoved": "Feedian：言語と国・地域に合わなくなった {count} 件のフィードの購読をやめました。",
  "popup.showOriginal": "原文を表示",
  "popup.loadingFull": "記事の全文を読み込んでいます…",
  "popup.fullFailed": "全文を読み込めませんでした。フィードの本文を表示しています。",
  "popup.minutes": "{n} 分で読めます",
  "popup.relatedNotes": "Vault のノートとファイル",
  "popup.bridge": "意外なつながり",
  "popup.bridgeHint": "いつもとは別の話題のまとまりにある、橋渡しになるノート",
  "popup.similar": "似ている記事",
  "popup.noRelated": "関連するノートは見つかりませんでした",
  "popup.indexing": "Vault を読み込んでいます…",
  "popup.footnote": "記事・ノート・語・概念をつないだネットワーク上で、この記事から出発するランダムウォーク（パーソナライズド PageRank）で関連度を計算しています。ありふれた語ほど通りにくくしています。",
  "why.shared": "共通：{items}",
  "why.path": "つながり：{items}",
  "why.mention": "記事の中に名前が出てきます",
  "why.term": "「{term}」",
  "why.sep": "・",
  "notice.translateNoKey": "先に Feedian の設定で翻訳サービスを選んでください。",
  "notice.translateFailed": "翻訳できませんでした：{error}",
  "notice.refreshed": "Feedian：新しい記事 {count} 件",
  "notice.autoRegistered": "Feedian：カタログから {count} 件のフィードを購読しました",
  "notice.feedAdded": "{title} を購読しました",
  "notice.feedFailed": "フィードを追加できませんでした：{error}",
  "notice.noFeedFound": "このアドレスにはフィードが見つかりませんでした。",
  "notice.savedOn": "保存しました",
  "notice.savedOff": "保存を解除しました",
  "notice.readOn": "既読にしました",
  "notice.readOff": "未読に戻しました",
  "modal.add.title": "フィードを追加",
  "modal.add.url": "フィード・サイト・YouTube チャンネルの URL",
  "modal.add.column": "列",
  "modal.add.columnDesc": "カタログの分野、または任意の名前",
  "modal.add.submit": "購読する",
  "modal.suggest.title": "カタログのフィード",
  "modal.suggest.desc": "関心のタグと言語に合うものです。",
  "modal.suggest.none": "合うフィードがありません。関心のタグと言語を確かめてください。",
  "modal.suggest.subscribe": "購読する",
  "modal.suggest.via": "タグ「{tag}」→ {concept}",
  "cmd.open": "リーダーを開く",
  "cmd.refresh": "フィードを更新",
  "cmd.add": "フィードを追加",
  "cmd.suggest": "タグに合うカタログのフィードを表示",
  "cmd.openArticle": "選択した記事を開く",
  "cmd.closeArticle": "記事を閉じる",
  "cmd.viewOriginal": "元の記事を開く",
  "cmd.next": "次の記事",
  "cmd.prev": "前の記事",
  "cmd.save": "記事を保存・保存解除",
  "cmd.read": "記事を既読・未読にする",
  "cmd.translate": "記事を翻訳・原文を表示",
  "settings.reading": "閲覧",
  "settings.folder": "記事のフォルダ",
  "settings.folderDesc": "記事は1件ずつ、このフォルダにノートとして保存します。",
  "settings.max": "記事の上限",
  "settings.maxDesc": "超えると古い記事から削除します。保存した記事と、他のノートからリンクされた記事は残します。",
  "settings.refresh": "更新の間隔（分）",
  "settings.columns": "表示する列の数",
  "settings.columnsDesc": "残りの列は、列の上のスライダーで表示します。",
  "settings.subscriptions": "購読中のフィード",
  "settings.unsubscribe": "購読を解除",
  "settings.catalog": "カタログと関心のタグ",
  "settings.tags": "関心のタグ",
  "settings.tagsDesc": "カンマ区切り。どの言語でも構いません（例：機械学習, reading, Spiele）。合うフィードをカタログから自動で購読します。",
  "settings.autoRegister": "自動で購読する",
  "settings.autoRegisterDesc": "タグを変えたとき、カタログから合うフィードを購読します。",
  "settings.perTag": "タグあたりのフィード数",
  "settings.languages": "言語",
  "settings.languagesDesc": "購読する言語と、それぞれの比重。例えば日本語 60、英語 40。",
  "settings.addLanguage": "言語を追加",
  "settings.remove": "削除",
  "settings.catalogUpdate": "カタログを GitHub から更新する",
  "settings.catalogUpdateDesc": "1日に1回、GitHub の Feedian のリポジトリから最新のカタログを取得します。オフのときは、プラグインに同梱したカタログを使います。",
  "settings.showSuggestions": "合うフィードを表示",
  "settings.translation": "翻訳",
  "settings.provider": "翻訳サービス",
  "settings.providerDesc": "DeepL と Google はご自身の API キーを、Claude Code はご自身の Claude のログインを使います。記事の本文は、選んだサービスに送られます。",
  "settings.providerNone": "使わない",
  "settings.apiKey": "API キー",
  "settings.providerClaude": "Claude Code（AI）",
  "settings.claudePath": "Claude Code の場所",
  "settings.claudePathAuto": "自動で探す",
  "settings.claudeFound": "見つかりました：{path}。翻訳には、ご自身の Claude Code のログインとプランを使います。Claude Code はツールを使えない状態で動かすので、記事の中の文章が翻訳以外のことをさせることはできません。",
  "settings.claudeMissing": "Claude Code が見つかりません。インストールするか、claude コマンドの場所をフルパスで入力してください。",
  "settings.claudeModel": "モデル",
  "settings.claudeModelDesc": "Haiku は速く、使用量も少なく、ふだんの翻訳には十分です。Sonnet と Opus はより丁寧に訳しますが、時間がかかり、プランの使用量も増えます。",
  "settings.claudeModelDefault": "Claude Code の既定",
  "settings.claudeEffort": "思考量",
  "settings.claudeEffortDesc": "訳す前に Claude がどれだけ考えるか。多いほど難しい文章に強くなりますが、時間がかかります。",
  "settings.effortLow": "少",
  "settings.effortMedium": "中",
  "settings.effortHigh": "多",
  "settings.effortXhigh": "とても多い",
  "settings.effortMax": "最大",
  "settings.autoFullText": "記事を開いたときに本文を翻訳する",
  "settings.autoFullTextDesc": "他の言語の記事は、訳した状態で開きます。T キーで原文に切り替えられます。訳文は記事のノートに保存し、次からはそれを使います。",
  "settings.target": "訳す先の言語",
  "settings.targetDesc": "原文の言語は自動で判定します。記事のポップアップの言語メニューからも変えられます。",
  "settings.autoTitles": "タイトルと要約を自動で翻訳する",
  "settings.autoTitlesDesc": "他の言語の記事は、取り込むときにタイトルと要約を翻訳します。",
};

const DICTS: Record<string, Partial<Record<MessageKey, string>>> = {
  ja,
  ko,
  "zh-Hans": zhHans,
  "zh-Hant": zhHant,
  es,
  "pt-BR": ptBR,
  ar,
  hi,
  id,
  fr,
  de,
  it,
};

export class I18n {
  /** 表示の言語（13言語のどれか） */
  readonly lang: string;
  /** 日付などの表記に使うロケール。Obsidian の言語設定どおり（English → en-US、English (GB) → en-GB） */
  readonly locale: string;
  /** 日付の書き方 */
  readonly dateStyle: DateStyle;
  private dict: Partial<Record<MessageKey, string>>;
  constructor(language: string) {
    this.lang = contentLangFor(language);
    const localized = isLocalized(language);
    this.locale = localized ? dateLocale(language) : "en-GB";
    this.dateStyle = dateStyleFor(language);
    this.dict = DICTS[this.lang] ?? {};
  }
  t = (key: MessageKey, vars: Record<string, string | number> = {}): string => {
    const s = this.dict[key] ?? en[key];
    return s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
  };
}

/** Obsidian の表示言語 → 購読する言語の初期値 */
export function contentLangFor(obsidianLang: string): string {
  const l = obsidianLang.toLowerCase();
  // 粵語（yue）・台湾語（nan）の利用者は、繁体字の中国語で読む
  if (l === "zh-tw" || l === "zh-hk" || l.startsWith("yue") || l.startsWith("nan")) return "zh-Hant";
  if (l.startsWith("zh")) return "zh-Hans";
  if (l.startsWith("pt")) return "pt-BR";
  const base = l.split("-")[0] ?? "en";
  return ["en", "ja", "ko", "es", "ar", "hi", "id", "fr", "de", "it"].includes(base) ? base : "en";
}

/** Obsidian の言語設定 → 日付の表記のロケール。国の付かない設定は、その言語の代表の国にする */
export function dateLocale(obsidianLang: string): string {
  const l = obsidianLang.replace("_", "-");
  const lower = l.toLowerCase();
  const DEFAULT: Record<string, string> = { en: "en-US", zh: "zh-CN", pt: "pt-PT", es: "es-ES", fr: "fr-FR", de: "de-DE", ar: "ar" };
  if (DEFAULT[lower]) return DEFAULT[lower];
  try {
    return Intl.getCanonicalLocales(l)[0] ?? "en-US";
  } catch {
    return "en-US";
  }
}

/** Feedian の表示を訳してある言語の設定か（そうでなければ表示は英語になる） */
export function isLocalized(obsidianLang: string): boolean {
  const base = obsidianLang.toLowerCase().split(/[-_]/)[0] ?? "";
  return ["en", "ja", "ko", "zh", "yue", "nan", "es", "pt", "ar", "hi", "id", "fr", "de", "it"].includes(base);
}

/** 日付の書き方：日本語・中国語（簡体字・繁体字）・粵語・台湾語・モンゴル語は ISO、韓国語はピリオド、訳していない言語は DD/MM/YYYY */
export function dateStyleFor(obsidianLang: string): DateStyle {
  const base = obsidianLang.toLowerCase().split(/[-_]/)[0] ?? "";
  // モンゴル語は表示が英語になる（訳していない）が、日付は ISO
  if (["ja", "zh", "yue", "nan", "mn"].includes(base)) return "iso";
  if (base === "ko") return "ko";
  return isLocalized(obsidianLang) ? "locale" : "dmy";
}
