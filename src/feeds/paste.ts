// URL を貼るだけで購読する：貼った文字がアドレスか、フィードが見つからないときに試す場所。Obsidian に依存しない。

/**
 * 貼った文字が1つのアドレスなら、購読に使うアドレス（https:// 付き）。そうでなければ null。
 * feed:// と feed:https:// は https:// にする。スキームの無い「example.com/blog」も受ける
 */
export function pastedFeedAddress(text: string): string | null {
  const s = text.trim();
  if (!s || /\s/.test(s) || s.length > 2000) return null;
  const feed = /^feed:(\/\/)?(https?:\/\/.*)$/i.exec(s);
  if (feed) return feed[2] ?? null;
  const viaFeed = /^feed:\/\/(.+)$/i.exec(s);
  const candidate = viaFeed ? `https://${viaFeed[1]}` : /^https?:\/\//i.test(s) ? s : /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(s) ? `https://${s}` : null;
  if (!candidate) return null;
  try {
    const u = new URL(candidate);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** ページにフィードへのリンクが無いとき、順に試す場所：サイトのトップページ、よくあるフィードのパス */
export function feedGuesses(pageUrl: string): string[] {
  let origin: string;
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    return [];
  }
  const out = [`${origin}/`, ...["/feed", "/rss", "/feed.xml", "/rss.xml", "/atom.xml", "/index.xml", "/feed/atom", "/index.rdf", "/rss/all.xml"].map((p) => origin + p)];
  return out.filter((u) => u !== pageUrl);
}
