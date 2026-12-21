import { describe, expect, it } from "vitest";
import real from "../catalog/feeds.json";
import { currentCatalog, resolveTag, searchCatalog, suggestFeeds, type Catalog } from "../src/catalog/catalog";
import { moveToNewFields, renameMergedTopics, type TopicSettings } from "../src/catalog/migrate";
import { CONCEPTS, CONTENT_LANGS, MERGED_CONCEPTS, VOCAB, mainTopic, topField } from "../src/catalog/vocab";
import { makeColumnMatcher } from "../src/view/columns";
import type { ArticleMeta } from "../src/types";

const settings = (over: Partial<TopicSettings> = {}): TopicSettings => ({ subscriptions: [], customColumns: [], columnOrder: [], columnNames: {}, ...over });

describe("fields and topics", () => {
  it("has 23 fields, news first, each but the two for channels with topics of its own", () => {
    const fields = VOCAB.filter((c) => !c.broader);
    expect(fields).toHaveLength(23);
    expect(fields[0]?.id).toBe("news");
    for (const f of fields) expect(VOCAB.some((c) => c.broader === f.id), f.id).toBe(!["vtuber", "streamer"].includes(f.id));
    expect(new Set(VOCAB.map((c) => c.id)).size).toBe(VOCAB.length);
  });
  it("names every topic in the 13 languages of the interface", () => {
    for (const c of VOCAB) for (const lang of CONTENT_LANGS.slice(0, 13)) expect(c.labels[lang], `${c.id} ${lang}`).toBeTruthy();
  });
  it("finds every topic by its own name, and points only to topics that exist", () => {
    for (const c of VOCAB) {
      expect(resolveTag(c.labels.en)).toBe(c.id);
      expect(resolveTag(c.labels.ja!)).toBe(c.id);
      for (const r of [...(c.related ?? []), ...(c.broader ? [c.broader] : [])]) expect(CONCEPTS.has(r), `${c.id} → ${r}`).toBe(true);
    }
    for (const f of (real as Catalog).feeds) for (const t of f.tags) expect(CONCEPTS.has(t), `${f.url} ${t}`).toBe(true);
  });
  it("lists an older topic first in the catalog, for plugin versions that do not know the new ones", () => {
    const added = ["news", "tech-house", "robotics", "additive-manufacturing", "automation", "mechanical-engineering", "manufacturing", "xr", "embedded", "control-software", "materials-science", "general-news", "os-platforms", "chemistry", "earth-science", "public-health", "nature", "defense", "social-issues", "fine-art", "american-football", "golf", "pets", "outdoors", "gardening",
      "painting-sculpture", "contemporary-art", "art-history", "museums", "pop-music", "rock", "indie-alternative", "metal-punk", "k-pop", "japanese-music", "bicycles", "motorcycles", "beauty", "watches", "volleyball", "athletics", "swimming", "cycling", "badminton", "table-tennis", "handball", "gymnastics", "skiing", "snowboarding", "figure-skating", "ice-hockey", "surfing", "skateboarding", "climbing", "kabaddi", "hard-rock", "punk", "funk", "disco", "gospel", "house", "techno", "drum-and-bass", "dubstep", "ambient", "blues", "folk", "instruments", "sculpture", "bachata", "cumbia", "reggaeton", "dembow", "salsa", "mexican-music", "brazilian-music", "baile-funk", "reggae", "dancehall", "soca", "afrobeats", "amapiano", "afro-house", "indian-music", "arabic-music", "turkish-music", "chinese-music", "dance", "hip-hop-rnb", "electronic-music", "jazz", "classical-music", "folk-country", "latin-music", "world-music", "soundtracks", "music-production"];
    for (const id of added) expect(CONCEPTS.has(id), id).toBe(true);
    for (const f of (real as Catalog).feeds) expect(added, f.url).not.toContain(f.tags[0]);
  });
  it("still understands the names used before", () => {
    const old: Record<string, string> = { 睡眠: "mental-health", Sleep: "mental-health", 読書: "literature", "Books & reading": "literature", 文学: "literature", 経済学: "economics", 国内政治: "domestic-politics", ウェブ: "web", "旅行・地域": "travel-regional" };
    for (const [name, id] of Object.entries(old)) expect(resolveTag(name), name).toBe(id);
    for (const [from, to] of Object.entries(MERGED_CONCEPTS)) expect([CONCEPTS.has(from), CONCEPTS.has(to)]).toEqual([false, true]);
  });
  it("puts general newspapers in news although an older topic comes first", () => {
    expect(topField(mainTopic(["politics-society", "general-news"]))).toBe("news");
    expect(topField(mainTopic(["world-news", "defense"]))).toBe("politics-society");
    expect(mainTopic(["science", "health"])).toBe("science");
    expect(mainTopic([])).toBe("");
  });
  it("reads the names of VTubers and streamers, and nothing else, as those fields", () => {
    const names: Record<string, string> = { VTuber: "vtuber", vtubers: "vtuber", ホロライブ: "vtuber", にじさんじ: "vtuber", 버튜버: "vtuber", 虚拟主播: "vtuber", Витуберы: "vtuber", Streamer: "streamer", streamers: "streamer", 配信者: "streamer", ゲーム実況: "streamer", "配信者・ゲーム実況": "streamer", 스트리머: "streamer", 實況主: "streamer" };
    for (const [name, id] of Object.entries(names)) expect(resolveTag(name), name).toBe(id);
    for (const name of ["YouTube", "YouTuber", "virtual", "streaming", "配信", "ゲーム", "video game", "ライブ", "live", "バーチャル"]) expect(["vtuber", "streamer"], name).not.toContain(resolveTag(name));
    const art = (title: string) => ({ title, titleTr: "", summary: "", summaryTr: "" }) as ArticleMeta;
    const m = makeColumnMatcher(["vtuber", "streamer"]);
    const src = { tags: ["games"], kind: "article" as const };
    expect(m(art("人気VTuberが新曲を発表"), src)).toBe("vtuber");
    expect(m(art("Two VTubers announce a tour"), src)).toBe("vtuber");
    expect(m(art("A streamer finished the game in an hour"), src)).toBeNull();
    expect(m(art("Any title"), { tags: ["streamer"], kind: "video" })).toBe("streamer");
  });
  it("offers channels for VTubers and streamers, without mixing them into games", () => {
    const c = currentCatalog(real as Catalog);
    const pick = (tag: string, lang: string) => suggestFeeds(c, [tag], { languages: [lang], regions: [], limit: 6 }).map((s) => s.feed);
    for (const lang of ["en", "ja", "es", "id"]) {
      const v = pick("VTuber", lang);
      expect(v.length, lang).toBeGreaterThan(3);
      for (const f of v) expect(f.tags, f.title).toContain("vtuber");
      expect(v.some((f) => f.kind === "video"), lang).toBe(true);
    }
    for (const lang of ["en", "ja", "es", "pt-BR", "ar", "hi", "ru", "id", "fr", "th", "tr", "de", "vi", "it", "ko"]) for (const f of pick("Streamer", lang)) expect([f.tags, f.lang], f.title).toEqual([["streamer"], lang]);
    for (const lang of ["en", "ja"]) for (const tag of ["Games", "Entertainment"]) for (const f of pick(tag, lang)) expect(f.tags.some((t) => t === "vtuber" || t === "streamer"), f.title).toBe(false);
  });
  it("tells the music genres apart", () => {
    const names: Record<string, string> = { ロック: "rock", rock: "rock", ポップス: "pop-music", "K-POP": "k-pop", ハードロック: "hard-rock", スキー: "skiing", バイク: "motorcycles", オートバイ: "motorcycles", 自転車: "bicycles", 自転車競技: "cycling", ファッション: "fashion-beauty", 美容: "beauty", コスメ: "beauty", 腕時計: "watches", バレーボール: "volleyball", 駅伝: "athletics", ヘビーメタル: "metal-punk", パンク: "punk", アフロビーツ: "afrobeats", レゲエ: "reggae", レゲトン: "reggaeton", ダンスホール: "dancehall", アマピアノ: "amapiano", バイリファンキ: "baile-funk", デンボウ: "dembow", 中国の音楽: "chinese-music", "C-pop": "chinese-music", ダンス: "dance", バレエ: "dance", "J-POP": "japanese-music", ボカロ: "japanese-music", 日本語ラップ: "japanese-music", "HIPHOP/R&B": "hip-hop-rnb", ヒップホップ: "hip-hop-rnb", "R&B": "hip-hop-rnb", クラシック: "classical-music", 音楽: "music", 美術: "fine-art", アート: "fine-art", デザイン: "design-art" };
    for (const [name, id] of Object.entries(names)) expect(resolveTag(name), name).toBe(id);
  });
  it("does not read a genre into a word that only contains its name", () => {
    expect(resolveTag("rocket")).not.toBe("rock");
    expect(resolveTag("スマートロック")).not.toBe("rock");
    const art = (title: string) => ({ title, titleTr: "", summary: "", summaryTr: "" }) as ArticleMeta;
    const m = makeColumnMatcher(["rock", "hip-hop-rnb", "metal-punk", "classical-music"]);
    const src = { tags: ["technology"], kind: "article" as const };
    for (const t of ["ブロックチェーンの新技術", "Oldest rock found in Canada", "新しいラップトップ", "タイヤのパンクを直す", "野球のクラシックが開幕"]) expect(m(art(t), src), t).toBeNull();
    const more = makeColumnMatcher(["dance", "disco", "salsa", "brazilian-music"]);
    for (const t of ["新入生向けガイダンス", "ディスコードの新機能", "Tomato salsa recipe", "Samba server setup"]) expect(more(art(t), src), t).toBeNull();
    expect(more(art("名門バレエ団が来日"), src)).toBe("dance");
    const ski = makeColumnMatcher(["skiing", "climbing"]);
    for (const t of ["国産ウイスキーの蒸留所", "データベースのスキーマ設計", "Oil prices are climbing again", "The best sci-fi of the year"]) expect(ski(art(t), src), t).toBeNull();
    expect(ski(art("週末に開くスキー場"), src)).toBe("skiing");
    const ride = makeColumnMatcher(["motorcycles", "cycling", "bicycles", "watches", "beauty", "fashion-beauty"]);
    expect(ride(art("初めてのクロスバイク選び"), src)).toBe("bicycles");
    expect(ride(art("ツール・ド・フランスが開幕"), src)).toBe("cycling");
    expect(ride(art("新型オートバイを発表"), src)).toBe("motorcycles");
    for (const t of ["He watches the sky", "How to use dark mode", "The beauty of prime numbers"]) expect(ride(art(t), src), t).toBeNull();
    expect(m(art("人気ロックバンドが新作"), src)).toBe("rock");
    expect(m(art("ヒップホップの歴史"), src)).toBe("hip-hop-rnb");
    const fields = makeColumnMatcher(["music", "fine-art", "science"]);
    expect(fields(art("音楽フェスが開幕"), src)).toBe("music");
    expect(fields(art("State of the art chips"), src)).toBeNull();
    expect(fields(art("科学の未来"), src)).toBeNull();
    expect(m(art("New album"), { tags: ["music", "rock"], kind: "article" })).toBe("rock");
  });
  it("tells tech house from house, techno and technology", () => {
    const names: Record<string, string> = { "tech house": "tech-house", "Tech-House": "tech-house", テックハウス: "tech-house", "テック・ハウス": "tech-house", house: "house", techno: "techno", テクノ: "techno", テック: "technology", tech: "technology" };
    for (const [name, id] of Object.entries(names)) expect(resolveTag(name), name).toBe(id);
    const top = suggestFeeds(real as Catalog, ["tech house"], { languages: ["en"], limit: 5 });
    expect(top).toHaveLength(5);
    for (const s of top) expect(s.feed.tags, s.feed.title).toContain("tech-house");
    const m = makeColumnMatcher(["tech-house", "techno", "house"]);
    const art = (title: string) => ({ title, titleTr: "", summary: "", summaryTr: "" }) as ArticleMeta;
    const src = { tags: ["music", "electronic-music"], kind: "article" as const };
    expect(m(art("The best tech house tracks of the month"), src)).toBe("tech-house");
    expect(m(art("今月のテックハウス"), src)).toBe("tech-house");
    expect(m(art("New tech for the house"), src)).toBeNull();
  });
  it("finds the engineering topics, and does not read AR or automation into other headlines", () => {
    const names: Record<string, string> = { ロボット: "robotics", "3Dプリンター": "additive-manufacturing", "3D printer": "additive-manufacturing", 自動化: "automation", CAD: "mechanical-engineering", 組み込み: "embedded", "embedded systems": "embedded", PLC: "control-software", 材料科学: "materials-science", manufacturing: "manufacturing", VR: "xr", AR: "xr", MR: "xr", 化学: "chemistry" };
    for (const [name, id] of Object.entries(names)) expect(resolveTag(name), name).toBe(id);
    const art = (title: string) => ({ title, titleTr: "", summary: "", summaryTr: "" }) as ArticleMeta;
    const m = makeColumnMatcher(["robotics", "additive-manufacturing", "automation", "mechanical-engineering", "manufacturing", "xr", "embedded", "control-software", "materials-science"]);
    const src = { tags: ["business"], kind: "article" as const };
    for (const t of ["Mr Smith resigns", "Little Rock, AR votes today", "Test automation in CI", "The CAD falls against the dollar", "経費精算を自動化"]) expect(m(art(t), src), t).toBeNull();
    expect(m(art("New humanoid robot walks"), src)).toBe("robotics");
    expect(m(art("新しいVRヘッドセット"), src)).toBe("xr");
    expect(m(art("金属3Dプリンターを導入"), src)).toBe("additive-manufacturing");
    expect(m(art("New product"), { tags: ["technology", "manufacturing"], kind: "article" })).toBe("manufacturing");
  });
  it("reads art feeds as art, not design, and gives back the same catalog each time", () => {
    const c = currentCatalog(real as Catalog);
    expect(currentCatalog(real as Catalog)).toBe(c);
    const art = c.feeds.filter((f) => f.tags.includes("fine-art"));
    expect(art.length).toBeGreaterThan(0);
    for (const f of art) expect(f.tags).not.toContain("design-art");
    expect(searchCatalog(c, "美術", { languages: ["ja"] }).length).toBeGreaterThan(0);
  });
  it("suggests every video channel, although their catalog ids are the same", () => {
    const base = { lang: "en", region: "", kind: "video", nature: "media", tags: ["science"], fulltext: "feed", perDay: 1, status: "active", addedAt: "2026-01-01", failures: 0 };
    const feeds = ["a", "b", "c"].map((x) => ({ ...base, id: "same", title: x, url: `https://example.com/feed?list=${x}` }));
    const out = suggestFeeds({ ...(real as Catalog), feeds } as Catalog, ["science"], { languages: ["en"], limit: 5, regions: ["US"] });
    expect(out.map((s) => s.feed.title).sort()).toEqual(["a", "b", "c"]);
  });
  it("suggests news for a news tag", () => {
    const top = suggestFeeds(real as Catalog, ["ニュース"], { languages: ["ja"], limit: 4, regions: ["JP"] });
    expect(top).toHaveLength(4);
    for (const s of top) expect(topField(s.concept)).toBe("news");
  });
});

