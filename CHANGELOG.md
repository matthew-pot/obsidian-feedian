# Changelog

## 0.61.0 — 2026-12-26

- **Articles without a summary now show how they begin.** When a feed gives only a title, the summary popup on the card shows the opening of the article's text instead. Feedian takes it from the note if the text is already there, and otherwise from the article's page. It is translated like any other summary.
  - Each page is read once, the newest articles first; pointing at a card fetches its text right away. With **Thumbnails from article pages** off, pages are read only when you point at a card.
  - Nothing is shown for sites whose pages Feedian does not read and for links that go through Google News.
- A summary that arrives while the popup is open now appears in it, and the cards are no longer redrawn for it.

## 0.60.1 — 2026-12-24

- **Original articles are now translated automatically as intended.** With **Open originals in** on **Follow Obsidian's setting** (the default), Feedian lost track of the tab that opened, so translation started only when you pressed the button. It now starts by itself, also after redirects and on pages whose text appears late. The first time, Feedian asks once before it translates.

## 0.60.0 — 2026-12-24

- **Choose an opaque or a translucent summary popup.** The popup that appears when you point at a card is opaque by default. To let the screen behind it show through, blurred, choose **Translucent** under **Summary popup** in the settings.

## 0.59.2 — 2026-12-23

- **No more empty space at the bottom of cards.** When cards are shown in a grid (all feeds, or one column enlarged), cards with shorter titles had blank space below the source name and above the picture. The picture now sits at the top edge and the source line at the bottom edge, and the margin below that line is smaller on large cards.

## 0.59.1 — 2026-12-23

- The summary popup on cards is no longer see-through, so its text is easier to read over pictures.

## 0.59.0 — 2026-12-23

- **A button to open the page in your external browser.** In Obsidian's Web viewer it now sits beside the button that translates the page, so you no longer need the **…** menu.

## 0.58.0 — 2026-12-23

- **The article popup shows the source below the title.** The name of the feed and the date are now on one line right below the title. They used to be in the bar at the top, where the buttons often squeezed the name out completely.
- **The personal order no longer uses reading time.** How long an article stayed open says little: people read at different speeds, and a video may be watched elsewhere. Closing an article quickly used to count against it.
  - What counts now is what you choose: opening an article from a list, Good and Bad, saving, translating and opening the original.
  - Articles that merely come up in one-column reading, or as you move from one article to the next in the popup, are counted as seen, not as an interest.
  - Records from earlier versions are read in the same way.
- The estimated reading time is no longer shown.

## 0.57.0 — 2026-12-23

- **Proton Translate as a translation service.** Choose it in **Settings → Translation service** and paste your own API key. It needs a Proton plan that includes the Lumo API, and credits. Its key is kept apart from the DeepL and Google key.
- After you change the translation service or its key, Feedian no longer waits out the pause left by an earlier failure.

## 0.56.1 — 2026-12-23

- **Feedian now tells you when automatic translation stops working.** If the Claude Code or Codex command is missing, or translation keeps failing, a notice says why. Until now new articles were simply left untranslated without a word.
- **Articles that could not be translated are translated later.** Feedian tries again after 5 minutes, then at longer intervals of up to an hour, instead of only when Obsidian restarts.
- **Translate title and summary** in a card's right-click menu shows that it is working, and gives a clearer reason if it fails.

## 0.56.0 — 2026-12-23

- **Columns that are not on screen can be reordered from the feed bar too.** Folders that do not fit and are gathered under **»** can now be dragged, within that menu or out onto the bar. Dragging a folder or a column heading over **»** opens the menu, so you can drop it between them.
- With one column expanded, drag the tabs to reorder the columns.
- On the column bar, a column is picked up after holding its name for half a second instead of one second. Dragging sideways still only scrolls.

## 0.55.0 — 2026-12-22

- **The personal order follows what you liked more closely.** Articles you rated Good, read or saved are now also compared directly with new articles, in the same way as similar articles, instead of only through the network of words and notes. Your interest tags and recent notes still count as before.
  - **News you already know goes lower.** An article that reports the same event as one you have read in the last few days is placed lower, while other articles on the same subject are not.
  - What you liked keeps counting after the article itself is deleted, as before.
- **Scrolling past in one-column reading no longer counts against an article.** An article you passed without reading is counted as seen, not as opened and closed at once. Articles read there are not weighted by their place in the list, since every article in that view is seen in turn.
- Web addresses, pictures and your Ask AI conversations are no longer read as words of an article when finding related notes and the personal order.

## 0.54.0 — 2026-12-22

- **Better similar articles.** They are now chosen by comparing the articles directly, instead of by a walk over the network that also finds your related notes. That network suits unexpected connections, but one rare word in common was enough to bring in an unrelated article.
  - Rare words and words in titles count more, repeated words count less and less, and words found in only one of the two articles count against them. Web addresses, pictures and lines that a feed repeats in every article no longer count.
  - **Fewer, closer suggestions.** When nothing is close enough, nothing is shown.
  - **Across languages.** An article that Feedian has translated is compared by its translation too, so an English article can bring up a Japanese one on the same subject.
  - **Reports of the same event share one entry**, with the other feeds listed under it as links. The same article from another feed, and articles you have hidden, are left out.
- Related notes, unexpected connections and the order of articles are unchanged.

## 0.53.0 — 2026-12-22

- **Ask AI and related notes beside the text in one-column reading.** They stay fixed on the right, as in the article popup, and change with the article you are reading, whether you scroll, jump with <kbd>J</kbd>/<kbd>K</kbd> or move to another column.
  - The article's title is shown at the top, so you can see which one your question is about. A question you are still typing is kept when you move on.
  - <kbd>/</kbd> goes to the question box and <kbd>Esc</kbd> back to the article.
  - When there is not enough room (under 760 pixels) and on phones, the panel is hidden and <kbd>/</kbd> opens the popup as before.
- **The arrow buttons at the sides go around too.** In one-column reading, they now lead past the first and last column to All feeds and on, like the arrow keys.
- Finding related notes is several times faster in large vaults, with the same results.
- Fixed: in one-column reading, **Open in the article window** on an article other than the one being read opened the wrong article.

## 0.52.0 — 2026-12-22

- **Arrow keys move between All feeds and the columns in one-column reading.** In All feeds, <kbd>→</kbd> goes to the first column and <kbd>←</kbd> to the last. Going past the first or last column leads back to All feeds, so you can go around in either direction. Before, the arrow keys did nothing in All feeds. The commands for the next and previous column (<kbd>Shift</kbd>+<kbd>J</kbd>/<kbd>K</kbd>) work the same way.
- Holding an arrow key down stops at All feeds.

## 0.51.0 — 2026-12-21

- **Two new fields: VTuber and Streamer.** Add them as columns, or type them as interest tags. There are now 23 fields.
  - **VTuber**: 266 YouTube channels with 500,000 subscribers or more, and 11 news sites and agency newsrooms. Articles from your other feeds with VTuber, hololive or NIJISANJI in the title go to this column too.
  - **Streamer**: 1,417 channels of streamers and gaming creators with 1,000,000 subscribers or more, in 22 languages. Most are in English, Spanish, Portuguese, Arabic, Hindi and Russian.
- Video feeds normally leave out recordings of live streams. In these two fields, channels that stream but rarely upload other videos are followed through their stream recordings instead.
- Channels of game companies, leagues and news outlets, clip channels and channels centred on gambling are left out.
- **The plugin is much smaller.** `main.js` is now 1.3 MB instead of 2.7 MB, even with the new channels: the list of feeds inside it is compressed and opened when needed. The copy of the list that Feedian downloads and keeps in `data.json` is compressed too (about 0.3 MB instead of 3 MB) and is no longer kept when the plugin already has the same or a newer one, so there is less to sync.

## 0.50.0 — 2026-12-21

- **Right-click in Web viewer to translate.** When an original article is open in Obsidian's core plugin Web viewer, the right-click menu now has **Translate page (Feedian)**, or **Show original page** once it is translated. With text selected, **Translate selection** shows the translation in a small window; this also works in Web viewer's reader view. Obsidian's own menu items stay as they are.

## 0.49.1 — 2026-12-21

