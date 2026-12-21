// 確認の結果からカタログ（catalog/feeds.json）を作る。
// 使い方: node scripts/catalog/build.mjs <verify の出力> [既存の catalog/feeds.json] [--prune]
// --prune: 確認に含まれなかった既存のフィードを外す（候補の一覧から作り直すとき。候補から消したものがカタログに残らないように）
// 規則: 接続できないフィードは載せない。最新記事が STALE_DAYS より古いものは status "stopped"。
// 既存のカタログにあって今回つながらなかったものは、failures を数え、3回続いたら "stopped" にする
// （一度の失敗では消さない＝段階的な削除）。新しいフィードは "trial" で載せ、TRIAL_DAYS 問題なければ "active" にする。
import { readFileSync, writeFileSync, existsSync } from "fs";

const STALE_DAYS = 60;
/** 新しく載せたフィードは、この日数のあいだ問題なく更新が続けば「試用中」から外す */
const TRIAL_DAYS = 28;
const trialOver = (addedAt) => !!addedAt && Date.now() - Date.parse(addedAt) >= TRIAL_DAYS * 86400000;
const args = process.argv.slice(2);
const prune = args.includes("--prune");
const [verifyPath, currentPath = "catalog/feeds.json"] = args.filter((a) => a !== "--prune");
const { checkedAt, results } = JSON.parse(readFileSync(verifyPath, "utf8"));
const current = existsSync(currentPath) ? JSON.parse(readFileSync(currentPath, "utf8")) : { feeds: [] };
const byUrl = new Map(current.feeds.map((f) => [f.url, f]));

function idFor(url) {
  const u = new URL(url);
  return (u.hostname.replace(/^www\.|^feeds?\./, "") + u.pathname).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60);
}

const out = [];
for (const r of results) {
  const prev = byUrl.get(r.url);
  byUrl.delete(r.url);
  if (!r.ok) {
    if (!prev) continue; // 新規で失敗したものは載せない
    const failures = (prev.failures ?? 0) + 1;
    out.push({ ...prev, failures, status: failures >= 3 ? "stopped" : prev.status });
    continue;
  }
  const stale = r.lastPublished && Date.now() - Date.parse(r.lastPublished) > STALE_DAYS * 86400000;
  const kind = r.kind ?? prev?.kind ?? (/youtube\.com\/feeds/.test(r.url) ? "video" : "article");
  const ownership = "ownership" in r ? r.ownership : prev?.ownership;
  out.push({
    id: prev?.id ?? idFor(r.url),
    url: r.url,
    // フィードに題が無ければ、前の題かサイトの名前（ホスト名）を使う（空の題は検索にも一覧にも出ない）
    title: r.title?.trim() || prev?.title || new URL(r.siteUrl || r.url).hostname.replace(/^www\./, ""),
    siteUrl: r.siteUrl || undefined,
    lang: r.lang,
    region: r.region ?? prev?.region ?? "",
    kind,
    nature: r.nature,
    ...(ownership ? { ownership } : {}),
    tags: r.tags,
    fulltext: kind === "video" ? "feed" : r.fulltext,
    ...(r.perDay !== undefined ? { perDay: r.perDay } : prev?.perDay !== undefined ? { perDay: prev.perDay } : {}),
    // フィードの無いサイトの、更新の見つけ方（検索のみの一覧だけ）
    ...(r.watch ? { watch: r.watch } : {}),
    // 宗教の媒体の宗教と宗派（候補で一つの宗教に偏らないように、アプリが使う）
    ...(r.tradition ? { tradition: r.tradition } : {}),
    status: stale ? "stopped" : !prev || (prev.status === "trial" && !trialOver(prev.addedAt)) ? "trial" : "active",
    addedAt: prev?.addedAt ?? checkedAt.slice(0, 10),
    lastPublished: r.lastPublished?.slice(0, 10) ?? null,
    failures: 0,
  });
}
// 今回の確認に含まれなかった既存のものは、--prune でなければそのまま残す
if (prune) console.log(`removed ${byUrl.size} feeds no longer in the list`);
else out.push(...byUrl.values());
// 読めない見込みの国の印（blocked.json のホスト名。www. は除いて照らす）。フィードかサイトのどちらかが当たれば付ける
const blocked = Object.entries(JSON.parse(readFileSync(new URL("./blocked.json", import.meta.url), "utf8"))).map(([c, hosts]) => [c, new Set(hosts)]);
const hostOf = (url) => (url && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "");
for (const f of out) {
  const at = blocked.filter(([, hosts]) => hosts.has(hostOf(f.url)) || hosts.has(hostOf(f.siteUrl))).map(([c]) => c);
  if (at.length) f.blockedIn = at;
  else delete f.blockedIn;
}
out.sort((a, b) => a.lang.localeCompare(b.lang) || a.id.localeCompare(b.id));
// 版は確認の日時（ISO 8601）。日付だけだと、同じ日に作り直したカタログが新しいと判断されない
writeFileSync(currentPath, JSON.stringify({ version: checkedAt, feeds: out }, null, 2) + "\n");
const count = (s) => out.filter((f) => f.status === s).length;
console.log(`${out.length} feeds (trial ${count("trial")}, active ${count("active")}, stopped ${count("stopped")})`);