describe("saved settings from before the news field", () => {
  it("renames merged topics everywhere, keeping the user's own name, and is safe to repeat", () => {
    const s = settings({
      customColumns: ["sleep", "law", "mental-health", "word:sleep"],
      columnOrder: ["books-reading", "science", "literature"],
      columnNames: { sleep: "Rest", "books-reading": "Shelf", literature: "Novels" },
      subscriptions: [{ url: "a", group: "sleep", also: ["mental-health", "books-reading"], movedFrom: "health" }],
    });
    renameMergedTopics(s);
    const once = structuredClone(s);
    expect(s).toEqual({
      customColumns: ["mental-health", "law", "word:sleep"],
      columnOrder: ["literature", "science"],
      columnNames: { "mental-health": "Rest", literature: "Novels" },
      subscriptions: [{ url: "a", group: "mental-health", also: ["literature"], movedFrom: "health" }],
    });
    renameMergedTopics(s);
    expect(s).toEqual(once);
  });
  it("moves news feeds to the news column, but not those the user placed or chose as politics", () => {
    const tags: Record<string, string[]> = { paper: ["politics-society", "general-news"], world: ["world-news"], town: ["local"], think: ["politics-society"] };
    const sub = (url: string, group: string, more = {}) => ({ url, group, ...more });
    const s = settings({
      columnOrder: ["science", "politics-society", "sports"],
      subscriptions: [
        sub("paper", "politics-society"),
        sub("world", "politics-society", { fromTag: "国際" }),
        sub("town", "travel-regional"),
        sub("think", "politics-society"),
        sub("paper", "politics-society", { fromTag: "政治" }),
        sub("paper", "politics-society", { movedFrom: "science" }),
        sub("unknown", "politics-society"),
      ],
    });
    moveToNewFields(s, (url) => tags[url], { news: ["politics-society", "travel-regional"] });
    expect(s.subscriptions.map((x) => x.group)).toEqual(["news", "news", "news", ...Array<string>(4).fill("politics-society")]);
    expect(s.columnOrder).toEqual(["science", "news", "politics-society", "sports"]);
  });
  it("moves art and music feeds to their own columns", () => {
    const tags: Record<string, string[]> = { museum: ["fine-art"], fonts: ["design-art"], band: ["music"], movie: ["film"] };
    const s = settings({
      columnOrder: ["design-art", "entertainment"],
      subscriptions: [
        { url: "museum", group: "design-art" }, { url: "fonts", group: "design-art" }, { url: "band", group: "entertainment" },
        { url: "movie", group: "entertainment" }, { url: "band", group: "entertainment", movedFrom: "science" },
      ],
    });
    moveToNewFields(s, (url) => tags[url], { "fine-art": ["design-art"], music: ["entertainment"] });
    expect(s.subscriptions.map((x) => x.group)).toEqual(["fine-art", "design-art", "music", "entertainment", "entertainment"]);
    expect(s.columnOrder).toEqual(["fine-art", "design-art", "music", "entertainment"]);
  });
});