- **More JSON and CSV files can be imported.** CSV files separated by semicolons (as Excel saves them in much of Europe) or tabs are now read; before, nothing was found in them, or a whole line was taken for a feed address.
- Folders given as a list, such as `"categories": ["Work", "Fun"]`, or in a column named `folders` or `categories`, are now read.
- A CSV exported from Feedian keeps its columns even after a spreadsheet app has changed its separators, quotes or column order.

## 0.49.0 — 2026-12-21

- **Folders from another feed reader can stay as they are.** When you import a file from Feedly, Inoreader or another reader, Feedian now asks whether to keep its folders as columns, with their names and order, or to sort the feeds into Feedian's topics as before. Until now, names such as “Must Read” or “Work” were lost.
  - A folder named after a whole field, such as “Tech”, or like a column you already have, goes into that column. New columns come after the ones you have.
  - A feed in several folders goes into all of their columns.
  - Feeds you already follow stay where they are.

## 0.48.1 — 2026-12-21

- **Dragging the bar above the columns sideways no longer turns into reordering**, however slowly you drag. To reorder, hold a column name still for 1 second (it was 0.6), or pull it up or down.
- Esc now cancels reordering a column. It did nothing while the reader had the focus.

## 0.48.0 — 2026-12-21

- **You can now select and copy text in articles**, in the full-text view and in one-column reading. Obsidian kept the text from being selected, so neither ⌘C/Ctrl+C nor the right-click worked.
- **⌘A (Ctrl+A on Windows and Linux) selects the whole article**: its title and text, without the panels beside it. In one-column reading it selects the article you are reading. Then ⌘C/Ctrl+C copies it.
- **Right-click in an article** to copy the selected text, translate it in a small window, copy a link, or translate the whole article (or show the original).
- **Right-click a card** to open the article translated, or to translate its title and summary on the card.
- On phones and tablets, press and hold to select text and copy it from the system menu.

## 0.47.3 — 2026-12-21

- **Ask AI: the web search switch is now a button labelled "Search"** instead of a globe icon. When it is on, it shows a check mark and an outline, so it no longer looks like the **Ask** button.

## 0.47.2 — 2026-12-21

- **Suggestions for Religion & spirituality no longer lean towards one faith.** Most of the feeds came from Christian, mostly Catholic, outlets, and a column often got two of them. Feedian now starts with news about all religions, then takes one feed per religion, and one per branch before a second of the same.
- **14 more religion feeds**, covering faiths and branches the catalog lacked: Hinduism, Sikhism, Orthodox, mainline Protestant, Baptist, Paganism and humanist views, plus news about all religions and French Protestant and Muslim outlets. Outlets for Shia Islam, the Anglican Communion, the Latter-day Saints, the Bahá'í Faith and ISKCON can be found by search.
- **The official outlets of churches and religious bodies are now found by search only**, and are no longer suggested or subscribed to on their own, like state-run media. This includes Vatican News.
- A few very busy feeds, with dozens of articles a day, can now be found by search instead of being left out.
- La Croix now counts as general news, not religion.

## 0.47.1 — 2026-12-21

- **Large cards now show the summary in a popup too.** It used to cover the image. As with compact cards, pointing anywhere on the card shows the full title and the summary together.
- **The popup laps over just one side of the card**, so it hides little of the other cards in the column, and the line with the feed's name and the icon stays visible. Its background is translucent, unless your system is set to reduce transparency. If there is no room on either side, for example with a single column, it appears below or above the card.
- **Selecting a card with the keys shows the same popup**, in both card styles. Compact cards used to show nothing.
- **Long titles are no longer cut.** Feedian read the title from the note's file name, which ends at 80 characters. For longer titles it now keeps the whole title in the note's `full_title` property. Articles you already have get it at the next refresh if they are still in the feed.

## 0.47.0 — 2026-12-21

- **An icon on every card opens the original article.** It is at the right end of the line with the feed's name and the time, in both card styles. It does the same as the V key: the article opens in the browser chosen in the settings. Clicking anywhere else on the card still opens the article in Feedian.
- **Pointing at a card's title shows the full title** in a popup. It replaces the original title that appeared over a translated one; open the article to see that. In the compact card style, pointing anywhere on the card shows the full title and the summary together.

## 0.46.3 — 2026-12-21

- **A monthly spending limit for X, on by default at $50.** Feedian estimates the cost from what X returns, shows it in Settings → **X**, and stops reading X until the next month (UTC) when it reaches the limit. You can change the limit, or set 0 for none. The estimate may differ from your bill, so set a limit in the X Developer Console too.
- **X lists are checked every 5 minutes at most**, even if your interval for X is shorter. X cannot return only the newer posts of a list, so every check reads posts again. X says it does not charge twice for the same post on the same day, but calls that a soft guarantee. Your home timeline and accounts keep the interval you set, and refreshing by hand still checks at once.
- Each check of a list now starts with the latest post alone, without its author and images, and reads on only if that post is new. It used to read the latest 10 every time.
- **Feedian remembers the names of X authors** for 30 days and asks X only about the ones it does not know. Since November 22, 2026, X also charges for the authors (about $0.01 each) and the images and videos (about $0.005 each) that come with posts.
- The settings and the README now give these prices and advise setting a spending limit in the X Developer Console. The old text mentioned only the price of a post.

## 0.46.2 — 2026-12-21

- **Feedian now checks X every minute by default** (it was 2). X bills per post read, not per check, so this should add little or no cost. If you already use Feedian, your saved interval stays as it is; change it in Settings → **X**.
- **The interval is now the one you set.** Feedian counted it from the end of the last check, so every check came about a minute late: 2 minutes was really 3. This also applies to the interval for ordinary feeds.
- When X has no new posts, Feedian no longer saves its data file, so checking often does not mean writing often.
- When X refuses a request, Feedian waits before trying again: until the time X gives, or 2 minutes, then 4, and so on up to an hour. Refreshing by hand or changing your keys tries again at once.

## 0.46.1 — 2026-12-20

- **Feedian no longer reads the pages of 72 more sites** in the catalog (93 feeds). Their terms forbid or restrict automated reading, they refused our check or asked for proof of being human, or their robots.txt closes the whole site to automated readers. Headlines and summaries still arrive through the feeds as before; open the original to read the rest. This also applies to feeds you already follow.
- **15 organizations and outlets that have no general news feed.** Suggested like any other feed: CDC Newsroom, and the YouTube channels of Boston Consulting Group, Penguin Books UK, the FIA World Endurance Championship and BrainFacts.org. Found only when you search: the International Cricket Council, World Archery, the World Resources Institute, the European Handball Federation and the Museums Association (through Bing News), and the DP World Tour, FIBA, LIGO, Classic FM and the International Energy Agency (Feedian watches their news pages or sitemap).

## 0.46.0 — 2026-12-20

- **Better suggestions in mainland China.** If China is first in your list of countries and regions, Feedian no longer suggests or automatically subscribes to feeds that probably cannot be reached there without a VPN: YouTube, the BBC, The New York Times and others, 997 in all. You can still find them by searching. Feeds you already follow stay as they are, and nothing changes if another country is first.
- **55 more feeds in Simplified Chinese**, most of them from mainland sites: technology and programming, security, AI, games, design, architecture, film, art and education, plus Kyodo News, Yonhap, UN News by topic and the World Health Organization.
- Which feeds can be reached is an estimate, based on public connection tests from inside China (OONI) and a public list of blocked sites (GFWList). Many small sites have not been tested.

## 0.45.1 — 2026-12-20

- **Feedian no longer reads the pages of about 610 more sites** in the catalog (729 feeds), because their terms forbid or restrict automated reading, or they refused our check. Headlines and summaries still arrive through the feeds as before; open the original to read the rest. Pictures appear when the feed includes them.
- This now also applies to feeds you already follow, and to articles from those sites that reach you through another feed, such as a news search. Full text saved earlier stays in your notes.

## 0.45.0 — 2026-12-20

