// 読む言語と、関心のある国・地域を選ぶ画面。
// 言語と国・地域は、関心のタグと並んで「どのフィードを読むか」を決める大事な入力なので、
// リーダーのヘッダーからいつでも開けるようにし、初めてリーダーを開いたときにも出す。
// どちらも並べた順が優先順位（上ほど優先）。順位の番号を出し、ドラッグか ↑↓ で並べ替える。
// 「保存」を押すまでは設定を変えない（作業用の写しを編集する）。

import { Modal, Setting } from "obsidian";
import { sharesOf } from "./shares";
import { renderRankedList } from "./ranked-list";
import type FeedianPlugin from "../main";
import { rankedLanguages } from "../catalog/catalog";
import { LANGUAGE_LEAD } from "../catalog/priority";
import { CONTENT_LANGS } from "../catalog/vocab";
import { LANG_NAMES } from "../languages";
import {
  MAIN_REGIONS,
  REGIONS,
  guessRegions,
  regionName,
} from "../catalog/regions";

export class LocaleModal extends Modal {
  /** 読む言語（優先順） */
  private languages: string[];
  /** 言語の配分（2言語のときの1番目の割合 %） */
  private lead: number;
  /** 関心のある国・地域（優先順） */
  private regions: string[];

  constructor(
    private plugin: FeedianPlugin,
    /** 初めての案内として開いたか（文言を変える） */
    private first = false,
  ) {
    super(plugin.app);
    this.languages = [...plugin.settings.languages];
    this.lead = plugin.settings.languageLead;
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

    const rankText = {
      drag: t("rank.drag"),
      up: t("rank.up"),
      down: t("rank.down"),
      remove: t("settings.remove"),
    };

    // ---- 言語（並べた順が優先順位） ----
    el.createEl("h3", { cls: "feedian-locale-h", text: t("locale.languages") });
    el.createEl("p", { cls: "feedian-muted", text: t("locale.languagesDesc") });
    // 順位と配分から決まる割合も添えて、上に置くほど多くなることが見えるようにする
    const shares = () => sharesOf(rankedLanguages(this.languages, this.lead).map((l) => l.weight));
    const initial = shares();
    const langList = renderRankedList(el, {
      items: this.languages,
      label: (l) => LANG_NAMES[l] ?? l,
      note: (i) => `${initial[i] ?? 0}%`,
      minItems: 1,
      text: rankText,
      onChange: (next) => {
        this.languages = next;
        this.render();
      },
    });
    // 配分：上の言語にどれだけ寄せるか（2言語以上のとき）。動かす間は画面を作り直さず、割合の表示だけを書き換える
    if (this.languages.length >= 2) {
      const row = new Setting(el)
        .setClass("feedian-locale-balance")
        .setName(t("locale.balance"))
        .setDesc(t("locale.balanceDesc"));
      row.controlEl.createSpan({ cls: "feedian-balance-end", text: t("locale.balanceEven") });
      row.addSlider((sl) =>
        sl
          .setLimits(LANGUAGE_LEAD.min, LANGUAGE_LEAD.max, 1)
          .setValue(this.lead)
          .onChange((v) => {
            this.lead = v;
            const pct = shares();
            langList.querySelectorAll(".feedian-rank-note").forEach((n, k) => n.setText(`${pct[k] ?? 0}%`));
          }),
      );
      row.controlEl.createSpan({ cls: "feedian-balance-end", text: t("locale.balanceFocus") });
    }
    const unused = CONTENT_LANGS.filter((l) => !this.languages.includes(l));
    if (unused.length) {
      new Setting(el).addDropdown((d) => {
        d.addOption("", t("locale.addLanguage"));
        for (const l of unused) d.addOption(l, LANG_NAMES[l] ?? l);
        d.setValue("").onChange((v) => {
          if (!v) return;
          this.languages.push(v);
          this.render();
        });
      });
    }

    // ---- 国・地域（並べた順が優先順位） ----
    el.createEl("h3", { cls: "feedian-locale-h", text: t("locale.regions") });
    el.createEl("p", { cls: "feedian-muted", text: t("locale.regionsDesc") });
    if (!this.regions.length)
      el.createEl("p", { cls: "feedian-muted", text: t("locale.noRegions") });
    renderRankedList(el, {
      items: this.regions,
      label: (code) => regionName(code, ui),
      text: rankText,
      onChange: (next) => {
        this.regions = next;
        this.render();
      },
    });

    // 選んだ言語の主な国を、すぐ足せる候補として出す
    const hints = [
      ...new Set(this.languages.flatMap((l) => MAIN_REGIONS[l] ?? [])),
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
          await this.plugin.setLocalePrefs(this.languages, this.lead, this.regions);
          this.close();
        }),
    );
  }
}

