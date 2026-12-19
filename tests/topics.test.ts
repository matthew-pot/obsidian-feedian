import { describe, expect, it } from "vitest";
import real from "../catalog/feeds.json";
import { resolveTag, suggestFeeds, type Catalog } from "../src/catalog/catalog";
import { moveNewsFeeds, renameMergedTopics, type TopicSettings } from "../src/catalog/migrate";
import { CONCEPTS, CONTENT_LANGS, MERGED_CONCEPTS, VOCAB, mainTopic, topField } from "../src/catalog/vocab";

const settings = (over: Partial<TopicSettings> = {}): TopicSettings => ({ subscriptions: [], customColumns: [], columnOrder: [], columnNames: {}, ...over });

describe("fields and topics", () => {
  it("has 19 fields, news first, each with topics of its own", () => {
    const fields = VOCAB.filter((c) => !c.broader);
    expect(fields).toHaveLength(19);
    expect(fields[0]?.id).toBe("news");
    for (const f of fields) expect(VOCAB.some((c) => c.broader === f.id)).toBe(true);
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
    const added = ["news", "general-news", "os-platforms", "chemistry", "earth-science", "public-health", "nature", "defense", "social-issues", "fine-art", "american-football", "golf", "pets", "outdoors", "gardening"];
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
    moveNewsFeeds(s, (url) => tags[url]);
    expect(s.subscriptions.map((x) => x.group)).toEqual(["news", "news", "news", ...Array<string>(4).fill("politics-society")]);
    expect(s.columnOrder).toEqual(["science", "news", "politics-society", "sports"]);
  });
});
