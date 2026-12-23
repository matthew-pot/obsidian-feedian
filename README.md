<h1 align="center">Feedian</h1>

<p align="center">A feed reader for Obsidian that reads articles as cards, keeps them as notes, and connects them to what you already know.</p>

<p align="center">English · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ko.md">한국어</a> · <a href="README.es-419.md">Español (Latinoamérica)</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a></p>

<p align="center"><img src="assets/feedian-demo.gif" alt="Feedian: hover over a card to see its full title and summary, click to read the full text with related notes from your vault" width="960"></p>

## What it does

- **Cards in columns.** Articles from your feeds appear as cards with a thumbnail, sorted into columns by topic. As many columns as fit the width are shown; a slider moves through the rest. Expand one column to fill the view with its cards, or switch to compact cards that show a small thumbnail, the title, the source and the date.
- **Columns of your own.** Besides the 23 fields, add a column for any of more than 100 narrower topics (law, tennis, nutrition, language learning, Formula 1…), for videos, or for a word of your own. Articles that fit go to the first such column; an empty one offers to find feeds for it.
- **Read inside Obsidian.** An article opens in a popup with its full text, even when the feed only has a summary. The keys are the ones Feedly and Inoreader use: <kbd>O</kbd> or <kbd>Enter</kbd> to open and close, <kbd>J</kbd>/<kbd>K</kbd> for the next and previous article, <kbd>V</kbd> for the original page, <kbd>S</kbd> to save, <kbd>M</kbd> to mark read, <kbd>T</kbd> to translate. Every action is also a command, so you can give it a hotkey of your own (Settings → **Commands and hotkeys**).
- **Feedly's keyboard shortcuts, almost all of them.** Apart from the exceptions below, every key in Feedly's shortcut list works in the reader: <kbd>⌘K</kbd>/<kbd>Ctrl+K</kbd> to jump to a column or feed by name, <kbd>G</kbd> then <kbd>T</kbd>, <kbd>A</kbd>, <kbd>L</kbd>, <kbd>O</kbd> or <kbd>P</kbd> to go to the start, all articles, saved articles, subscriptions or settings, <kbd>Shift+J</kbd>/<kbd>Shift+K</kbd> for the next or previous column or feed, <kbd>N</kbd>/<kbd>P</kbd> to move the selection, <kbd>R</kbd> to refresh, <kbd>Shift+A</kbd> to mark everything as read, <kbd>X</kbd> to mark as read and hide (both can be undone), and <kbd>?</kbd> to see every key. The exceptions: <kbd>[</kbd> moves the columns instead of the sidebar, <kbd>T</kbd> translates instead of saving to a board, and Feedly's Index (<kbd>G</kbd> <kbd>I</kbd>), Buffer (<kbd>B</kbd>) and Evernote (<kbd>C</kbd>) are not available.
- **Or read in one column, without stopping.** The button at the top switches to one column of full articles, one after another, like Reddit: the next ones load as you near the end, so you read from article to article without a break (like the AutoPagerize extension). <kbd>↑</kbd>/<kbd>↓</kbd> scroll, <kbd>J</kbd>/<kbd>K</kbd> jump to the next or previous article, and the article you are reading is marked read. A switch shown only in this mode chooses **All feeds** (every column mixed) or **By column**. <kbd>←</kbd>/<kbd>→</kbd> move between the columns, and going past the first or last column leads to **All feeds**. In a wide enough window, **Ask AI** and the related notes stay beside the text and follow the article you are reading.
  <br><img src="assets/feedian-stream.gif" alt="Feedian one-column reading: articles follow one another as you scroll, J/K jump between articles, and the side arrows switch columns" width="800">
- **Articles are notes.** Each article is a Markdown note in the `Feedian` folder, so you can link to it, search it and edit it. Old articles are removed when the limit is reached, except the ones you saved and the ones your notes link to.
- **Related notes from your vault.** Beside each article, Feedian shows the notes in your vault that are closest to it, a note from another part of your vault that connects to it, and similar articles, each with the reason it was chosen.
- **Ordered by your interests, or by arrival.** Choose newest first, or let Feedian put first the articles closest to your interest tags, your recent notes and what you have read. It learns from what you open, read to the end, save and close at once. Everything it learns stays on your device.
- **A catalog in 26 languages.** Type interest tags in any language (`machine learning`, `機械学習`, `Spiele` …) and Feedian subscribes to matching feeds from a checked catalog, in the languages you read. Choose your country and any others you follow, since interests differ by country even in one language: politics, sports and business from the US, the UK and India are not the same. Languages, countries and tags all work the same way: put them in order of priority by dragging, and those first in the list come first (with two languages, 67% and 33% by default; a slider sets how much to favour the first).
- **Find feeds on the web by asking.** When the catalog has nothing for what you want, type it in plain words in the search (`Japanese home cooking`, `F1 technical analysis`) and choose **Search the web**. An AI (Claude Code, Codex, or any model through an API gateway) looks for sites and YouTube channels in your languages and countries; Feedian then checks each one itself and lists only those with a working, updated feed. Works with Claude Code or Codex on desktop, or with an API gateway anywhere.
- **Just type what you want to follow.** When the catalog has nothing for it, type a site's name or a topic in the search and press <kbd>Enter</kbd>. Feedian picks the site that fits best, with Google News for names and the AI above for everything else, and subscribes to its feed (for a topic, up to three sites); if a site has no feed, it follows the site's updates. If no site fits, it subscribes to news on your words. You can undo it on the spot or pick another of the sites found.
- **Paste a link to subscribe.** Paste any web address into the reader (<kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>V</kbd>): a feed, a site, or just one of its articles. Feedian finds the site's feed and subscribes, without opening anything. The command **Subscribe to the address on the clipboard** does the same from anywhere, and can have a hotkey.
- **Follow sites that have no feed.** Add or paste the address of a site without an RSS feed, and Feedian still brings its updates in as articles: from new pages in the site's sitemap, or from new article links on its page. When a site refuses automated access, Feedian does not work around it; it follows the site's new articles through Google News and Bing News searches instead (a summary comes only with some of them, and you read the full text on the site).
- **X timelines and lists, with your own API keys.** Subscribe to your X home timeline, any list, or any account's posts. Enter the four keys of your own X developer app in Settings → **X**, then paste an x.com address or type `@handle` in the search. Feedian checks X every minute by default and reads only posts newer than the last one, so frequent checks add little to what X bills your developer account (late 2026: about $0.005 a post, $0.005 an image or video, and $0.01 an author). A busy timeline can still cost tens of dollars a month, so set a spending limit in the X Developer Console. Lists are checked every 5 minutes at most. Feedian also stops reading X for the month when its own estimate reaches $50; you can change this limit.
- **Export and import subscriptions.** Save your subscriptions as JSON, CSV or OPML, and add subscriptions from such a file, to move them to another vault or between Feedian and other feed readers (Feedly, Inoreader, NetNewsWire and most others read and write OPML).
- **In your language.** The interface is in 13 languages: English, Japanese, Korean, Chinese (Simplified and Traditional), Spanish, Portuguese, Arabic, Hindi, Indonesian, French, German and Italian. Dates follow your language setting, and times are always 24-hour.
- **Translation.** The language of each article is detected from its text. Articles in other languages are shown in your language: titles and summaries are translated when they arrive, and the full text when you open an article (<kbd>T</kbd> switches to the original). Feedian translates into Obsidian's language by default; change it from the language menu in the popup. Use DeepL, Google Cloud Translation or Proton Translate with your own API key, Claude Code or Codex on your computer, or any AI model through an OpenAI-compatible API gateway.
- **Original articles, translated in place.** Set **Open originals in** to **Internal browser** and originals open in Obsidian's core plugin Web viewer (turn it on in Settings → Core plugins). One in another language is translated right on the page, with its layout, pictures and links kept, and more is translated as you scroll. Feedian asks once before the first time; turn it off at any time with **Translate original articles automatically**. A button in the tab switches between the translation and the original, and translates any other page when you press it. Desktop only.

## Installation

Feedian is not yet in Obsidian's community plugin directory. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/matthew-pot/obsidian-feedian/releases/latest), or build them from source:

```
git clone https://github.com/matthew-pot/obsidian-feedian.git
cd obsidian-feedian
npm install
npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` into `<your vault>/.obsidian/plugins/feedian/`, then turn Feedian on in **Settings → Community plugins**.

## Getting started

1. Install Feedian and enable it.
2. Open the reader from the RSS icon in the ribbon, or with the command **Feedian: Open reader**.
3. The first time, Feedian asks which languages you read and which countries and regions you follow. Change them at any time from the globe button at the top of the reader. You start with four columns (News, Technology, Science, and Business & economy) and an empty one next to them: press it to choose a column of your own. To read about more, type interest tags in the box next to it (press <kbd>#</kbd> to jump there). Feedian subscribes to matching feeds from the catalog. To find more feeds, press the **+** button in the reader and search by topic, site name or address; subscribe right from the results. A site that is not in the catalog can be added by pasting its address, or that of its feed or YouTube channel. The gear button opens Feedian's settings.

## Translation

| Service | What you need | Notes |
|---|---|---|
| DeepL | An API key (the free plan works) | Article text is sent to DeepL |
| Google Cloud Translation | An API key | Article text is sent to Google |
| [Proton Translate](https://developer.proton.me/translate-api) | A Proton plan that includes the Lumo API, credits, and an API key | Article text is sent to Proton, which says it keeps no logs and does not train on it |
| Claude Code (desktop only) | [Claude Code](https://claude.com/claude-code) installed and signed in | Uses your Claude plan. Choose the model (Haiku by default) and how much it thinks (low by default). Claude Code runs with no tools, MCP servers or saved sessions, so text in an article can only be translated, not followed |
| Codex (desktop only) | [Codex](https://developers.openai.com/codex) installed and signed in | Uses your ChatGPT plan or OpenAI key. Runs in a read-only sandbox with your own Codex settings, rules, apps and plugins turned off |
| API gateway | The gateway URL, a model name, and a key if it needs one | Any OpenAI-compatible endpoint: OpenRouter, LiteLLM, Ollama (local) and others. Article text is sent to the gateway |

The same AI can also search the web for feeds; choose which one in **AI for web search**.

On desktop, Claude Code is used by default when it is installed. Translations are saved in the article note and reused.

## How articles are ordered

The order "for you" combines findings from three fields:

- **Cognitive psychology.** How strongly a note or an article counts follows ACT-R's base-level activation: the more often and the more recently you used it, the stronger it is, fading as a power of time. Interest spreads from there to related terms and concepts (spreading activation), and articles you scrolled past several times without opening fade (habituation).
- **Network theory.** Articles, notes, terms and concepts form one network. Interest spreads over it by personalized PageRank, through rare terms more than common ones, and is divided by what an unbiased walk would give, so well-connected articles are not favoured for that alone.
- **Information science.** Only what you choose counts: an article you open from a list, save, rate, translate or open at its source. Reading time is not used, as it cannot tell a quick reader from an uninterested one; opens lower in a column count more, to offset position bias; each feed's chance of being opened is estimated from the articles you actually saw, with extra room for feeds you have seen little of; similar articles are kept apart (maximal marginal relevance), and every sixth place goes to a fresh article outside your current interests, so the order does not close in on itself.

The order is recomputed only when new articles arrive or you change the settings, so cards do not move while you read.

## Moving your subscriptions

In Settings → **Export and import subscriptions** (or from the command palette), **Export JSON**, **Export CSV** and **Export OPML** save your subscriptions as a file at the top of your vault: each feed's address, title, site, language, kind (articles or videos), column and full-text setting. **Import…** adds the subscriptions in a JSON, CSV or OPML file. Feeds you already follow are skipped, and the new ones are fetched at once. **A CSV opened in a spreadsheet app can have cells read as formulas, so for security export as JSON or OPML. For your own backup, JSON keeps everything, X subscriptions included.**

**OPML** is the standard format for moving subscriptions between feed readers. Feedian's OPML puts each column in a folder named after it; when you import a file from another reader, you choose between keeping its folders as columns, under their own names and in their order, and sorting the feeds into Feedian's topics. Feeds you already follow stay in their columns. X subscriptions are left out of OPML, as other readers cannot read them.

Import also reads JSON lists and CSV files from other readers: a column named `url`, `xmlUrl` or `feed` gives the address (without a header, the first column), and `title`, `category` and `htmlUrl` are read too. The CSV opens correctly in Excel, and values that a spreadsheet could take as formulas are protected.

## The catalog

The catalog (`catalog/feeds.json`) lists feeds that were checked to work, with their language and topics. Every week a script checks each feed again, and adds candidates that could not be reached before; feeds that stop updating or stop responding are marked as stopped. Every month Claude looks for languages and topics with few feeds and adds good ones, following [`scripts/catalog/REVIEW.md`](scripts/catalog/REVIEW.md). Sites that refuse automated requests are left out. State-run media and a few outlets chosen by hand are on a separate list (`catalog/search-only.json`): they appear when you search, but Feedian never suggests them or subscribes to them on its own.

## Privacy

- Feedian fetches feeds and article pages directly from your device.
- Once a day, Feedian downloads the latest feed catalog from this repository on GitHub. Nothing is sent with the request. Turn it off in the settings to use only the catalog bundled with the plugin.
- Article text leaves your device only for the translation service you choose. That includes the text of pages translated in Web viewer, but not what is in input fields.
- For a site that refuses automated access, Feedian sends the site's address to Google News and Bing News to search for its new articles, and to Google to get its icon.
- When you have Feedian find a site from your words, it sends them to Google News, then to the AI you chose for web search if that is not enough, and to Bing News if it subscribes to news on them.
- What Feedian learns about your interests is stored in the plugin's data on your device.

## License

[MIT](LICENSE)
