// YouTube のチャンネルを、カタログに載せるフィードの URL にする。
// 使い方: node scripts/catalog/youtube.mjs <@ハンドル | チャンネルの URL | UC… のチャンネル ID> ...
// チャンネルのページから ID を読み取り、ショートとライブを除いた再生リスト（UULF…）のフィードに接続して確かめる。
// 出力: 1行に1チャンネル（タブ区切り）：OK/NG、フィードの URL、チャンネル名、動画の数、最新の日付
import { fetchRetry } from "./http.mjs";

const UA = "Mozilla/5.0 (compatible; FeedianCatalogCheck/0.1)";
const get = (url) => fetchRetry(url, { headers: { "User-Agent": UA }, redirect: "follow" });

async function channelId(input) {
  const s = input.trim();
  if (/^UC[\w-]{22}$/.test(s)) return s;
  const direct = /(?:channel_id=|\/channel\/)(UC[\w-]{22})/.exec(s);
  if (direct) return direct[1];
  const page = s.startsWith("@") ? `https://www.youtube.com/${s}` : s;
  const r = await get(page);
  if (!r.ok) throw new Error(`page HTTP ${r.status}`);
  const html = await r.text();
  const m = /channel_id=(UC[\w-]{22})/.exec(html) ?? /"externalId":"(UC[\w-]{22})"/.exec(html);
  if (!m) throw new Error("channel id not found");
  return m[1];
}

for (const input of process.argv.slice(2)) {
  try {
    const id = await channelId(input);
    const feed = `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${id.slice(2)}`;
    const r = await get(feed);
    if (!r.ok) throw new Error(`feed HTTP ${r.status} (${feed})`);
    const xml = await r.text();
    const name = /<author>\s*<name>([^<]*)<\/name>/.exec(xml)?.[1] ?? /<title>([^<]*)<\/title>/.exec(xml)?.[1] ?? "";
    const entries = xml.match(/<entry>/g)?.length ?? 0;
    const last = /<published>([^<]+)<\/published>/.exec(xml.slice(xml.indexOf("<entry>")))?.[1]?.slice(0, 10) ?? "-";
    console.log(["OK", feed, name, entries, last, input].join("\t"));
  } catch (e) {
    console.log(["NG", "", String(e?.message ?? e), "", "", input].join("\t"));
  }
}
