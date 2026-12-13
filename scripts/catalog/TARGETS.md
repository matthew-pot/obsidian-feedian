# カタログの見直しの対象

2026-12-13 の点検（カタログ 512 件）による、埋めるべき穴と、それぞれの収載の条件。月次の見直し（`REVIEW.md`）はこの表の「収載の条件・注意」に従う。

- 「現状」の列は点検の時点のもの。今の数は `node scripts/catalog/coverage.mjs` で見る。
- 優先度：P1＝急ぐ、P2＝次に、P3＝余裕があれば。埋める順番は `coverage.mjs` の「Gaps to fill」が決める（件数の上限は無い）。
- ※の話題は点検の時点で語彙になかったもの。motorsport・tennis・rugby・combat-sports・esports・language-learning・disaster-weather は 0.5.0 で `vocab.ts` に加えた。
- #44〜#48 の取得の方式と手順は、0.5.0 で次のように対応した。
  - #44：`youtube.mjs` と `UULF` の再生リスト
  - #45：`verify.mjs` の `perDay`
  - #46：`ownership`
  - #47：`lint.mjs` で `kind` と `region` を必須に
  - #48：`coverage.mjs` の軸と、月の枠の配分

| # | 区分 | 必要なフィードの種類 | 対象の言語・地域 | tags（vocab.ts の id。※は新設案） | nature / kind | 現状（2026-12-13 HEAD） | 優先度 | 収載の条件・注意 |
|---|---|---|---|---|---|---|---|---|
| 1 | 言語×分野の穴 | ソフトウェア開発・AI・データの専門媒体、技術系企業ブログ | hi、ar、id | software-dev, ai-data, generative-ai, machine-learning | media / personal / article | hi・arは両分野0件、idはAI 0件 | P1 | 英語媒体の機械翻訳だけで成り立つサイトは除く。当該言語の書き手による一次の記事を優先 |
| 2 | 言語×分野の穴 | 金融・投資、環境・エネルギー、ゲームの媒体 | hi | finance, investing, environment, energy, games | media / news / article | いずれも0件 | P1 | 金融は投資勧誘・アフィリエイト中心のサイトを除く。region=IN |
| 3 | 言語×分野の穴 | デザイン・建築・美術の媒体 | hi、ar、id、zh-Hant | design-art, architecture, ui-ux, typography, illustration | media / personal / article | hi・ar 0件、id・zh-Hant 1件 | P1 | 広告記事ばかりのデザイン媒体は除く |
| 4 | 言語×分野の穴 | 趣味・ものづくり（電子工作、写真、手芸、模型） | ko、zh-Hans、zh-Hant、ar、hi、id | hobbies-making, diy-electronics, photography, crafts | personal / media / article | 6言語で0件。全体でも下位話題3つのうち crafts は0件 | P1 | 個人のブログが中心になる分野。月1回以上の更新という条件を満たすかを重く見る |
| 5 | 言語×分野の穴 | エンタメ（映画・ドラマ・音楽）と旅行の媒体 | zh-Hans（CN、SG） | entertainment, film, tv, music, travel | media / article | エンタメ・旅行とも0件 | P1 | 国内の芸能ゴシップ媒体は除き、批評・業界ニュースを選ぶ |
| 6 | 言語×分野の薄い所 | 科学・健康・環境・金融・スポーツ・教育 | zh-Hans、zh-Hant、id、hi | 各分野の id | media / official / article | 各1件 | P2 | 2件目は1件目と性格の違う媒体（例：公的機関と民間媒体） |
| 7 | 下位話題0件 | モバイル（iPhone・Android）の専門媒体 | 全13言語（まず en、ja、ko、zh、es、pt-BR） | mobile, gadgets | media / article | 0件 | P1 | 噂記事の転載ばかりのサイトは除く |
| 8 | 下位話題0件 | プログラミング言語の公式ブログ・リリース告知 | 言語非依存（en中心）＋各言語のコミュニティ | programming-languages, open-source | official / article | 0件 | P1 | 公式の告知（Python、Rust、TypeScript、Go など）は国際向けで region は空。各公式ブログのフィードURLは実際に取得して確かめる |
| 9 | 下位話題0件 | 脳科学・神経科学 | en、ja、de、fr、es | neuroscience | media / official / article | 0件 | P2 | 大学・研究機関のプレスリリースも可。疑似科学を除く |
| 10 | 下位話題0件 | 栄養・メンタルヘルス・睡眠・フィットネス | 全13言語 | nutrition, mental-health, sleep, fitness | official / media / article | 4話題とも0件 | P1 | 健康分野は誤情報の害が大きい。公的機関・医学会・医学系媒体を優先し、サプリや商品の販売サイトを除く |
| 11 | 下位話題0件 | 法律（判例、法改正、法曹向けニュース） | 国ごと（JP、US、GB、DE、FR、IN、BR など） | law | official / media / article | 0件 | P1 | 管轄に強く依存するため region を必ず付ける。裁判所・議会・官報の公式フィードを優先 |
| 12 | 下位話題0件 | 文学・詩・書評 | 全13言語 | literature, books-reading | media / personal / article | literature 0件 | P2 | 出版社の宣伝ばかりのものを除く |
| 13 | 下位話題0件 | 宗教・精神文化 | ar、hi、id、en、es、it ほか | religion | media / official / article | 0件 | P2 | 一宗派の布教媒体だけにならないよう、学術的・報道的な媒体と組み合わせる。占いは収載しない |
| 14 | 下位話題0件 | 自動車・EV・モビリティ | 全13言語。region を付ける（市場が国ごとに違う） | cars, energy | media / article | 0件 | P1 | 試乗記の広告記事ばかりのものを除く |
| 15 | 下位話題0件 | 仕事・キャリア（就職・転職・労働市場） | 国ごと | careers | media / official / article | 0件 | P2 | 求人サイトそのもののフィードは宣伝なので除く。労働統計・労働行政の公式は可 |
| 16 | 下位話題0件 | バスケットボール | en（US）、ko、zh、es、id、pt-BR | basketball | media / official / article | 0件 | P2 | リーグの公式は official。region を付ける |
| 17 | 下位話題の新設 | モータースポーツ、テニス、ラグビー、格闘技、eスポーツ | 各国 | motorsport, tennis, rugby, combat-sports, esports | media / official | 0.5.0 で語彙に追加 | P3 | 表記は vocab.ts と sub-labels.ts で13言語にそろえてある |
| 18 | 下位話題の新設 | 語学学習 | 全13言語 | language-learning（education の下） | media / personal / video | 0.5.0 で語彙に追加 | P2 | 多言語のリーダーと相性がよい。動画（#38）と組みで |
| 19 | 国の穴（ゼロ） | 総合ニュース・政治・経済・スポーツ・暮らし | IE、NZ、SG、ZA、NG、PH（en）、PE（es）、BE（fr）、QA、JO（ar） | politics-society, domestic-politics, business, sports, lifestyle | news / media / article | 10か国が0件 | P1 | 国によって関心が違う分野では、他の国のフィードは事実上候補に出ない。各国最低でも政治・経済・スポーツの3件 |
| 20 | 国の穴（薄い） | 同上 | CA、AU、HK、CO、CL、PT、CH、AT、SA、AE、MA | 同上 | news / media / article | 1〜6件。AU 3件、HK 1件など | P1 | CAは英仏両方、CHは独仏伊の3言語、HKは繁体字。ar の27件のうち16件は region が空で、汎アラブ媒体に偏っている |
| 21 | 国の穴（分野） | 教育・暮らし・旅行・金融の国内媒体 | US、GB、CA、AU | education, lifestyle, travel-regional, finance | media / official / article | GB 教育0件、CA・AU は多くの分野で0件 | P2 | 英語圏は件数が多くても、国ごとの分野は薄い |
| 22 | 情報源の性格 | 統計機関・中央銀行の公表（統計の発表、政策の決定） | 国ごと | finance, business, data-science | official / article | 公式は全体で23件 | P1 | 一次の情報源。記事ではなく告知文のみのものは本文の取り出しが「page」頼みになる |
| 23 | 情報源の性格 | 宇宙機関・研究機関・大学のプレスリリース | 国ごと＋国際 | science, space-astronomy, physics, biology, medicine | official / article | space-astronomy 3件、physics・biology 各1件 | P1 | 学術誌の目次フィードも候補。件数が非常に多いもの（プレプリントの全件配信など）は除くか、分野を絞ったフィードを使う |
| 24 | 情報源の性格 | セキュリティの公的な注意喚起（CERT系、脆弱性の告知） | 国ごと | security | official / article | security 3件 | P2 | 更新が多い日がある。件数の多さ（#45）に注意 |
| 25 | 情報源の性格 | 議会・政府・裁判所の公式発表 | 国ごと | domestic-politics, law | official / article | domestic-politics 3件 | P2 | 政府の広報は一方の立場。報道媒体と並べて置く |
| 26 | 情報源の性格 | 気象・防災の公式情報 | JP、US、ID、PH、IN ほか | disaster-weather（environment の下） | official / article | 0.5.0 で語彙に追加 | P3 | 速報性はカードの読み物に向かない。注意報や警報の速報ではなく解説の記事のフィードに限る |
| 27 | 情報源の性格 | 個人の専門家ブログ（ニュースレターのRSSを含む） | 全13言語 | 各分野 | personal / article | 16件 | P2 | 著者が実名、または確立した筆名で、経歴を外部で確かめられるものに限る |
| 28 | 情報源の性格 | 立場の違う媒体の組 | 政治・経済の各国 | politics-society, business | media | 手順は「偏らないよう選ぶ」とだけ書いていた | P1 | 同じ国・分野に性格の違う媒体を2件以上。国営・国家統制の媒体は ownership で示す（#46） |
| 29 | 動画：報道 | 報道機関の公式チャンネル（ニュース解説、ドキュメンタリー） | 全13言語。region を付ける | politics-society, world-news | news / media / video | 動画は全体で0件 | P1 | ライブ配信の録画は UULF の再生リストで除かれる。件数が多ければ解説の再生リストを使う |
| 30 | 動画：科学・教育 | 科学解説のクリエイター、大学・研究機関・宇宙機関の公式 | 全13言語＋国際 | science, space-astronomy, physics, biology, education | official / personal / video | 0件 | P1 | 動画と相性が最もよい分野。疑似科学のチャンネルを除く |
| 31 | 動画：歴史・人文 | 歴史・哲学・美術史の解説、博物館・美術館の公式 | 全13言語 | history, philosophy, culture-humanities, design-art | official / personal / video | 0件 | P1 | 史実の扱いが雑な娯楽寄りのチャンネルを除く |
| 32 | 動画：技術 | カンファレンスの講演、開発者向けの公式（言語、クラウド、OS） | en中心＋ja、zh、ko、es、pt-BR、de、fr | software-dev, devops-cloud, programming-languages, web-dev | official / video | 0件 | P1 | 講演動画は一度に大量に公開される。直近15本の制限で取りこぼす場合があるが、購読して届いた分を貯める使い方なら実害は小さい |
| 33 | 動画：AI | AI研究の解説、論文の解説 | en、ja、zh-Hans、ko | ai-data, machine-learning, generative-ai | personal / official / video | 0件 | P2 | 誇大な宣伝中心のチャンネルを除く |
| 34 | 動画：製品 | ガジェット・スマートフォン・自動車のレビュー | 全13言語。自動車は region を付ける | gadgets, mobile, cars | media / personal / video | 0件（記事でも mobile・cars は0件） | P1 | 提供品のレビューばかりのものを除く |
| 35 | 動画：暮らし | 料理・レシピ、住まい・インテリア、子育て | 全13言語。region を付ける | food-cooking, home, parenting | personal / media / video | 0件 | P1 | 料理は言語圏ごとの差が大きい。各言語で最低1件 |
| 36 | 動画：健康 | 運動・フィットネス・ヨガ | 全13言語 | fitness | official / personal / video | 0件（記事でも0件） | P2 | 医学的な主張を含むものは慎重に。資格を持つ指導者や公的機関の発信を優先 |
| 37 | 動画：ものづくり | 電子工作・DIY・写真・手芸・模型 | 全13言語 | diy-electronics, photography, crafts, hobbies-making | personal / video | 0件 | P1 | 記事では埋まりにくい趣味の分野の穴（#4）を動画で埋められる |
| 38 | 動画：学び | 語学学習、学び方、受験・留学 | 全13言語 | learning, higher-ed, language-learning | personal / official / video | 0件 | P2 | 学習塾などの宣伝チャンネルを除く |
| 39 | 動画：ゲーム | パブリッシャーの公式（予告編）、レビュー・解説 | 全13言語 | video-games, board-games, esports | official / media / video | 0件 | P2 | 公式の予告編は件数が多い。解説・レビューを優先 |
| 40 | 動画：スポーツ | リーグ・連盟の公式ハイライト | 国ごと | sports, football, baseball, basketball, cricket | official / video | 0件 | P2 | 放映権のため公開される国が限られることがある。公式のチャンネルだけを使い、region を付ける |
| 41 | 動画：エンタメ | 映画・ドラマの配給・制作の公式、音楽レーベルの公式、批評 | 全13言語。region を付ける | film, tv, music, anime-manga | official / media / video | 0件 | P2 | ミュージックビデオのチャンネルは件数が非常に多い。解説・批評の方がカードで読むという使い方に合う |
| 42 | 動画：旅行・地域 | 観光局・自治体の公式、旅行の記録 | 国ごと | travel, local | official / personal / video | 0件 | P3 | 公式の観光PRは宣伝寄り。個人の旅行記録と組で |
| 43 | 動画：金融 | 中央銀行・取引所の公式、相場の解説 | 国ごと | finance, investing | official / media / video | 0件 | P3 | 投資勧誘・煽りのチャンネルは除く。公式を優先 |
| 44 | 動画の形式 | ショートを除いたチャンネルのフィード | YouTube全般 | — | kind: video | 0.5.0 で対応 | P1 | `youtube.mjs` で UULF の再生リストにする。YouTube の公式の文書にはない形なので、週次の点検で取得できなくなれば止まる |
| 45 | 運用の要件 | 1日あたりの件数を記録し、件数の多いフィードを区別する | 全体 | — | 全体 | 0.5.0 で対応（perDay） | P1 | 40件/日を超えるものは coverage.mjs が一覧にし、置き換えの候補として Next review に入れる |
| 46 | 運用の要件 | 所有・編集の主体を示すメタデータ（国営・国家統制か） | 全体（特に zh-Hans の CN、ar の湾岸諸国） | — | ownership | 0.5.0 で対応 | P2 | 収載を否定するためではなく、読者に性格を示すため。検索の候補に表示する |
| 47 | 運用の要件 | 候補の項目に kind と region を必須にする | 全体 | — | — | 0.5.0 で対応（lint.mjs） | P1 | YouTube以外の動画（PeerTube、Vimeoなど）は URL から video と判定されないため、kind の明示が要る |
| 48 | 運用の要件 | 見直しの対象を「言語×分野」から広げる | 全体 | — | — | 0.5.0 で対応（coverage.mjs） | P1 | 軸：国×地域性の強い分野、下位話題、kind（記事・動画）、nature・ownership、件数。区分の比重で、どの穴から埋めるかを決める（件数の上限は無い） |
