import { parseSites } from "./web/blocked";
import { compareCommands } from "./command-order";
import { webViewerName, webViewerOn, type OpenIn } from "./browser";
import { App, PluginSettingTab, Setting, debounce, requireApiVersion, type SettingDefinitionItem } from "obsidian";
import type FeedianPlugin from "./main";
import type { FeedianSettings } from "./types";
import { CONTENT_LANGS } from "./catalog/vocab";
import { LANG_NAMES } from "./languages";
import { addTargetOptions } from "./view/target-options";
import { aiAvailable, detectLocalServers, findClaude, findCodex, LOCAL_MIN_CHARS_PER_SEC, markLocalSlow, type LocalServer } from "./ai";
import { localTooSlow } from "./translate";
import { REGIONS, guessRegions, regionName, regionOptions } from "./catalog/regions";
import { LANGUAGE_LEAD } from "./catalog/priority";

export function defaultSettings(contentLang: string): FeedianSettings {
  return {
    folder: "Feedian",
    hideFromSearch: false,
    ignoreAdded: null,
    maxArticles: 2000,
    refreshMinutes: 60,
    minColumns: 0,
    cardStyle: "large",
    tipStyle: "opaque",
    pageThumbnails: true,
    openOriginalIn: "auto",
    externalSites: [],
    showFeedBar: true,
    sortOrder: "personal",
    mediaFilter: "all",
    readingMode: "columns",
    streamScope: "all",
    cardScope: "column",
    // 聞くのは翻訳より考えが要るので、Claude は Opus（利用者の希望）、思考量は中から
    ask: { engine: "auto", models: { claude: "opus" }, efforts: { claude: "medium", codex: "medium" } },
    columnOrder: [],
    columnNames: {},
    customColumns: [],
    starterOffered: false,
    freeColumn: false,
    subscriptions: [],
    interestTags: [],
    autoRegister: true,
    feedsPerTag: 3,
    languages: [contentLang],
    languageLead: LANGUAGE_LEAD.default,
    regions: guessRegions(),
    localeConfirmed: false,
    dismissedFeeds: [],
    catalogAutoUpdate: true,
    x: { apiKey: "", apiSecret: "", accessToken: "", accessSecret: "", refreshMinutes: 1, maxPosts: 100, monthlyLimit: 50, meId: "" },
    // 端末に Claude Code があれば、それで訳す（キーが要らないので最初から使える）
    translation: {
      provider: aiAvailable() && findClaude("") ? "claude" : "none",
      apiKey: "",
      protonKey: "",
      target: "",
      autoTitles: true,
      autoFullText: true,
      autoOriginal: true,
      claudePath: "",
      claudeModel: "haiku",
      claudeEffort: "low",
      codexPath: "",
      codexModel: "",
      gatewayUrl: "",
      gatewayKey: "",
      gatewayModel: "",
      gatewayWebSearch: false,
      localUrl: "http://localhost:11434/v1",
      localModel: "",
      localKey: "",
      localSlow: null,
      searchEngine: "auto",
    },
  };
}

/** 目立たせ方。Obsidian の抑えた配色に合わせ、アクセントの色をごく薄く使う（styles.css） */
const EMPHASIS = {
  /** 背景をいちばん目立つ色に */
  strong: "feedian-settings-strong",
  /** 背景をその次に目立つ色に */
  soft: "feedian-settings-soft",
  /** 名前の文字をアクセントの色に */
  text: "feedian-settings-text",
} as const;



interface Row {
  name: string;
  desc?: string;
  /** 行に付けるクラス（EMPHASIS） */
  cls?: string;
  build: (setting: Setting) => unknown;
}
interface Group {
  heading: string;
  /** グループに付けるクラス（EMPHASIS） */
  cls?: string;
  rows: Row[];
}

function apply(setting: Setting, row: Row): void {
  setting.setName(row.name);
  if (row.desc) setting.setDesc(row.desc);
  if (row.cls) setting.settingEl.addClass(row.cls);
  row.build(setting);
}