- **71 more feeds in English**, among them Esquire, Harper's Bazaar, Good Housekeeping, Delish, MotorTrend, Bon Appétit, Architectural Digest, Popular Mechanics, Sound On Sound, Chess.com, BFI, Nobel Prize, Google DeepMind and Xbox Wire.
- **Big sites that have no feed can be followed through Bing News.** Search for National Geographic, Harvard Business Review, Healthline, Psychology Today, the NBA, NFL or MLB, or 38 others, and subscribe as usual. They are marked "Via news search". Feedian reads Bing's results, not the sites themselves, so you get headlines, summaries and pictures of the newest articles, but not every article and not the full text. These sites appear only when you search; Feedian does not suggest them.
- Feedian no longer opens a site's pages to look for full text, pictures or a logo when the site refuses automated reading, or when a feed in the catalog is marked that way because the site's terms forbid it. You see what the feed delivers; open the original to read the rest.
- Pasting a site's address now also finds feeds at /rss/all.xml.
- Article titles no longer show HTML tags and codes such as `<em>` and `&amp;`. This applies to articles that arrive from now on.

## 0.44.0 — 2026-12-20

- **Some outlets are now found only by searching.** State-run media, Fox News, Sankei Shimbun, JAPAN Forward and nippon.com (Japanese) appear when you search for a feed, but Feedian no longer suggests them or subscribes to them on its own. Feeds you already follow stay as they are. Public broadcasters are not affected.
- **English-language papers from Japan, Korea and Taiwan** joined the catalog: The Japan News (Yomiuri), The Mainichi, The Korea Times, The Korea Herald, The Hankyoreh, Taipei Times and Focus Taiwan. So did the Yomiuri Shimbun's YouTube channel, in Japanese.
- Very large sitemaps of sites without a feed are read faster.


## 0.43.0 — 2026-12-20

- **Reorder columns by holding.** On the bar above the columns, a short sideways drag still scrolls them. Keep holding for over half a second and the column you grabbed lifts off, so you can drop it somewhere else. Pulling a name up or down still works too, and Esc cancels.

## 0.42.0 — 2026-12-20

- **New users no longer start with an empty reader.** After the language and region question, Feedian sets up four columns: News, Technology, Science, and Business & economy. Next to them is an empty column where you choose one of your own. Nothing changes if you already have tags, feeds or columns.
- Fixed: a broad tag such as “News” or “Technology” mostly suggested feeds on its narrowest topics (factory equipment, 3D printing, city planning). It now starts with general outlets. Feeds you already follow stay as they are.
- **Tech house** is now a topic you can add as a column, next to House music and Techno. It comes with ten feeds.

## 0.41.0 — 2026-12-20

- **Nine engineering topics to add as columns:** Robotics, 3D printing, Automation, Mechanical engineering, Manufacturing engineering, XR (VR, AR and MR), Embedded software, Control software and Materials science. They come with over 360 feeds, mostly in English, then Japanese and Chinese.
- Over 300 more feeds from well-known media in Spanish, Portuguese, German, French, Arabic, Hindi, Indonesian, Korean and Italian, such as La Vanguardia, Folha de S.Paulo, Kicker, Le Parisien, Okaz, Dainik Jagran, Tribunnews, Chosun Biz and Corriere della Sera.
- 23 more countries and regions can be chosen in the language and region settings, mostly in Latin America, the Middle East and Africa.
- Fixed: suggested feeds included at most one video channel, often one that did not fit the topic. All video channels in the catalog can now be suggested.

## 0.40.0 — 2026-12-20

- Many more English feeds, above all for the topics added in 0.37–0.39 (instruments, marketing, crypto, badminton, jazz, gardening, baseball and more).
- Feeds from many more English-speaking countries: India, Pakistan, Australia, New Zealand, Canada, Ireland, South Africa, Nigeria, Kenya, Tanzania, Uganda, Singapore, Hong Kong, the UAE, Malaysia, the Philippines, Bangladesh, Sri Lanka, the Maldives, Jamaica, Belize and others.
- Malay is now a content language (26 in all), with feeds from Malaysia; Malaysian feeds in Chinese are added too.
- More of the well-known Chinese media: Huxiu, TMTPost, Jiemian, Forbes China, Cyzone and ScienceNet in Chinese; Sixth Tone, Sinocism, Pandaily and others in English.
- More countries can be chosen in the language and region settings, and more English-speaking countries are offered as quick choices.

## 0.39.0 — 2026-12-20

- **Many more music genres, and a Dance topic.** Music goes from 15 topics to 46.
  - Latin America, the Caribbean and Africa: reggaeton, dembow, salsa, bachata, cumbia, Mexican music, Brazilian music, baile funk, reggae, dancehall, soca, Afrobeats, amapiano and Afro house.
  - Countries and regions: Chinese, Indian, Arabic and Turkish music.
  - Also: hard rock, funk, disco, gospel, house, techno, drum and bass, dubstep and ambient.
  - Dance is a topic under Entertainment. It covers ballet, street dance, dance battles and more.
- **16 more sports.** Volleyball, track and field, swimming, cycle racing, badminton, table tennis, handball, gymnastics, skiing, snowboarding, figure skating, ice hockey, surfing, skateboarding, climbing and kabaddi.
- **Bicycles, Motorcycles, Beauty and Watches topics.** Bicycles is about everyday riding, including commuting and e-bikes. Fashion & beauty is now Fashion and Beauty.
- **Names that joined two genres are now one name or two topics.** Metal & punk is now Heavy metal and Punk rock, Jazz & blues is Jazz and Blues, Folk & country is Country music and Folk music, Music production & instruments is Music production and Musical instruments, and Painting & sculpture is Painting and Sculpture. The Design & architecture field is now Design.
- Columns you added stay, and only their names change. Where a topic was split, the column takes the first name listed above.
- There are now 159 topics in all. Feeds for the new topics were added to the catalog.

## 0.38.0 — 2026-12-20

- **Art and music are now fields of their own.** There are now 21 fields and 106 topics.
  - Music genres: pop, rock, indie & alternative, metal & punk, K-pop, Japanese music (all genres together), hip-hop & R&B, electronic & club, jazz & blues, classical, folk & country, Latin, world & traditional, film & game music, and music production & instruments.
  - Art topics: painting & sculpture, contemporary art, art history, museums & exhibitions, and illustration. Design & art is now Design & architecture.
- Fine art and Music columns you added, their order and the names you gave them carry over. Art and music feeds that were placed automatically in Design & art or Entertainment move to the new columns. Feeds you moved yourself stay where they are.
- Art and music feeds were added to the catalog.

## 0.37.0 — 2026-12-20

- **Fields and topics reorganized.** News is a new field, with general, world, and local news. There are now 19 fields and 89 topics. New topics: operating systems & platforms, chemistry, earth science, public health & infectious diseases, nature & biodiversity, security & defense, social issues & human rights, fine art, American football, golf, pets & animals, outdoors & hiking, and gardening.
- Mental health and sleep are now one topic, and so are books and literature. Travel & places is now Travel & outdoors. Columns you added, their order and the names you gave them carry over.
- News feeds that were placed automatically in Politics & society or Travel & places move to the News column. Feeds you moved yourself, and feeds subscribed from a tag such as "politics", stay where they are.
- Fifteen topics that had no feeds, such as chemistry, mathematics, psychology, tennis, golf, pets and language learning, now have some. 79 feeds were added to the catalog.

## 0.36.0 — 2026-12-18

- **Make a note of the original article.** A new button in the article popup, next to **Read the original** (and the command "Make a note of the original article"), makes a note beside the article's note, named "Title (original)", with the original web page embedded in it as it appears on the site. The note also links to the page and to the article's note, because some sites refuse to be shown inside a note. Pressing the button again opens the note you already made.
- An article that such a note (or any note of yours in the Feedian folder that is not an article) links to is no longer removed when old articles are cleared out.

## 0.35.0 — 2026-12-18

- **Ask AI about an article.** Press **/** (or run "Ask AI about the article") to open the article with a question box beside it, above the related notes, as Feedly's Ask AI does. Ask anything about the article, follow up, or start from one of the suggestions (summary, background, key points). The answer is written in your reading language. **Save to note** appends a question and its answer to the article's note, under its own heading, separate from the article text.
  - Choose the AI (Claude Code, Codex, an API gateway or a local LLM), the model and the thinking level right in the box, or in the new **Ask AI** section of the settings; both stay in step. Claude Code starts with Opus at medium thinking. Opus answers most carefully but uses more of a Claude subscription's limits; switch to Sonnet or Haiku for quicker answers.
  - The globe button lets the AI search the web for this article until you close it. It is off by default, and is not offered for a local LLM.
  - **Stop** cancels a question that takes too long; your question goes back into the box.
  - Conversations are kept per article until you quit Obsidian.
- The interest tags box moved from **/** to **#**. The command "Go to interest tags" is unchanged.
- Feedian's own calls to Claude Code no longer follow an output style you set for Claude Code (such as Explanatory), so translations and answers contain only what was asked for.
- Fixed: changing a setting could show an error when the reader's tab had not been opened since Obsidian started.

