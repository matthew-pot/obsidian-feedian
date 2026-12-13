// 読む言語と、関心のある国・地域を選ぶ画面。
// 言語と国・地域は、関心のタグと並んで「どのフィードを読むか」を決める大事な入力なので、
// リーダーのヘッダーからいつでも開けるようにし、初めてリーダーを開いたときにも出す。
// 「保存」を押すまでは設定を変えない（作業用の写しを編集する）。

import { Modal, Setting, setIcon } from "obsidian";
import { sharesOf } from "./shares";
import type FeedianPlugin from "../main";
import type { LanguageWeight } from "../catalog/catalog";
import { CONTENT_LANGS } from "../catalog/vocab";
import { LANG_NAMES } from "../settings";
import {
  MAIN_REGIONS,
  REGIONS,
  guessRegions,
  regionName,
} from "../catalog/regions";

export class LocaleModal extends Modal {
  private languages: LanguageWeight[];
  private regions: string[];

  constructor(
    private plugin: FeedianPlugin,
    /** 初めての案内として開いたか（文言を変える） */
    private first = false,
  ) {
    super(plugin.app);
    this.languages = plugin.settings.languages.map((l) => ({ ...l }));
    this.regions = [...plugin.settings.regions];
    // 初めてのときは、端末から推定した国を最初から入れておく（外せる）
    if (first && !this.regions.length) this.regions = guessRegions();
  }

  onOpen(): void {
    this.modalEl.addClass("feedian-locale-modal");
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    const { t } = this.plugin.i18n;
    const ui = this.plugin.i18n.lang;
    const el = this.contentEl;
    el.empty();
    this.setTitle(t("locale.title"));
    el.createEl("p", {
      cls: "feedian-muted",
      text: this.first ? t("locale.introFirst") : t("locale.intro"),
    });

    // ---- 言語 ----
    el.createEl("h3", { cls: "feedian-locale-h", text: t("locale.languages") });
    el.createEl("p", { cls: "feedian-muted", text: t("locale.languagesDesc") });
    // 割合の表示は、スライダーを動かすたびにその場で書き換える（画面を作り直すとドラッグが途切れる）
    const shareEls: HTMLElement[] = [];
    const updateShares = () => {
      const pct = sharesOf(this.languages.map((l) => l.weight));
      pct.forEach((n, k) => shareEls[k]?.setText(`${n}%`));
    };
    for (const [i, lw] of this.languages.entries()) {
      const row = new Setting(el)
        .setClass("feedian-locale-lang")
        .addDropdown((d) => {
          for (const l of CONTENT_LANGS)
            if (l === lw.lang || !this.languages.some((x) => x.lang === l))
              d.addOption(l, LANG_NAMES[l] ?? l);
          d.setValue(lw.lang).onChange((v) => {
            lw.lang = v;
            this.render();
          });
        })
        .addSlider((sl) =>
          sl
            .setLimits(5, 100, 5)
            .setValue(lw.weight)
            .onChange((v) => {
              lw.weight = v;
              updateShares();
            }),
        );
      // スライダーの値そのものではなく、全体に占める割合を出す（重み 100 と 50 なら 67% と 33%）
      shareEls.push(row.controlEl.createSpan({ cls: "feedian-locale-share" }));
      row.addExtraButton((b) =>
        b
          .setIcon("x")
          .setTooltip(t("settings.remove"))
          .setDisabled(this.languages.length <= 1)
          .onClick(() => {
            this.languages.splice(i, 1);
            this.render();
          }),
      );
    }
    updateShares();
    const unused = CONTENT_LANGS.filter(
      (l) => !this.languages.some((x) => x.lang === l),
    );
    if (unused.length) {
      new Setting(el).addDropdown((d) => {
        d.addOption("", t("locale.addLanguage"));
        for (const l of unused) d.addOption(l, LANG_NAMES[l] ?? l);
        d.setValue("").onChange((v) => {
          if (!v) return;
          this.languages.push({ lang: v, weight: 50 });
          this.render();
        });
      });
    }

    // ---- 国・地域 ----
    el.createEl("h3", { cls: "feedian-locale-h", text: t("locale.regions") });
    el.createEl("p", { cls: "feedian-muted", text: t("locale.regionsDesc") });
    const chips = el.createDiv("feedian-chips");
    if (!this.regions.length)
      chips.createSpan({ cls: "feedian-muted", text: t("locale.noRegions") });
    for (const code of this.regions) {
      const chip = chips.createSpan({ cls: "feedian-chip is-on" });
      chip.createSpan({ text: regionName(code, ui) });
      const x = chip.createEl("button", {
        cls: "clickable-icon",
        attr: { "aria-label": t("settings.remove") },
      });
      setIcon(x, "x");
      x.onclick = () => {
        this.regions = this.regions.filter((r) => r !== code);
        this.render();
      };
    }

    // 選んだ言語の主な国を、すぐ足せる候補として出す
    const hints = [
      ...new Set(this.languages.flatMap((l) => MAIN_REGIONS[l.lang] ?? [])),
    ].filter((r) => !this.regions.includes(r));
    if (hints.length) {
      const row = el.createDiv("feedian-chips feedian-chips-hint");
      row.createSpan({ cls: "feedian-muted", text: t("locale.quickAdd") });
      for (const code of hints) {
        const chip = row.createEl("button", {
          cls: "feedian-chip",
          text: `+ ${regionName(code, ui)}`,
        });
        chip.onclick = () => {
          this.regions.push(code);
          this.render();
        };
      }
    }
    new Setting(el).addDropdown((d) => {
      d.addOption("", t("locale.addRegion"));
      const options = REGIONS.filter((r) => !this.regions.includes(r))
        .map((code) => ({ code, name: regionName(code, ui) }))
        .sort((a, b) => a.name.localeCompare(b.name, ui));
      for (const o of options) d.addOption(o.code, o.name);
      d.setValue("").onChange((v) => {
        if (!v) return;
        this.regions.push(v);
        this.render();
      });
    });

    // ---- 保存 ----
    const foot = new Setting(el);
    foot.addButton((b) =>
      b.setButtonText(t("locale.cancel")).onClick(() => this.close()),
    );
    foot.addButton((b) =>
      b
        .setButtonText(t("locale.save"))
        .setCta()
        .onClick(async () => {
          await this.plugin.setLocalePrefs(this.languages, this.regions);
          this.close();
        }),
    );
  }
}