export class FeedianSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: FeedianPlugin,
  ) {
    super(app, plugin);
  }

  /** Obsidian 1.13.0 以降：宣言型で描画され、設定の検索の対象になる。 */
  override getSettingDefinitions(): SettingDefinitionItem[] {
    return this.groups().map((g) => ({
      type: "group" as const,
      heading: g.heading,
      cls: g.cls,
      items: g.rows.map((row) => ({ name: row.name, desc: row.desc, render: (setting: Setting) => apply(setting, row) })),
    }));
  }

  /** Obsidian 1.13.0 より前の描画。行の定義は共通。 */
  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    for (const g of this.groups()) {
      // クラスのあるグループは見出しと行を1つの枠に入れ、枠に背景を付ける
      const el = g.cls ? containerEl.createDiv({ cls: ["feedian-settings-box", g.cls] }) : containerEl;
      new Setting(el).setName(g.heading).setHeading();
      for (const row of g.rows) apply(new Setting(el), row);
    }
  }

  /** 見つかったローカルの AI のサーバー（null はまだ探していない） */
  private localServers: LocalServer[] | null = null;
  private detecting = false;

  /** ローカルの AI のサーバーを探し、見つかったら描き直す。いま入っている URL のサーバーが無く、ほかが見つかればそちらにする */
  private async detectLocal(): Promise<void> {
    if (this.detecting) return;
    this.detecting = true;
    this.redraw();
    const tr = this.plugin.settings.translation;
    try {
      this.localServers = await detectLocalServers(tr.localUrl, tr.localKey);
      const here = this.localServers.find((x) => sameServer(x.url, tr.localUrl));
      const first = this.localServers[0];
      if (!here && first) tr.localUrl = first.url;
      const models = (here ?? first)?.models ?? [];
      if (models.length && !models.includes(tr.localModel)) tr.localModel = models[0] ?? "";
      await this.plugin.saveAll();
    } finally {
      this.detecting = false;
      this.redraw();
    }
  }

  /** 行が増減したときに描き直す */
  private redraw(): void {
    if (requireApiVersion("1.13.0")) this.update();
    else this.display();
  }

  /** ローカル LLM の行：サーバー（検出）・モデル・キー */
  private localRows(): Row[] {
    const { t } = this.plugin.i18n;
    const tr = this.plugin.settings.translation;
    const save = () => void this.plugin.saveAll();
    // 遅いという判定を解く（モデルやサーバーを変えたとき、「もう一度試す」を押したとき）
    const clearSlow = () => {
      if (tr.localSlow) markLocalSlow(tr.localSlow.url, tr.localSlow.model, false);
      tr.localSlow = null;
      save();
    };
    // 開いたときに一度、自動で探す
    if (this.localServers === null && !this.detecting) void this.detectLocal();
    const servers = this.localServers ?? [];
    const here = servers.find((x) => sameServer(x.url, tr.localUrl));
    const status = this.detecting
      ? t("settings.localDetecting")
      : here
        ? t("settings.localFound", { name: here.name, count: here.models.length })
        : this.localServers !== null
          ? servers.length
            ? t("settings.localOther", { names: servers.map((x) => x.name).join(", ") })
            : t("settings.localNotFound")
          : "";
    const models = here?.models ?? [];
    return [
      {
        name: t("settings.localUrl"),
        desc: `${t("settings.localUrlDesc")}${status ? `\n${status}` : ""}`,
        build: (st) => {
          st.descEl.addClass("feedian-pre-line");
          st.addText((tx) =>
            tx
              .setPlaceholder("http://localhost:11434/v1")
              .setValue(tr.localUrl)
              .onChange((v) => ((tr.localUrl = v.trim()), clearSlow())),
          ).addButton((b) =>
            b
              .setButtonText(t("settings.localDetect"))
              .setDisabled(this.detecting)
              .onClick(() => void this.detectLocal()),
          );
          // 見つかったほかのサーバーに切り替える
          if (servers.length > 1 || (servers.length && !here))
            st.addDropdown((d) => {
              d.addOption("", t("settings.localSwitch"));
              for (const x of servers) if (!sameServer(x.url, tr.localUrl)) d.addOption(x.url, x.name);
              d.setValue("").onChange((v) => {
                if (!v) return;
                tr.localUrl = v;
                tr.localModel = servers.find((x) => x.url === v)?.models[0] ?? "";
                clearSlow();
                this.redraw();
              });
            });
        },
      },
      {
        name: t("settings.localModel"),
        desc: t("settings.localModelDesc"),
        build: (st) => {
          if (models.length)
            st.addDropdown((d) => {
              if (!models.includes(tr.localModel)) d.addOption(tr.localModel, tr.localModel || t("settings.localModelPick"));
              for (const m of models) d.addOption(m, m);
              d.setValue(tr.localModel).onChange((v) => {
                tr.localModel = v;
                clearSlow();
                this.redraw();
                void this.plugin.translatePending();
              });
            });
          else st.addText((tx) => tx.setPlaceholder("gemma3:12b").setValue(tr.localModel).onChange((v) => ((tr.localModel = v.trim()), clearSlow())));
        },
      },
      // 自動翻訳には遅すぎると判定したとき：理由と「もう一度試す」
      ...(localTooSlow(tr) && tr.localSlow
        ? [
            {
              name: t("settings.localSpeed"),
              desc: t("settings.localSlowDesc", { model: tr.localSlow.model, cps: String(tr.localSlow.charsPerSec), min: String(LOCAL_MIN_CHARS_PER_SEC) }),
              build: (st: Setting) =>
                st.addButton((b) =>
                  b.setButtonText(t("settings.localRetry")).onClick(() => {
                    clearSlow();
                    this.redraw();
                    void this.plugin.translatePending();
                  }),
                ),
            } satisfies Row,
          ]
        : []),
      {
        name: t("settings.localKey"),
        desc: t("settings.localKeyDesc"),
        build: (st) =>
          st.addText((tx) => {
            tx.inputEl.type = "password";
            tx.setValue(tr.localKey).onChange((v) => ((tr.localKey = v.trim()), save()));
          }),
      },
    ];
  }

  private groups(): Group[] {
    const { t } = this.plugin.i18n;
    const s = this.plugin.settings;
    const save = () => void this.plugin.saveAll();
    const tagsChanged = debounce(() => void this.plugin.applyLocalePrefs(), 1500, true);
    const num = (get: () => number, set: (n: number) => void, min: number) => (setting: Setting) =>
      setting.addText((tx) => {
        tx.inputEl.type = "number";
        tx.inputEl.min = String(min);
        tx.setValue(String(get())).onChange((v) => {
          const n = Number(v);
          if (!Number.isFinite(n) || n < min) return;
          set(n);
          save();
        });
      });

    const reading: Group = {
      heading: t("settings.reading"),
      rows: [
        {
          name: t("settings.folder"),
          desc: t("settings.folderDesc"),
          build: (st) =>
            st.addText((tx) =>
              tx.setValue(s.folder).onChange((v) => {
                s.folder = v.trim() || "Feedian";
                save();
                // 除外しているなら、除外するフォルダも付け替える（入力し終えてから）
                if (s.hideFromSearch) this.plugin.syncIgnoreLater();
              }),
            ),
        },
        {
          name: t("settings.hideSearch"),
          desc: t("settings.hideSearchDesc"),
          build: (st) =>
            st.addToggle((tg) =>
              tg.setValue(s.hideFromSearch).onChange((v) => {
                s.hideFromSearch = v;
                this.plugin.syncIgnore();
              }),
            ),
        },
        { name: t("settings.max"), desc: t("settings.maxDesc"), cls: EMPHASIS.text, build: num(() => s.maxArticles, (n) => (s.maxArticles = n), 50) },
        { name: t("settings.refresh"), build: num(() => s.refreshMinutes, (n) => (s.refreshMinutes = n), 5) },
        {
          name: t("settings.columns"),
          desc: t("settings.columnsDesc"),
          build: (st) =>
            st.addText((tx) => {
              tx.inputEl.type = "number";
              tx.inputEl.min = "1";
              tx.setPlaceholder(t("settings.columnsAuto"))
                .setValue(s.minColumns ? String(s.minColumns) : "")
                .onChange((v) => {
                  // 空欄なら自動
                  const n = Math.floor(Number(v));
                  s.minColumns = n >= 1 ? n : 0;
                  save();
                  this.plugin.rerender();
                });
            }),
        },
      ],
    };

    reading.rows.push({
      name: t("settings.cardStyle"),
      desc: t("settings.cardStyleDesc"),
      build: (st) =>
        st.addDropdown((d) =>
          d
            .addOption("large", t("settings.cardLarge"))
            .addOption("compact", t("settings.cardCompact"))
            .setValue(s.cardStyle)
            .onChange((v) => {
              s.cardStyle = v === "compact" ? "compact" : "large";
              save();
              this.plugin.rerender();
            }),
        ),
    });

    reading.rows.push({
      name: t("settings.tipStyle"),
      desc: t("settings.tipStyleDesc"),
      build: (st) =>
        st.addDropdown((d) =>
          d
            .addOption("opaque", t("settings.tipOpaque"))
            .addOption("translucent", t("settings.tipTranslucent"))
            .setValue(s.tipStyle)
            .onChange((v) => {
              // 吹き出しは出すたびに作るので、描き直さなくても次から変わる
              s.tipStyle = v === "translucent" ? "translucent" : "opaque";
              save();
            }),
        ),
    });

    reading.rows.push({
      name: t("settings.openOriginal"),
      desc:
        t("settings.openOriginalDesc", { plugin: webViewerName(this.app) }) +
        (s.openOriginalIn === "internal" && !webViewerOn(this.app) ? " " + t("notice.viewerOff", { plugin: webViewerName(this.app) }) : ""),
      build: (st) =>
        st.addDropdown((d) =>
          d
            .addOption("auto", t("settings.openAuto"))
            .addOption("internal", t("settings.openInternal"))
            .addOption("external", t("settings.openExternal"))
            .setValue(s.openOriginalIn)
            .onChange((v) => {
              s.openOriginalIn = v as OpenIn;
              save();
              this.redraw();
            }),
        ),
    });

    reading.rows.push({
      name: t("settings.externalSites"),
      desc: t("settings.externalSitesDesc", { plugin: webViewerName(this.app) }),
      build: (st) =>
        st.addTextArea((ta) => {
          ta.inputEl.rows = 3;
          ta.setPlaceholder("example.org")
            .setValue(s.externalSites.join("\n"))
            .onChange((v) => {
              s.externalSites = parseSites(v);
              save();
            });
        }),
    });

    reading.rows.push({
      name: t("settings.pageThumbnails"),
      desc: t("settings.pageThumbnailsDesc"),
      build: (st) =>
        st.addToggle((tg) =>
          tg.setValue(s.pageThumbnails).onChange((v) => {
            s.pageThumbnails = v;
            save();
            if (v) void this.plugin.fillThumbnails();
          }),
        ),
    });

    reading.rows.push({
      name: t("settings.feedBar"),
      desc: t("settings.feedBarDesc"),
      build: (st) =>
        st.addToggle((tg) =>
          tg.setValue(s.showFeedBar).onChange((v) => {
            s.showFeedBar = v;
            save();
            this.plugin.rerender();
          }),
        ),
    });

    reading.rows.push({
      name: t("settings.sortOrder"),
      desc: t("settings.sortOrderDesc"),
      build: (st) =>
        st.addDropdown((d) =>
          d
            .addOption("personal", t("settings.sortPersonal"))
            .addOption("time", t("settings.sortTime"))
            .setValue(s.sortOrder)
            .onChange((v) => void this.plugin.setSortOrder(v === "time" ? "time" : "personal")),
        ),
    });

    const catalogRows: Row[] = [
      {
        name: t("settings.autoRegister"),
        desc: t("settings.autoRegisterDesc"),
        build: (st) => st.addToggle((tg) => tg.setValue(s.autoRegister).onChange((v) => ((s.autoRegister = v), save()))),
      },
      {
        name: t("settings.perTag"),
        desc: t("settings.perTagDesc"),
        build: (st) => st.addSlider((sl) => sl.setLimits(1, 10, 1).setValue(s.feedsPerTag).onChange((v) => ((s.feedsPerTag = v), save()))),
      },
      {
        name: t("locale.title"),
        desc: t("locale.intro"),
        build: (st) => st.addButton((b) => b.setButtonText(t("cmd.locale")).setCta().onClick(() => this.plugin.openLocale())),
      },
      { name: t("settings.languages"), desc: t("settings.languagesDesc"), build: () => undefined },
      ...s.languages.map(
        (lang, i): Row => ({
          name: `${i + 1}. ${LANG_NAMES[lang] ?? lang}`,
          build: (st) =>
            rankButtons(
              st.addDropdown((d) => {
                for (const l of CONTENT_LANGS) if (l === lang || !s.languages.includes(l)) d.addOption(l, LANG_NAMES[l] ?? l);
                d.setValue(lang).onChange((v) => {
                  s.languages[i] = v;
                  save();
                  tagsChanged();
                  this.redraw();
                });
              }),
              t,
              s.languages,
              i,
              1,
              () => (save(), tagsChanged(), this.redraw()),
            ),
        }),
      ),
      // 配分：上の言語にどれだけ寄せるか（2言語以上のとき）
      ...(s.languages.length >= 2
        ? [
            {
              name: t("locale.balance"),
              desc: t("locale.balanceDesc"),
              build: (st: Setting) =>
                st.addSlider((sl) =>
                  sl
                    .setLimits(LANGUAGE_LEAD.min, LANGUAGE_LEAD.max, 1)
                    .setValue(s.languageLead)
                    .onChange((v) => ((s.languageLead = v), save(), tagsChanged())),
                ),
            } satisfies Row,
          ]
        : []),
      {
        name: "",
        build: (st) =>
          st
            .addButton((b) =>
              b.setButtonText(t("settings.addLanguage")).onClick(() => {
                const unused = CONTENT_LANGS.find((l) => !s.languages.includes(l));
                if (!unused) return;
                s.languages.push(unused);
                save();
                tagsChanged();
                this.redraw();
              }),
            )
            .addButton((b) => b.setButtonText(t("settings.showSuggestions")).onClick(() => this.plugin.openSuggestions())),
      },
      { name: t("settings.regions"), desc: t("settings.regionsDesc"), build: () => undefined },
      ...s.regions.map(
        (code, i): Row => ({
          name: `${i + 1}. ${regionName(code, this.plugin.i18n.lang)}`,
          build: (st) =>
            rankButtons(
              st.addDropdown((d) => {
                for (const r of regionOptions(this.plugin.i18n.lang)) if (r.code === code || !s.regions.includes(r.code)) d.addOption(r.code, r.name);
                d.setValue(code).onChange((v) => {
                  s.regions[i] = v;
                  save();
                  tagsChanged();
                  this.redraw();
                });
              }),
              t,
              s.regions,
              i,
              0,
              () => (save(), tagsChanged(), this.redraw()),
            ),
        }),
      ),
      {
        name: s.regions.length ? "" : t("settings.regionsNone"),
        build: (st) =>
          st.addButton((b) =>
            b.setButtonText(t("settings.addRegion")).onClick(() => {
              const next = guessRegions().find((r) => !s.regions.includes(r)) ?? REGIONS.find((r) => !s.regions.includes(r));
              if (!next) return;
              s.regions.push(next);
              save();
              tagsChanged();
              this.redraw();
            }),
          ),
      },
      {
        name: t("settings.catalogUpdate"),
        desc: t("settings.catalogUpdateDesc"),
        build: (st) => st.addToggle((tg) => tg.setValue(s.catalogAutoUpdate).onChange((v) => ((s.catalogAutoUpdate = v), save()))),
      },
    ];

    // 翻訳か、ウェブで探すのに使う AI の設定だけを出す
    const uses = (e: "claude" | "codex" | "gateway") => s.translation.provider === e || s.translation.searchEngine === e;
    const translation: Group = {
      heading: t("settings.translation"),
      rows: [
        {
          name: t("settings.provider"),
          desc: t("settings.providerDesc"),
          cls: EMPHASIS.soft,
          build: (st) =>
            st.addDropdown((d) =>
              d
                .addOption("none", t("settings.providerNone"))
                .addOption("deepl", "DeepL")
                .addOption("google", "Google Cloud Translation")
                .addOption("proton", "Proton Translate")
                .then((dd) => {
                  if (aiAvailable()) dd.addOption("claude", t("settings.providerClaude")).addOption("codex", t("settings.providerCodex"));
                  dd.addOption("gateway", t("settings.providerGateway"));
                  dd.addOption("local", t("settings.providerLocal"));
                })
                .setValue(s.translation.provider)
                .onChange((v) => {
                  s.translation.provider = v as FeedianSettings["translation"]["provider"];
                  this.plugin.resetTranslateHealth();
                  save();
                  this.redraw();
                  // ローカル LLM を選んだら、動いているサーバーとモデルを探す
                  if (v === "local" && this.localServers === null) void this.detectLocal().then(() => this.plugin.translatePending());
                  else void this.plugin.translatePending();
                }),
            ),
        },
        ...(s.translation.provider === "deepl" || s.translation.provider === "google"
          ? [
              {
                name: t("settings.apiKey"),
                build: (st: Setting) =>
                  st.addText((tx) => {
                    tx.inputEl.type = "password";
                    tx.setValue(s.translation.apiKey).onChange((v) => ((s.translation.apiKey = v.trim()), this.plugin.resetTranslateHealth(), save()));
                  }),
              },
            ]
          : []),
        ...(s.translation.provider === "proton"
          ? [
              {
                name: t("settings.apiKey"),
                desc: t("settings.protonKeyDesc"),
                build: (st: Setting) =>
                  st.addText((tx) => {
                    tx.inputEl.type = "password";
                    tx.setValue(s.translation.protonKey).onChange((v) => ((s.translation.protonKey = v.trim()), this.plugin.resetTranslateHealth(), save()));
                  }),
              },
            ]
          : []),
        {
          name: t("settings.searchEngine"),
          desc: t("settings.searchEngineDesc"),
          build: (st: Setting) =>
            st.addDropdown((d) =>
              d
                .addOption("auto", t("settings.engineAuto"))
                .then((dd) => {
                  if (aiAvailable()) dd.addOption("claude", "Claude Code").addOption("codex", "Codex");
                  dd.addOption("gateway", t("settings.providerGateway"));
                })
                .setValue(s.translation.searchEngine)
                .onChange((v) => {
                  s.translation.searchEngine = v as FeedianSettings["translation"]["searchEngine"];
                  save();
                  this.redraw();
                }),
            ),
        },
        ...(uses("codex")
          ? [
              {
                name: t("settings.codexPath"),
                desc: ((p) => (p ? t("settings.codexFound", { path: p }) : t("settings.codexMissing")))(findCodex(s.translation.codexPath)),
                build: (st: Setting) =>
                  st.addText((tx) =>
                    tx
                      .setPlaceholder(t("settings.claudePathAuto"))
                      .setValue(s.translation.codexPath)
                      .onChange((v) => ((s.translation.codexPath = v.trim()), save())),
                  ),
              },
              {
                name: t("settings.codexModel"),
                desc: t("settings.codexModelDesc"),
                build: (st: Setting) =>
                  st.addText((tx) => tx.setPlaceholder(t("settings.claudeModelDefault")).setValue(s.translation.codexModel).onChange((v) => ((s.translation.codexModel = v.trim()), save()))),
              },
            ]
          : []),
        ...(s.translation.provider === "local" ? this.localRows() : []),
        ...(uses("gateway")
          ? [
              {
                name: t("settings.gatewayUrl"),
                desc: t("settings.gatewayUrlDesc"),
                build: (st: Setting) =>
                  st.addText((tx) => tx.setPlaceholder("https://openrouter.ai/api/v1").setValue(s.translation.gatewayUrl).onChange((v) => ((s.translation.gatewayUrl = v.trim()), save()))),
              },
              {
                name: t("settings.gatewayKey"),
                desc: t("settings.gatewayKeyDesc"),
                build: (st: Setting) =>
                  st.addText((tx) => {
                    tx.inputEl.type = "password";
                    tx.setValue(s.translation.gatewayKey).onChange((v) => ((s.translation.gatewayKey = v.trim()), save()));
                  }),
              },
              {
                name: t("settings.gatewayModel"),
                desc: t("settings.gatewayModelDesc"),
                build: (st: Setting) =>
                  st.addText((tx) => tx.setValue(s.translation.gatewayModel).onChange((v) => ((s.translation.gatewayModel = v.trim()), save()))),
              },
              {
                name: t("settings.gatewaySearch"),
                desc: t("settings.gatewaySearchDesc"),
                build: (st: Setting) =>
                  st.addToggle((tg) => tg.setValue(s.translation.gatewayWebSearch).onChange((v) => ((s.translation.gatewayWebSearch = v), save()))),
              },
            ]
          : []),
        ...(uses("claude")
          ? [
              {
                name: t("settings.claudePath"),
                desc: ((p) => (p ? t("settings.claudeFound", { path: p }) : t("settings.claudeMissing")))(findClaude(s.translation.claudePath)),
                build: (st: Setting) =>
                  st.addText((tx) =>
                    tx
                      .setPlaceholder(t("settings.claudePathAuto"))
                      .setValue(s.translation.claudePath)
                      .onChange((v) => ((s.translation.claudePath = v.trim()), save())),
                  ),
              },
              {
                name: t("settings.claudeModel"),
                desc: t("settings.claudeModelDesc"),
                build: (st: Setting) =>
                  st.addDropdown((d) =>
                    d
                      .addOption("haiku", "Haiku")
                      .addOption("sonnet", "Sonnet")
                      .addOption("opus", "Opus")
                      .addOption("", t("settings.claudeModelDefault"))
                      .setValue(s.translation.claudeModel)
                      .onChange((v) => ((s.translation.claudeModel = v), save())),
                  ),
              },
              {
                name: t("settings.claudeEffort"),
                desc: t("settings.claudeEffortDesc"),
                build: (st: Setting) =>
                  st.addDropdown((d) =>
                    d
                      .addOption("low", t("settings.effortLow"))
                      .addOption("medium", t("settings.effortMedium"))
                      .addOption("high", t("settings.effortHigh"))
                      .addOption("xhigh", t("settings.effortXhigh"))
                      .addOption("max", t("settings.effortMax"))
                      .setValue(s.translation.claudeEffort)
                      .onChange((v) => ((s.translation.claudeEffort = v as FeedianSettings["translation"]["claudeEffort"]), save())),
                  ),
              },
            ]
          : []),
        {
          name: t("settings.target"),
          desc: t("settings.targetDesc"),
          build: (st) =>
            st.addDropdown((d) => {
              d.addOption("", t("settings.targetAuto", { lang: LANG_NAMES[this.plugin.uiTarget()] ?? this.plugin.uiTarget() }));
              addTargetOptions(d.selectEl, this.plugin);
              d.setValue(s.translation.target).onChange((v) => {
                s.translation.target = v;
                save();
                void this.plugin.translatePending();
              });
            }),
        },
        {
          name: t("settings.autoTitles"),
          desc: t("settings.autoTitlesDesc"),
          build: (st) =>
            st.addToggle((tg) =>
              tg.setValue(s.translation.autoTitles).onChange((v) => {
                s.translation.autoTitles = v;
                save();
                void this.plugin.translatePending();
              }),
            ),
        },
        {
          name: t("settings.autoFullText"),
          desc: t("settings.autoFullTextDesc"),
          build: (st) => st.addToggle((tg) => tg.setValue(s.translation.autoFullText).onChange((v) => ((s.translation.autoFullText = v), save()))),
        },
        {
          name: t("settings.autoOriginal"),
          desc: t("settings.autoOriginalDesc", { plugin: webViewerName(this.app) }),
          build: (st) => st.addToggle((tg) => tg.setValue(s.translation.autoOriginal).onChange((v) => ((s.translation.autoOriginal = v), save()))),
        },
      ],
    };

    // 購読のエクスポートとインポート：購読中のフィードの一覧とは別のグループにする
    const io: Row = {
      name: "JSON · CSV · OPML",
      desc: t("io.desc"),
      build: (st: Setting) =>
        st
          .addButton((b) => b.setButtonText(t("io.exportJson")).onClick(() => void this.plugin.exportSubscriptions("json")))
          .addButton((b) => b.setButtonText(t("io.exportCsv")).onClick(() => void this.plugin.exportSubscriptions("csv")))
          .addButton((b) => b.setButtonText(t("io.exportOpml")).onClick(() => void this.plugin.exportSubscriptions("opml")))
          .addButton((b) => b.setButtonText(t("io.import")).onClick(() => this.plugin.pickImportFile()))
          .then((st) => {
            // 説明・ボタン・注意書きを縦に並べる（ボタンが4つあり、横に並べると説明が細く縦に伸びる）
            st.settingEl.addClass("feedian-io-setting");
            st.settingEl.createDiv({ cls: "setting-item-description feedian-io-note", text: t("io.note") });
          }),
    };
    const ioGroup: Group = { heading: t("io.name"), cls: EMPHASIS.strong, rows: [io] };
    const subs: Group = {
      heading: t("settings.subscriptions"),
      cls: EMPHASIS.strong,
      rows: [...s.subscriptions]
        .sort((a, b) => this.plugin.feedName(a).localeCompare(this.plugin.feedName(b)))
        .map((sub) => ({
          name: this.plugin.feedName(sub),
          // 名前を変えたフィードは、もとの題も出す
          desc: `${sub.name?.trim() && sub.title ? sub.title + " · " : ""}${sub.watch ? t(sub.watch === "sitemap" ? "settings.watchSitemap" : sub.watch === "page" ? "settings.watchPage" : "settings.watchNews") + " · " : ""}${sub.lang ? sub.lang.toUpperCase() + " · " : ""}${sub.watch && sub.siteUrl ? sub.siteUrl : sub.url}${sub.lastError ? " — " + sub.lastError : ""}`,
          build: (st: Setting) =>
            st
              .addExtraButton((b) =>
                b
                  .setIcon("pencil")
                  .setTooltip(t("rename.feedTitle"))
                  .onClick(() => this.plugin.promptRenameFeed(sub.id, () => this.redraw())),
              )
              .addExtraButton((b) =>
                b
                  .setIcon("trash")
                  .setTooltip(t("settings.unsubscribe"))
                  .onClick(async () => {
                    await this.plugin.unsubscribe(sub.id);
                    this.redraw();
                  }),
              ),
        })),
    };

    // X：利用者自身の API の鍵で、ホームのタイムライン・リスト・アカウントを購読する
    const xs = s.x;
    const secret = (name: string, get: () => string, set: (v: string) => void) => ({
      name,
      build: (st: Setting) =>
        st.addText((tx) => {
          tx.inputEl.type = "password";
          tx.inputEl.autocomplete = "off";
          tx.setValue(get()).onChange((v) => {
            set(v.trim());
            // 鍵を替えたら、自分のアカウントの id を調べ直す
            xs.meId = "";
            this.plugin.forgetXRefusals();
            save();
          });
        }),
    });
    const x: Group = {
      heading: t("settings.x"),
      cls: EMPHASIS.soft,
      rows: [
        { name: t("settings.xKeys"), desc: t("settings.xKeysDesc"), build: () => undefined },
        secret(t("settings.xApiKey"), () => xs.apiKey, (v) => (xs.apiKey = v)),
        secret(t("settings.xApiSecret"), () => xs.apiSecret, (v) => (xs.apiSecret = v)),
        secret(t("settings.xAccessToken"), () => xs.accessToken, (v) => (xs.accessToken = v)),
        secret(t("settings.xAccessSecret"), () => xs.accessSecret, (v) => (xs.accessSecret = v)),
        {
          name: t("settings.xLimit"),
          desc: t("settings.xLimitDesc", { usd: this.plugin.xSpent().toFixed(2) }),
          build: (st: Setting) =>
            // 行の定義は使い回されるので、今月の額は描くたびに書き直す
            st.setDesc(t("settings.xLimitDesc", { usd: this.plugin.xSpent().toFixed(2) })).addText((tx) => {
              tx.inputEl.type = "number";
              tx.inputEl.min = "0";
              tx.setValue(String(xs.monthlyLimit)).onChange((v) => {
                // 書き直すために空にしただけのときは、上限なし（0）にしない
                const n = Number(v);
                if (!v.trim() || !Number.isFinite(n) || n < 0) return;
                xs.monthlyLimit = n;
                save();
              });
            }),
        },
        { name: t("settings.xRefresh"), desc: t("settings.xRefreshDesc"), build: num(() => xs.refreshMinutes, (n) => (xs.refreshMinutes = n), 1) },
        { name: t("settings.xMax"), desc: t("settings.xMaxDesc"), build: num(() => xs.maxPosts, (n) => (xs.maxPosts = Math.min(800, n)), 5) },
        {
          name: t("settings.xHome"),
          desc: t("settings.xHomeDesc"),
          build: (st: Setting) =>
            st.addButton((b) =>
              b.setButtonText(t("settings.xHomeButton")).onClick(async () => {
                b.setDisabled(true);
                await this.plugin.addX({ kind: "home" }, "");
                b.setDisabled(false);
                this.redraw();
              }),
            ),
        },
      ],
    };

    // すべての操作はコマンド。ホットキーは Obsidian の「ホットキー」で割り当てる
    const commands: Group = {
      heading: t("settings.commands"),
      cls: EMPHASIS.soft,
      rows: [
        {
          name: t("settings.commandsButton"),
          desc: t("settings.commandsDesc"),
          build: (st) => st.addButton((b) => b.setButtonText(t("settings.commandsButton")).setCta().onClick(() => this.plugin.openHotkeys())),
        },
        // コマンドごとの行：いまのホットキーと、そのコマンドに絞ってホットキーを開くボタン。重要な順に並べる
        ...this.plugin
          .commandList()
          .sort(compareCommands)
          .map((c) => ({
            name: c.name,
            desc: c.hotkey || t("settings.hotkeyNone"),
            // ホットキーはホットキーの画面で変わるので、描くたびに読み直す
            build: (st: Setting) =>
              st.setDesc(this.plugin.hotkeyOf(c.id) || t("settings.hotkeyNone")).addExtraButton((b) =>
                b
                  .setIcon("keyboard")
                  .setTooltip(t("settings.commandsButton"))
                  .onClick(() => this.plugin.openHotkeys(c.name)),
              ),
          })),
      ],
    };

    // 記事について AI に聞く（/ キー）。ポップアップの欄で選んだものと同じ値
    const askEngine = this.plugin.askEngine();
    const askRows: Row[] = [
      {
        name: t("ask.engine"),
        desc: askEngine ? t("ask.engineDesc") : `${t("ask.engineDesc")} ${t("ask.noEngine")}`,
        build: (st: Setting) =>
          st.addDropdown((d) =>
            d
              .addOption("auto", t("settings.engineAuto"))
              .then((dd) => {
                if (aiAvailable()) dd.addOption("claude", "Claude Code").addOption("codex", "Codex");
                dd.addOption("gateway", t("settings.providerGateway")).addOption("local", t("ask.local"));
              })
              .setValue(s.ask.engine)
              .onChange((v) => {
                s.ask.engine = v as FeedianSettings["ask"]["engine"];
                save();
                this.redraw();
              }),
          ),
      },
    ];
    if (askEngine) {
      const engineName = this.plugin.askEngineName(askEngine);
      askRows.push({
        name: `${t("ask.model")} (${engineName})`,
        desc: t("ask.modelDesc"),
        build: (st: Setting) =>
          askEngine === "claude"
            ? st.addDropdown((d) =>
                d
                  .addOption("haiku", "Haiku")
                  .addOption("sonnet", "Sonnet")
                  .addOption("opus", "Opus")
                  .addOption("", t("settings.claudeModelDefault"))
                  .setValue(s.ask.models.claude ?? "")
                  .onChange((v) => ((s.ask.models.claude = v), save())),
              )
            : st.addText((tx) =>
                tx
                  .setPlaceholder(this.plugin.askModel(askEngine) || t("ask.modelDefault"))
                  .setValue(s.ask.models[askEngine] ?? "")
                  .onChange((v) => ((s.ask.models[askEngine] = v.trim()), save())),
              ),
      });
      if (askEngine !== "local") {
        const levels = askEngine === "claude" ? ["low", "medium", "high", "xhigh", "max"] : askEngine === "codex" ? ["low", "medium", "high", "xhigh"] : ["", "low", "medium", "high"];
        const label: Record<string, string> = { "": t("ask.effortDefault"), low: t("settings.effortLow"), medium: t("settings.effortMedium"), high: t("settings.effortHigh"), xhigh: t("settings.effortXhigh"), max: t("settings.effortMax") };
        askRows.push({
          name: `${t("ask.effort")} (${engineName})`,
          desc: t("ask.effortDesc"),
          build: (st: Setting) =>
            st.addDropdown((d) => {
              for (const v of levels) d.addOption(v, label[v]!);
              const cur = s.ask.efforts[askEngine] ?? "";
              d.setValue(levels.includes(cur) ? cur : levels[0]!).onChange((v) => ((s.ask.efforts[askEngine] = v), save()));
            }),
        });
      }
    }
    const ask: Group = { heading: t("ask.title"), rows: askRows };
    return [reading, commands, { heading: t("settings.catalog"), rows: catalogRows }, translation, ask, x, ioGroup, subs];
  }
}