## 0.34.1 — 2026-12-18

- Fixed: ⌘K / Ctrl+K, the keys after G, Shift+J/K and Shift+A could do nothing. Obsidian handles keys before the reader sees them, so a hotkey such as ⌘K was taken first, and inside an open article only the article's own keys worked. The reader now receives its keys through Obsidian's own mechanism for views, ahead of hotkeys, and these keys also work with an article open (⌘K, G then a key and Shift+J/K close the article first).

## 0.34.0 — 2026-12-17

- **All feeds in one card grid.** The card view now has the same **All feeds** / **By column** switch as one-column reading, above the cards. **All feeds** mixes the articles of every feed (up to 300, in the order you chose) into a grid of cards that fills the width, like an expanded column; **By column** is the usual view and stays the default. The command "Switch the card view between all feeds and by column" does the same. Going to a column (⌘K / Ctrl+K) from the grid switches back to By column.

## 0.33.0 — 2026-12-17

- **Feedly's keyboard shortcuts.** The reader now answers to the keys listed in Feedly's help, in addition to the ones it already had:
  - **⌘K / Ctrl+K** opens Go To: type the name of a column or feed and jump to it (saved articles are there too).
  - **G then T** goes back to the start (all columns, first column), **G then A** shows all articles in one column, **G then L** shows saved articles (Feedly's Read Later), **G then O** opens Subscriptions in the settings, **G then P** opens the settings.
  - **Shift+J / Shift+K** go to the next or previous column; when you are looking at a single feed, to the next or previous feed.
  - **Shift+A** marks every article in the selected column (or in one-column reading, every article in the list) as read. **X** marks the article as read and hides it; in an open article it then shows the next one. Both show a notice with **Undo**.
  - **?** shows every key, grouped as in Feedly's help.
  - Keys work the same with Caps Lock on.
- Each new action is also a command, so you can give it a hotkey of your own.
- Not added: G then I (Feedly's Index), Ask AI (/ still goes to your interest tags), pinning the sidebar ([ and ] still move the columns), and saving to Feedly boards, Buffer or Evernote. T still translates.

## 0.32.3 — 2026-12-17

- Fixed: Obsidian could warn about a duplicate `overflow` style in the plugin's stylesheet. The column view looks and works as before.

## 0.32.2 — 2026-12-17

- Fixed: in one-column reading, articles that arrived while it was open were not added, and the count ("Article 2 of 6") stayed out of date until you switched modes. New articles now follow the ones already shown, so the place you are reading does not move.
- Fixed: in one-column reading, pressing Good, Bad or Save could look unchanged with themes whose accent colour is close to the icon colour. The icon is now filled in, as on the cards and in the popup, with a tinted background and an outline.
- A pressed Good or Bad button now just says "Rated Good" or "Rated Bad" when you point at it.

## 0.32.1 — 2026-12-17

- In one-column reading, ↑/↓ now scroll the page as usual; J/K (or N/P) jump to the next or previous article.
- **By column** now has arrows in the side margins to move to the neighbouring column, as in the column view.
- Fixed: after choosing **By column**, the arrow keys did nothing until you clicked the articles.

## 0.32.0 — 2026-12-17

- **Read in one column, without stopping.** A new button at the top (or the command "Switch between columns and one-column reading") shows the full text of the articles in one column, one after another, like Reddit. More articles load as you near the end, so you read on from article to article without a break, like the AutoPagerize extension. ↑/↓ jump to the previous or next article; the article at the top of the view is the one you are reading, so it is marked read and the keys for saving, rating, translating and the original page act on it. Articles in other languages are translated when you reach them. A switch shown only in this mode chooses **All feeds** (all columns mixed, in the order you chose) or **By column**, where tabs and ←/→ change the column.
- **Left and right in an open article start at the top of the next column.** With an article open, ← and → (and the side arrows) now show the first article of the neighbouring column instead of the one at the same height. Going back to a column you left returns to the article you were reading there, until you close the article.

## 0.31.0 — 2026-12-17

- **Reorder columns from the column bar.** Pull a column name up or down out of the bar above the columns, move it sideways and let go: the column moves before or after the name you drop it on. Dragging sideways still scrolls the columns, and Esc cancels a move.

## 0.30.0 — 2026-12-16

- **Keep articles out of search.** A new setting, **Hide articles from search**, adds the article folder to Obsidian's Excluded files, so the many article notes stay out of search, the quick switcher, the graph and link suggestions. Saved articles are hidden too; the file explorer still lists them, and Feedian works as before. Turning it off removes only what Feedian added.

## 0.29.1 — 2026-12-16

- The first choice of the text/video switch is now called **All** instead of Normal, in every language.
- In **Notes in your vault**, the titles of related notes now take up to two lines instead of being cut off after one. Point at a title to see all of it.

## 0.29.0 — 2026-12-16

- **Show text or videos on their own.** A new switch at the right end of the feed bar shows **Normal** (everything, as before), **Text** (no video feeds) or **Videos** (only YouTube and other video feeds). Columns with nothing to show are hidden while you look at one kind. The command "Switch what to show: normal, text only, videos only" cycles through the three.
- **Video feeds are marked ▶️ in Add a feed**, in the catalog results and among the sites found.
- **Drag folders in the feed bar to move columns.** Drop a folder before or after another folder, or onto a column; you can also drop a column heading on a folder.

## 0.28.1 — 2026-12-16

- **A topic now brings several sites.** When you type a topic that is not in the catalog (psychology, security, robotics) and press Enter, Feedian subscribes to up to three sites the AI found, in one column, instead of one. Sites in the language you typed come first, then other languages, then videos. If fewer than three have a feed, it adds the updates of sites without one. Without an AI, it subscribes to Bing News results, as before.
- Faster and steadier: all the sites found are checked at once, and one slow site no longer holds up the rest.

## 0.28.0 — 2026-12-16

- **Subscribe just by typing what you want.** When the catalog has nothing for the words you type in **Add a feed**, press Enter and Feedian finds the site and subscribes to it, with no further choices:
  - A site's name (even an abbreviation) is recognised from the publishers in a Google News search, in a second or two. Anything else goes to the AI chosen for web search, which looks for the best site; Feedian checks the feeds itself.
  - If the site has no feed, Feedian follows its updates (sitemap, page or news search), as it does for an address you paste. If no site fits, it subscribes to news on your words.
  - The result appears in the same window, where you can undo it or subscribe to the other sites found.

  Without an AI, names still work; topics become news subscriptions. Google's and Bing's web search pages refuse automated access, so Feedian does not use them.
- Feedian no longer waits forever for a server that can't be reached (Google or YouTube from mainland China, for example). It gives up after a while, moves on to the next way of finding the site, and says so when Google News could not be reached.
- The catalog search no longer counts feeds that share only part of a word or topic as matches. They are listed below as similar feeds.

## 0.27.1 — 2026-12-16

- The **Translate into** list in Japanese is now in あいうえお order throughout: names written in kanji, such as 韓国語 and 中国語, are placed by their reading instead of all coming last. The lists of countries and regions are sorted the same way.
- In Arabic, these lists no longer count the article "ال" when sorting. In the Indonesian language list, two languages that had an English or a repeated name now have their own.

## 0.27.0 — 2026-12-16

- **Translate into more than 120 languages, up from 25.** The **Translate into** list now has nearly every written language with about 5 million speakers or more, such as Ukrainian, Polish, Dutch, Punjabi, Burmese, Amharic, Hausa and Zulu. Each language is shown by its name in your language and in its own. The languages you read come first.
- Regional variants to translate into: **English** and **English (GB)**, Spanish for Latin America and for Spain, Portuguese for Brazil and for Portugal, and German with or without Swiss spelling. By default Feedian follows Obsidian's language, now including English (GB), European Portuguese and the other languages in the list; for Spanish and German, your device's region decides. Google Cloud Translation has one English and one Spanish, so English (GB) is not offered with it and both kinds of Spanish come out the same.
- Languages that DeepL or Google Cloud Translation can't translate into are greyed out while that service is selected. The AI services can be asked for any of them, but quality varies for languages with little text online.
- Better language detection: articles in Ukrainian, Polish, Dutch, Swedish, Greek, Hebrew and many others are now recognised, so they are no longer taken for another language or left untranslated.
- Fixed: translating into Filipino with DeepL did not work.

## 0.26.3 — 2026-12-16

- **Arrows at the left and right edges of the reader.** When there are hidden columns on a side, a faint arrow appears in the margin beside the columns, clear of the article cards. Click or tap it to move by one column; it stays in place, so you can press it repeatedly. It becomes clear when you point at it.
- Fixed: the columns could end up shifted sideways when the selected article was in a hidden column.

## 0.26.2 — 2026-12-16

- **Click the arrows to move the visible columns.** The frame in the bar of all the columns now always has an arrow at each end that has more columns beyond it. Click or tap an arrow to move by one column. Before, the arrows appeared only while the bar was selected, and could not be clicked.

## 0.26.1 — 2026-12-16

- **Phones and narrow panes: the header no longer overlaps.** When the buttons, the languages and regions, and the tag box do not fit in one row, they now take two rows. While you type tags, the box stays within the screen.
- **Phones: articles are readable again.** The article popup was wider than the screen, so most of the text and buttons were cut off. It now fits the screen, the buttons wrap, and the related notes and articles follow below the article. The triangle buttons for moving between articles are in a row below the popup instead of on top of the text.
- **Phones:** the keyboard hints at the bottom are hidden, and you can scroll the last card clear of Obsidian's bottom bar.

## 0.26.0 — 2026-12-16

- **Move a feed to another column by dragging it.** Open a folder in the feed bar and drag a feed onto another folder, onto a column, or onto a column's name in the bar of all the columns (hidden columns too). The place that will take it gets a dashed frame. All of the feed's articles then go to that column, even when a topic column you added would have collected them. If you later remove an added column, the feeds you moved there return to the column they came from. Note and tag columns only show articles from other columns, so feeds cannot be moved there.
- **Right-click a feed in a folder of the feed bar** to copy it, rename it or unsubscribe.
  - **One feed in several columns.** Choose **Copy feed**, then right-click another folder and paste. It stays one subscription: it is fetched once, and read, saved and rated states are the same in every column. When a feed is in several columns, its menu has two separate actions: **Remove from “(column)” (stay subscribed)** and **Unsubscribe (remove from all columns)**. Exports keep all of its columns: JSON and CSV have one entry per column, and OPML lists the feed in each folder.
- **Right-click a folder in the feed bar** to add a column, rename the column or remove it. Right-click the empty part of the bar to add a column.
- Columns you added now have a folder in the feed bar even before they hold a feed, so you can move or paste feeds into them.
- **As many columns as fit.** The number of visible columns now follows the width of the reader, and the maximum of 8 is gone. Settings → **Minimum number of columns** replaces **Visible columns**: enter a number to always show at least that many, however small the window (the columns get narrower), or leave it empty for automatic. Phones always use automatic. The old setting was a maximum, so its value is not carried over.
- **Sites that never get past their security check in Web viewer.** The “are you human” check of some sites never finishes in Obsidian's Web viewer, although they open in an ordinary browser. Feedian now notices when an original article is stuck like this and offers to open it in the external browser. That site then always opens there, while other sites keep using Web viewer. The list is in Settings → **Sites to open in the external browser**, where you can add or remove sites.
- Removing a column no longer unsubscribes from feeds that are also in another column.

## 0.25.0 — 2026-12-16

- **Reach the hidden columns with the arrow keys alone.** When there are more columns than fit, pressing ↑ at the top of a column now moves to the bar that shows all the columns. There, ←→ shift the visible columns, Home/End go to either end, and ↓ returns to the articles. While you are on the bar, its frame is thicker and has arrows at both ends.
- **Click a hidden column to show it.** Clicking a column's name in that bar now shifts the view left or right just enough to show that column, and selects it. Before, the click was read as a position along the whole bar, so the view did not always move to the column you clicked. Dragging the bar now moves smoothly past one column.

## 0.24.1 — 2026-12-16

- **German: one form of address.** Three recently added texts (the notice for sites without a feed, the first question about translating originals, and the description of that setting) used the formal "Sie"; they now say "du" like the rest of the interface.
- **French and Simplified Chinese: Obsidian's own name for Web viewer.** The command **Translate page in Web viewer or show original** now uses the name Obsidian shows in those languages.

## 0.24.0 — 2026-12-16

- **Translate original articles in Web viewer.** An original article you open from Feedian in Obsidian's core plugin Web viewer is translated in place when it is in another language, with the translation service and language you chose for Feedian; layout, pictures and links stay. Feedian translates what is near the visible part first and goes on as you scroll. Feedian asks once, before the first automatic translation, and says where to turn it off; it does not ask again. It starts turned off if you had turned off automatic full-text translation; change it with Settings → **Translate original articles automatically**.
  - Every Web viewer tab gets a translate button: press it to translate any page, press again to see the original. The command **Translate page in Web viewer or show original** does the same. Pages you did not open from Feedian are never translated on their own.
  - Text in input fields, code and navigation is neither translated nor sent. Desktop only.
- **Choose the browser for original articles.** Settings → **Open originals in** has three choices: follow Obsidian's setting (the default, as before), the internal browser (a new tab of Obsidian's core plugin Web viewer; the article popup closes so the page is visible), or the external browser (your system's default, whatever Web viewer is set to). It applies to the button and link in the popup, <kbd>V</kbd> and the **View original** command. If Web viewer is off, the external browser is used and a notice says so.
- **No more "prohibited" cursor while a feed is being added.** The Subscribe button used to be disabled while Feedian looked for updates, which turned the pointer into a no-entry sign even though the site was then added. It now reads "Adding" with a progress pointer. Subscribing to news and searching the web behave the same way, and pressing again while it works does nothing.

## 0.23.0 — 2026-12-16

- **Follow sites that have no feed.** When the address you add or paste has no RSS or Atom feed, Feedian no longer gives up. It looks in this order:
  - **Sitemap:** new pages listed with dates in the site's sitemap (it checks robots.txt and the usual places) become articles, with each page's own title, description and picture.
  - **Page watch:** new article links that appear on the page (or the site's home page) become articles; links that turn out not to be articles are skipped.
  - **News search:** for sites that refuse automated access, Feedian follows their new articles through a Google News search for the site, the most complete list, and adds the summary, the original link and the picture from a Bing News search when it has the same article. Feedian never works around a site's refusal. Summaries come only with some articles, the full text can't be shown (open the original to read), and the site's logo is used as the picture.

  Addresses that only forward to the site (another domain name) are followed to the real one. Settings → Subscriptions shows how each of these is followed. Subscriptions found by news search export to OPML as their Google News feed; sitemap and page subscriptions stay in Feedian's JSON and CSV exports only.

## 0.22.0 — 2026-12-15

- **Rename columns and feeds.** Click the pencil in a column's heading (it shows when you point at the heading) or double-click the heading to give the column your own name; the feed bar's folders follow. Feeds can be renamed from the pencil beside each feed in Settings → Subscriptions, or from the heading while viewing a single feed. The new name shows on cards, in the article view and in exports; leave the name empty to go back to the original. Both also have commands (**Rename selected column**, **Rename the feed of the article**).
- **Move between articles without leaving the full-text view.** ↑ and ↓ open the previous and next article in the same column, ← and → open an article in the column to the left or right (at the same height, or that column's last article). Triangle buttons around the article do the same; each one names the article it leads to and is dimmed when there is none. While an article is open, the arrow keys move between articles, so scroll with Space, Shift+Space, Page Up/Down or the mouse. Each direction is also a command.
- **Japanese and other non-English articles no longer turn into garbled text.** Pages in Shift_JIS, EUC-JP and other encodings (ITmedia's articles, for example) were read as UTF-8. Feedian now reads each page and feed in the encoding it declares (the HTTP header, a byte-order mark, the page's meta charset or the feed's XML declaration), and tries the common ones when nothing is declared. Articles that were already saved garbled are fetched again when you open them.
- **Good and Bad show clearly when pressed:** the pressed button gets a filled icon, a tinted background and an outline (not only a colour change), gives a short bounce, and its label says it is on and that pressing again undoes it.
- **Thinking levels read the same in every AI setting:** in Japanese 低・中・高・超高・最大 (Low, Medium, High, Very high, Maximum); Korean and Hindi also switch from amounts to levels.

## 0.21.0 — 2026-12-15

- **Twelve more languages to read in:** Russian, Turkish, Persian, Urdu, Bengali, Vietnamese, Thai, Filipino, Swahili, Marathi, Telugu and Tamil. Each can be chosen as a reading language and as a translation target, the catalog's fields have names in each, and Feedian recognizes articles written in them (so it knows when to translate). The catalog gains 152 feeds in these languages, from the same hand-checked list as 0.20.0: independent and exile media, public broadcasters, fact-checkers, think tanks and official sources. The interface itself stays in its 13 languages.
- **Thirteen more countries and regions to choose from:** Russia, Kazakhstan, Estonia, Latvia, Lithuania, Türkiye, Iran, Pakistan, Bangladesh, Vietnam, Thailand, Kenya and Tanzania.
- **Feed suggestions put feeds on your chosen topic first.** A feed reached only through a related topic could come before feeds on the topic itself, for example a neuroscience podcast at the top of suggestions for "politics", once the catalog had many politics feeds. Feeds that carry the topic you chose (or one under it) now come first.

## 0.20.0 — 2026-12-15

- **358 more feeds in the catalog** (1,544 → 1,902), taken from a hand-checked list of major sources by language and country: newspapers and broadcasters, YouTube channels, independent blogs and specialist media, think tanks and research institutes, and government bodies, central banks and statistics offices, in all 13 languages. The list also had feeds in languages Feedian does not cover yet (Russian, Turkish, Persian, Urdu, Bengali, Vietnamese, Thai, Tagalog, Swahili and others); those were left out. Feeds that refuse automated requests, or that post less than once a month, were left out too.
- **Eight more countries and regions to choose from:** Lebanon, Syria, Israel, Senegal, Cameroon, Burkina Faso, Mali and Benin, so local news from the Levant and French-speaking West Africa reaches the people who follow those places.

## 0.19.0 — 2026-12-14

- **Paste a link to subscribe.** Paste a web address into the reader (⌘/Ctrl+V) and Feedian subscribes at once: a feed, a site, or just one of the site's articles. When the page names no feed, Feedian looks at the site's top page and the usual feed addresses (/feed, /rss.xml, /atom.xml…). Pasting an address into the search (+) subscribes without pressing Enter, pasting into the tag field subscribes instead of adding a tag, and the new command **Subscribe to the address on the clipboard** can have a hotkey. Pasting a feed you already follow says so.
- **When a thumbnail cannot be shown, Feedian now falls back step by step:** first another meaningful picture in the article (the large or captioned pictures in the article itself, not the logo, ads, author photos, related links or comments around it), and if there is none, the site's logo, fitted inside the card rather than cropped. Only if neither can be shown does the card show the feed's letter. Each picture is actually loaded before it is chosen, so a picture that will not display is not picked. Articles that found no picture in 0.18.0 are tried once more, this time for the logo.

## 0.18.0 — 2026-12-14

- **Far more articles have a thumbnail.** Many feeds carry no image at all, so their cards showed only a letter. Now, for an article without an image, Feedian looks at the article's page once and uses the picture the page gives for sharing (og:image, or failing that twitter:image, the page's JSON-LD image or the first real picture in the article). It does this in the background after each refresh, newest articles first, and for articles already in your vault. On a test vault, cards with a picture went from 64% to 97%. This can be turned off in Settings → **Thumbnails from article pages**.
- **A thumbnail that fails to load no longer leaves an empty box:** the card shows the feed's letter instead, and Feedian tries the article page's picture once.
- Feed images are chosen more carefully: tracking pixels, emoji, small icons, avatars, SVG logos and feed ads are skipped, lazy-loaded images (data-src) are read, relative addresses are resolved, and media:content is used even when the feed does not say it is an image.

## 0.17.1 — 2026-12-14

- In Settings → **Commands and hotkeys,** commands are now listed in order of importance, from opening the reader and moving between articles down to export and import, instead of picking out the most-used ones with a stronger background. Every row now looks the same.

## 0.17.0 — 2026-12-14

- **Every action is now a command,** so you can run it from the command palette or give it a hotkey of your own. New commands cover what was only on single keys or buttons in the reader: select the next or previous article, the article in the next or previous column, the first or last article in a column; move the columns forward or back; expand the selected column or go back; remove the selected column; go back to all columns from a single feed; open the note of a note column; and go to the interest tags. **Next article** and **Previous article** (J/K) are commands too. The single keys in the reader work as before.
- **Translate article or show original** now does what <kbd>T</kbd> does: with an article open it switches between the translation and the original, and otherwise it opens the selected article translated.
- New section in Settings, **Commands and hotkeys,** with a slightly tinted background: it lists the single keys and has a **Set hotkeys** button that opens Obsidian's Hotkeys filtered to Feedian. Below it, every Feedian command is listed with its current hotkey and a button that opens Hotkeys for just that command. The most-used commands (open reader, refresh, add feed, open article, next and previous article, save, read, translate, view original) come first, with a slightly stronger background and a thick line on their leading edge, so they stand out without relying on color alone.

## 0.16.0 — 2026-12-14

- **Export and import subscriptions** is now its own section in Settings, just above **Subscriptions**, instead of the first row inside it.
- Key parts of Settings stand out a little, with a faint tint of the accent color that keeps to Obsidian's quiet look: **Export and import subscriptions** and **Subscriptions** most, **X** and **Translation service** a step less, and **Maximum number of articles** in accent-colored text. So that they do not rely on color alone, the two levels also differ in the line on their leading edge (thick and thin), and the article maximum is in bold.
- Japanese: the export and import wording (section, buttons, commands and notices) now uses エクスポート and インポート.

## 0.15.1 — 2026-12-14

- The export and import row in Settings → **Subscriptions** no longer stretches tall and narrow: the description, the buttons and the note now sit one under another, with the note below the buttons.
- **The note now recommends JSON or OPML, not JSON alone.** The safety concern is only with CSV, whose cells a spreadsheet app can read as formulas; JSON and OPML are equally safe. JSON remains the better choice for your own backup, as it keeps everything, X subscriptions included.

## 0.15.0 — 2026-12-14

- **Export and import subscriptions as OPML,** the standard format for moving subscriptions between feed readers (Feedly, Inoreader, NetNewsWire and most others). **Export OPML** sits next to Export JSON and Export CSV in Settings → **Subscriptions** and in the command palette, and **Import…** now also takes OPML files. Feedian's OPML puts each column in a folder named after it, and keeps the column, kind and full-text setting in its own attributes, which other readers ignore, so a round trip through Feedian loses nothing. In other readers' OPML, nested folders are read, and the innermost folder becomes a Feedian column when Feedian knows its topic (“Tech”, “Sports”); feeds in other folders go to the column of their topic in the catalog. X subscriptions are left out of OPML, as other readers cannot read them. JSON stays the recommended format for backups.

## 0.14.0 — 2026-12-14

- **Export and import subscriptions as JSON or CSV.** In Settings → **Subscriptions**, or from the command palette, **Export JSON** and **Export CSV** save your subscriptions to a file at the top of your vault: each feed's address, title, site, language, kind, column and full-text setting (not fetch state or internal ids). The settings recommend JSON: a CSV opened in a spreadsheet app can have cells read as formulas. **Import…** adds the subscriptions in a JSON or CSV file; feeds you already follow are skipped, and new ones are fetched at once. Import also reads JSON lists and CSV files from other readers: a `url`, `xmlUrl` or `feed` column (or the first column without a header), plus `title`, `category` and `htmlUrl`; a folder name such as “Tech” goes to the matching column, and unknown ones go by the catalog’s topic, so an import does not add columns of its own. The CSV has a byte-order mark so Excel opens it correctly, and values a spreadsheet could take as formulas are prefixed with `'`, which import removes.

## 0.13.0 — 2026-12-14

- **Subscribe to news on any keywords.** Type words in the search (**+**) and choose **Subscribe to news on “…”**: Feedian subscribes to Bing News results for them, newest first, as a feed of its own. You can follow a topic even when no site offers a feed for it. The language and country of the results come from the keywords and your reading languages and countries (Simplified Chinese uses Singapore, as Bing returns nothing for mainland China). The keywords are sent to Bing; this uses Bing’s public RSS output, not an official API, so it may change.
- **An empty tag or note column** also offers **Subscribe to news on …** for each of its main topics, so the column can fill at once.
- **Links go straight to the article.** Bing’s click-through links are replaced by the original article’s address, so opening an article does not pass through Bing, and an article is never taken in twice because the link changed. Each article keeps its outlet’s name and image.
- **The same article from two feeds is taken in once.** An article whose address is already in your vault (from a site’s own feed and a news search, for example) is skipped.

## 0.12.0 — 2026-12-14

- **Good and bad.** Rate an article with 👍 or 👎 in the article window, or press **+** or **−** (in the reader too). Ratings are only for you: they shape your Recommended order and are never shared. A bad rating tells Feedian clearly that you do not want more like it, which closing an article quickly cannot. Saving still counts like a good rating; rating a saved article bad takes the save out of the picture. Press the same button again to undo. A bad rating also lowers the feed a little in Recommended order (a bad article counts like three you passed over), and undoing it restores the feed. The rating is also written to the article note’s `rating` property (`good` or `bad`), so Bases can use it. Rated cards show a thumb in the corner.
- **Tag columns (preview).** **Add column** now lists the tags in your vault whose topic Feedian can tell, most used first, and finds them by name. A tag column gathers the articles on that tag’s topics; its title is the tag without “#”. Tags that sort notes of every kind (#inbox, #todo) are not listed.
- **Note columns (preview).** Turn a note into a column of articles on the topics of its tags: right-click the note → **Add as a Feedian column**, run **Add the current note as a column**, or type the note's name in **Add column** (or the free slot on the right). A note without tags uses the tags of its linked notes that at least a third of them carry.
- **How Feedian reads a tag’s topic.** From its name (#history, the “economics” in #labor-economics, or a kanji name ending in 史, “history of”), and from your vault: the topics that come up far more often than usual in the notes with the tag and in the notes they link to, and the tags used with it. A topic counts for a note only when it comes up at least twice, not when it is mentioned in passing. A tag needs at least three such notes, and the difference must pass a statistical test (Dunning’s log-likelihood, p < 0.001), so a tag on two or three notes does not take a topic by chance. “World news” and “Local news” say where news happens, not what it is about, so they are never a tag’s meaning. Topics work in every language, so a Japanese #古代ギリシャ tag brings English history articles.
- **An empty tag or note column offers feeds for its topics:** a button for each of its main topics (up to three) searches the catalog for that topic.
- **In tag and note columns,** each card shows the tag and topic it matched (“#古代ギリシャ → History”), and the column title lists them all. Articles matched on a narrow topic come first; those matched only on a broad one (that many articles share) come last. Articles stay in their topic columns too. The default four columns and the free slot for a fifth are unchanged.
- **New topics: Economics, Mathematics, Psychology and Linguistics,** in all 13 languages. Economics is part of Business & economy.
- **Katakana words are kept whole.** Related notes, Recommended order and note columns split unknown katakana words such as プラグイン into fragments (プラグ, イン), so a fragment could match an unrelated article. Runs of katakana are now joined back into one word. ローカル no longer counts as the “Local news” topic, as “local” already did not.
- **Two-kanji words inside longer words.** A topic column no longer matches a two-kanji word inside a longer one: 集中 (focus, for Productivity) in 特集中 (now featuring) is not a match.

## 0.11.0 — 2026-12-13

- **Translate with a local LLM.** Choose **Local LLM** as the translator in Settings → **Translation** to translate with an AI running on your own computer or network, so articles never leave it. Feedian finds Ollama, LM Studio, llama.cpp, llamafile, LocalAI, MLX, vLLM, Jan, GPT4All, KoboldCpp, text-generation-webui, TabbyAPI and SGLang on their usual ports, lists their models, and works with any other server that speaks the OpenAI API: enter its address. An API key is needed only for servers that ask for one. Small models that break the reply format are retried in smaller pieces, and the thinking of reasoning models is removed.
- **Slow models are kept for the Translate button.** A local model that translates fewer than 10 characters a second (slower than you read) can't keep up with automatic translation and would hold the server so that the article you open waits. When Feedian measures that twice in a row, or one request takes over two minutes, it stops using that model for automatic translation and tells you why; the Translate button still uses it. Models that think before answering are usually the slow ones. Choose another model, or press **Try again** in the settings, to translate automatically again.

## 0.10.1 — 2026-12-13

- Fixed the warning "This assertion is unnecessary since it does not change the type of the expression" in the tag box. Newer TypeScript types already give the input event its exact type, so the code now checks for the property instead of asserting the type. Nothing changes in use.

## 0.10.0 — 2026-12-13

- **Order is priority: languages, countries and tags.** Languages, countries and regions, and interest tags are now ranked by their order: drag them (or use ↑↓, and <kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> on a tag) to put the most important first. Each row shows its rank, and each language its share. With two languages you get 67% and 33% of feeds by default; the **Balance** slider sets how much to favour the languages higher in the list, from almost even (51:49) to mostly the first (90:10). With two countries, topics that differ by country (politics, sports, business…) come 2:1 from the first, and the second still gets its share. Earlier tags get more feeds when Feedian subscribes from the catalog (on average still **Feeds per tag**: with three tags and 3 per tag, 4, 3 and 2), and count more in **Recommended** order. Your current languages are kept, ordered by their old shares, and the slider is set to match them (60 and 40 become 60:40).

## 0.9.0 — 2026-12-13

- **X timelines, lists and accounts.** Subscribe to your X home timeline, any X list, or any account's posts, using your own X API keys. Create an app in the X Developer Portal with Read permission and enter its four keys (API Key and Secret, Access Token and Secret) in Settings → **X**. Then paste an x.com address (`x.com/home`, `x.com/i/lists/…`, `x.com/handle`) or type `@handle` in the search (**+**), or use **Home timeline → Subscribe** in the settings. Posts appear as cards with the author, the text with full links, and the images.
- **Close to real time.** Feedian checks X every 2 minutes by default (set it in Settings → **X**). X bills your developer account per post read (about $0.005 a post in 2026), not per request, so Feedian reads only posts newer than the last one it has: when nothing is new, a check costs nothing. Lists cannot ask for only newer posts, so Feedian reads the latest 10 and reads on only if all of them are new. The first check of a new source reads 20 posts. Feedian signs requests on your device; the keys never leave it except to X.

## 0.8.1 — 2026-12-13

- **Favicons in the feed bar.** Each feed in a folder now shows its site's favicon before its name, as in a browser's bookmarks bar. Feedian takes the icon from the site itself (its `/favicon.ico`, or the icon its home page names), never from a third-party icon service, and remembers it. Sites with no icon show their initial. The folder list now opens as Feedian's own dropdown, so the icons also show on macOS, where Obsidian's menus are the system's. Move the pointer to the next folder while one is open to switch to it; use the arrow keys, <kbd>Enter</kbd> and <kbd>Esc</kbd> in the list.

## 0.8.0 — 2026-12-13

- **Feed bar.** Below the tag box, your subscribed feeds now sit in a folder for each genre, like the bookmarks bar in a browser. Click a folder to see its feeds with their unread counts, and choose one to see only that feed's articles; **×** or <kbd>Esc</kbd> brings back all columns. The folder menu can also open the genre's whole column. Folders that do not fit go under **»**. Turn it off in Settings → **Feed bar**.
- **New catalog sooner.** Feedian now checks for a new catalog every hour instead of once a day, and when one arrives it adds matching feeds for your tags right away. This version also bundles the latest catalog (1,363 feeds).

## 0.7.0 — 2026-12-13

- **Codex and API gateways for translation and web search.** Besides Claude Code, Feedian can now use:
  - **Codex** on your computer. It runs in a read-only sandbox in an empty folder, with your own Codex settings, rules, apps and plugins turned off.
  - **Any AI model through an API gateway**: an OpenAI-compatible endpoint such as OpenRouter, LiteLLM or a local Ollama. Enter its URL, the model name and, if needed, a key. This also works on mobile. Turn on **Web search through the gateway** if your gateway and model can search the web; otherwise the AI suggests sources it already knows, and Feedian still checks each one.
- **AI for web search.** A new setting chooses which AI searches the web for feeds. By default it is the one used for translation, or any that is available.
- Fixed the warning "This assertion is unnecessary" for good: the code no longer uses `!` on array items and looked-up values, and gives each a fallback instead.

## 0.6.0 — 2026-12-13

- **Search the web for feeds, in plain words.** In the search (**+**), type what you want to read about in your own words and choose **Search the web**. Claude Code looks for websites and YouTube channels in your languages and countries, using web search only. Feedian then checks each one itself: it follows the feed the page links to, tries the usual feed addresses when there is none, turns YouTube channels into their feed without Shorts, and keeps only feeds that work, are still updated and do not post too much. Subscribe right from the results; they go to a column for your topic. Desktop only, with Claude Code installed; it takes 20–60 seconds.

## 0.5.2 — 2026-12-13

- **Drag columns to reorder them.** Grab a column by its header and drop it to the left or right of another.
- **Every column can be removed** with × on its header, not only the ones you added. Removing a column of your subscriptions asks first, then unsubscribes from its feeds; feeds from the catalog are not subscribed again automatically.
- The **Add column** button now shows its name, so it is easier to find. When there are fewer columns than fit (four of five, for example), the free place on the right is an **Add column** slot.
- Removing an interest tag also unsubscribes from the feeds it added, so its column goes away. One-letter tags such as `A` no longer subscribe to unrelated feeds.
- Articles from feeds you unsubscribed from no longer collect in an “Other” column.
- **Full text, article by article.** Some feeds carry the full text for some articles and only an excerpt for others (The Verge, for example). Feedian now checks each article: when its text is short or ends with “Read more”, the full text is loaded from the page when you open it. This also applies to articles already in the reader.

## 0.5.1 — 2026-12-13

- The feed catalog now updates from GitHub by default, once a day, so feeds added by the catalog reviews reach you without a new release. It was off before; it is turned on once for everyone. Turn it off in the settings to keep the catalog bundled with the plugin.
- New catalog feeds: CNN (English, Spanish and Brazilian YouTube channels, without Shorts), CNN Arabic, news from Ireland, New Zealand, Singapore, South Africa, Nigeria, the Philippines and Peru, mobile and programming-language feeds, and more.
- Catalog feeds without a title now show their site's name.
- Catalog maintenance: the review has no monthly limit and fills gaps for as long as it can run; feeds that fail for a moment (such as YouTube's frequent 503 errors) are tried again, and the weekly check adds candidates that could not be reached before.

## 0.5.0 — 2026-12-13

- **Add your own columns.** The new **Add column** button (and command) lists the 18 fields and more than 70 narrower topics from the catalog, such as law, mobile, nutrition, sleep, fitness, cars, literature, religion, careers, basketball, tennis, rugby, motorsport, combat sports, esports, language learning and weather & disasters. You can also add a column for videos, or for any word of your own. Articles go to the first column they fit: by the topics of their feed, or by a topic's names (in any of the 13 languages) or your word in the title. Remove a column with × on its header; an empty column offers to find feeds for it.
- New topics: tennis, rugby, motorsport, combat sports, esports, language learning, and weather & disasters, with names in all 13 languages.
- The search shows when a source is state-run or public media.
- YouTube channels are followed without Shorts and live-stream recordings, when the channel has such a list. Feeds found on a channel page (including `@handle` pages) are switched to it.
- Videos count as read only after you have watched for a while, not after a few seconds as with a short article.
- Catalog maintenance: candidates must state their region and kind (article or video), with optional ownership, and are checked by a new script. The coverage report now covers videos, topics, countries, source types and feeds that post too much, and plans the monthly review across them. A helper turns a YouTube channel into its feed without Shorts.

## 0.4.0 — 2026-12-13

- **Search the catalog to subscribe.** The **+** button now opens a search: type a topic in any language (`cooking`, `料理`, `Kochen`), a site name or a domain, and matching feeds from the catalog appear as you type. Subscribe from the results with one click or <kbd>Enter</kbd>; feeds you already follow show as subscribed. With nothing typed, it suggests feeds for your interest tags. Feeds in your languages and countries come first. A site that is not in the catalog can still be added by pasting its address.
- Feeds you subscribe to from the search are kept when you change your languages or countries.
- Claude now thinks little by default when translating (low instead of medium): translations are faster and just as good. If you had kept the old default, it changes to low once.

## 0.3.0 — 2026-12-13

- **Interest tags at the top of the reader.** Type them in the box next to the languages and countries, instead of in the settings. Each tag becomes a chip you can remove with ×; a comma or Enter adds one, and <kbd>/</kbd> jumps to the box. Faint examples from the catalog show what to type. The box stays one line and opens up while you type, so long lists of tags are easy to edit.
- Tags with spaces stay whole (`classical music` is one tag), and tags that differ only in capitals, spaces or hyphens count as one.
- **Translation replaces the original.** Articles in other languages open with the translated title and text; <kbd>T</kbd> switches to the original. While the text is being translated, the popup says so instead of showing the original first.
- **Claude Code by default.** On desktop, Feedian translates with Claude Code when it is installed, and translates the full text when you open an article. Both are now on unless you chose otherwise.
- Titles and summaries of articles already in the reader are translated too, not only new ones, when translation is turned on or the target language changes.
- Articles whose feed only has a summary are now translated in full: the full text is loaded first, then translated.
- Opening an article translates faster: the text is split and translated in parallel, ahead of translations running in the background. At most two background translations with Claude Code run at once.

## 0.2.2 — 2026-12-13

- In the related panel, shared words are quoted the way your language quotes them (“tripod” in English), instead of always in Japanese brackets.
- The READMEs open with a short demo.

## 0.2.1 — 2026-12-13

- Catalog: the monthly review added 11 feeds and removed 15 that had stopped working or no longer fit (512 feeds in all).
- Code changes from Obsidian's plugin review: settings use the newer settings API only on Obsidian 1.13 and later, the full-text extractor builds its page with Obsidian's helpers, and the reader's styles no longer use `!important`. Nothing changes in use.

## 0.2.0 — 2026-12-13

- **Interface in 13 languages.** Korean, Chinese (Simplified and Traditional), Spanish, Portuguese, Arabic, Hindi, Indonesian, French, German and Italian join English and Japanese. Topic names in the catalog are translated too.
- **Countries and regions.** Choose your country and any others you follow, from the globe button at the top of the reader; Feedian asks the first time you open it. Feeds that no longer match your languages and countries are unsubscribed. Politics, sports, business and local news from those countries come first when Feedian subscribes from the catalog.
- **Translation with Claude Code.** On desktop, translate with Claude Code on your computer, using your own Claude plan. Choose the model (Haiku by default) and how much it thinks (medium by default).
- **Automatic language detection.** The language of each article is detected from its text, not taken from the feed.
- **Translate into any language.** Translation goes into Obsidian's language by default. Change it from the language menu in the article popup.
- **Translate the full text on opening.** A new option opens articles in other languages already translated.
- **Catalog upkeep.** A weekly check of every feed, and a monthly review by Claude that adds feeds for languages and topics with few of them.
- **A much larger catalog.** 507 feeds (up from 63) across 13 languages and 18 fields, with the main countries of each language: the US, the UK, India, Canada and Australia for English; Spain, Mexico and Argentina for Spanish; and so on.
- New topics: cars, fashion and beauty, fitness, literature, religion, schools, universities, jobs, cricket and basketball.
- Dates follow your language setting: ISO (2026-12-13) for Japanese, Chinese and Mongolian, 2026. 12. 13. for Korean, Feb 3, 2026 for English and 3 Feb 2026 for English (GB), and DD/MM/YYYY when the interface falls back to English.
- Times are 24-hour in every language (14:05, never 2:05 PM). The article popup shows the exact date and time, and hovering a large card's age shows it too.
- Dates written with month names in other languages (such as "13 Des 2026") are now read.
- New feeds leave the "trial" state after four weeks without problems.

## 0.1.0

- First version: cards in columns, the article popup, related notes, the catalog, personalized order, and translation with DeepL or Google.