/** 国・地域の選択肢（表示の言語での名前の順） */
/** 優先順の一覧（言語、国・地域）の行に、↑・↓・削除のボタンを付ける。並べた順が優先順位 */
function rankButtons(st: Setting, t: FeedianPlugin["i18n"]["t"], list: string[], i: number, minItems: number, changed: () => void): Setting {
  const move = (to: number) => {
    const [x] = list.splice(i, 1);
    list.splice(to, 0, x as string);
    changed();
  };
  return st
    .addExtraButton((b) => b.setIcon("arrow-up").setTooltip(t("rank.up")).setDisabled(i === 0).onClick(() => move(i - 1)))
    .addExtraButton((b) => b.setIcon("arrow-down").setTooltip(t("rank.down")).setDisabled(i === list.length - 1).onClick(() => move(i + 1)))
    .addExtraButton((b) =>
      b
        .setIcon("trash")
        .setTooltip(t("settings.remove"))
        .setDisabled(list.length <= minItems)
        .onClick(() => {
          list.splice(i, 1);
          changed();
        }),
    );
}

/** 同じサーバーのアドレスか（末尾の / と localhost・127.0.0.1 の違いは無視する） */
function sameServer(a: string, b: string): boolean {
  const norm = (u: string) => u.trim().replace(/\/+$/, "").replace("//127.0.0.1", "//localhost").toLowerCase();
  return norm(a) === norm(b);
}
