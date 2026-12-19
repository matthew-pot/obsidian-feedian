import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { suggestFeeds } from "../src/catalog/catalog";
import { newsLanguage, newsMarket } from "../src/feeds/news";
import { CONTENT_LANGS } from "../src/catalog/vocab";
import { extraName } from "../src/language-names";
import { detectLanguage } from "../src/langdetect";
import { LANG_NAMES, TARGET_LANGS, normalizeLang, pickLang, sameLanguage, sameTarget, supportsTarget, targetChoices, targetForUi, targetLabel } from "../src/languages";
import { regionOptions } from "../src/catalog/regions";
import { sortName } from "../src/sort-name";
import { autoTranslationReady, swissSpelling } from "../src/translate";

describe("Malay", () => {
  it("trusts a Malay feed when its text looks Indonesian", () => {
    expect(pickLang(detectLanguage("Kerajaan akan mengumumkan bantuan baharu untuk rakyat yang terjejas dan bantuan itu akan diberikan pada bulan ini."), "ms")).toBe("ms");
  });
  it("has feeds to suggest", () => {
    const real = JSON.parse(readFileSync("catalog/feeds.json", "utf8"));
    const top = suggestFeeds(real as never, ["Sukan", "Berita"], { languages: ["ms"], limit: 5, regions: ["MY"] });
    expect(top.length).toBeGreaterThan(0);
    for (const s of top) expect(s.feed.lang).toBe("ms");
  });
  it("searches news in Malay, not Indonesian", () => {
    expect(newsLanguage("banjir yang melanda dan bantuan untuk mangsa", "id", ["ms"], "en")).toBe("ms");
    expect(newsMarket("ms", ["MY"])).toBe("en-MY");
  });
});

describe("languages to translate into", () => {
  it("covers every catalog language, with no duplicates", () => {
    expect(new Set(TARGET_LANGS).size).toBe(TARGET_LANGS.length);
    for (const l of CONTENT_LANGS) {
      expect(LANG_NAMES[l]).toBeTruthy();
      expect(TARGET_LANGS.some((x) => sameLanguage(x, l))).toBe(true);
    }
  });
  it("names each language in the UI language and in its own", () => {
    expect(targetLabel("uk", "ja")).toBe("ウクライナ語 · Українська");
    expect(targetLabel("ja", "ja")).toBe("日本語");
    expect(targetLabel("en-GB", "en")).toBe("English (GB)");
    expect(targetLabel("es-419", "ja")).toBe("スペイン語 (ラテンアメリカ) · Español (Latinoamérica)");
  });
  it("has names that Obsidian's own data lacks", () => {
    for (const ui of CONTENT_LANGS.slice(0, 13)) expect(extraName("kmb", ui)).toBeTruthy();
    expect(extraName("uk", "en")).toBeUndefined();
    expect(targetLabel("pa-Arab", "id")).toBe("Punjabi (Arab) · پنجابی");
  });
  it("gives every option a different label", () => {
    for (const ui of ["en", "ja", "de", "ar", "id"]) expect(new Set(TARGET_LANGS.map((l) => targetLabel(l, ui))).size).toBe(TARGET_LANGS.length);
  });
  it("puts the languages you read first and sets aside what the service can't do", () => {
    const ai = targetChoices("claude", ["ja", "es"], "ja");
    expect(ai.ready.slice(0, 3)).toEqual(["ja", "es-419", "es-ES"]);
    expect(ai.unsupported).toEqual([]);
    expect(ai.ready.length).toBe(TARGET_LANGS.length);
    const deepl = targetChoices("deepl", ["ja"], "ja");
    expect(deepl.unsupported).toContain("km");
    expect(deepl.ready.length + deepl.unsupported.length).toBe(TARGET_LANGS.length);
    expect(supportsTarget("google", "km")).toBe(true);
    expect(supportsTarget("google", "en-GB")).toBe(false);
  });
  it("sorts Japanese names by reading, with kanji among the kana", () => {
    const list = targetChoices("claude", [], "ja").ready;
    const between = (before: string, lang: string, after: string) => {
      expect(list.indexOf(before)).toBeLessThan(list.indexOf(lang));
      expect(list.indexOf(lang)).toBeLessThan(list.indexOf(after));
    };
    between("ur", "en", "ee"); // ウルドゥー・英語・エウェ
    between("ca", "ko", "lg"); // カタロニア・韓国・ガンダ
    between("lg", "yue", "kn"); // ガンダ・広東・カンナダ
    between("cs", "ckb", "zh-Hans"); // チェコ・中央クルド・中国
    between("zh-Hant", "ts", "tn"); // 中国・ツォンガ・ツワナ
    between("pcm", "st", "ja"); // ナイジェリア・南部ソト・日本
    // 読みの無い漢字の名前が増えたら気づけるように
    for (const l of list) expect(sortName(targetLabel(l, "ja").split(" · ")[0] ?? "", "ja")).toMatch(/^[ァ-ヶ]/);
  });
  it("sorts Japanese country names by reading too", () => {
    const codes = regionOptions("ja").map((r) => r.code);
    const at = (c: string) => codes.indexOf(c);
    expect(at("CM")).toBeLessThan(at("KR")); // カメルーン・韓国・ケニア
    expect(at("KR")).toBeLessThan(at("KE"));
    expect(at("TH")).toBeLessThan(at("TW")); // タイ・台湾・タンザニア
    expect(at("TW")).toBeLessThan(at("TZ"));
    expect(at("PT")).toBeLessThan(at("HK")); // ポルトガル・香港・マリ
    expect(at("HK")).toBeLessThan(at("ML"));
    for (const r of regionOptions("ja")) expect(sortName(r.name, "ja")).toMatch(/^[ァ-ヶ]/);
  });
  it("ignores the article when sorting Arabic names", () => {
    const list = targetChoices("claude", [], "ar").ready;
    expect(list.indexOf("qu")).toBeLessThan(list.indexOf("lo"));
  });
  it("does not translate automatically into a language the service lacks", () => {
    const tr = { provider: "deepl", apiKey: "k" } as Parameters<typeof autoTranslationReady>[0];
    expect(autoTranslationReady({ ...tr, target: "uk" })).toBe(true);
    expect(autoTranslationReady({ ...tr, target: "km" })).toBe(false);
    expect(autoTranslationReady({ ...tr, provider: "claude", target: "km" })).toBe(true);
  });
  it.each([
    ["en", "ja-JP", "en"],
    ["en-GB", "en-US", "en-GB"],
    ["pt", "pt-PT", "pt-PT"],
    ["pt-BR", "pt-BR", "pt-BR"],
    ["es", "es-MX", "es-419"],
    ["es", "es-ES", "es-ES"],
    ["es", "en-US", "es-ES"],
    ["de", "de-CH", "de-CH"],
    ["de", "de-AT", "de"],
    ["zh-TW", "zh-TW", "zh-Hant"],
    ["zh", "zh-CN", "zh-Hans"],
    ["no", "nb-NO", "nb"],
    ["uk", "uk-UA", "uk"],
    ["lv", "lv-LV", ""],
  ])("follows Obsidian's language: %s on %s", (obsidian, system, target) => expect(targetForUi(obsidian, system)).toBe(target));
  it("translates again after switching variants, but not between them", () => {
    expect(sameLanguage("en-GB", "en")).toBe(true);
    expect(sameTarget("en", "en-GB")).toBe(false);
    expect(sameTarget("es", "es-419")).toBe(true);
    expect(sameLanguage("pa", "pa-Arab")).toBe(false);
    expect(sameLanguage("zh-Hans", "zh-Hant")).toBe(false);
    expect(sameLanguage("es-MX", "es-ES")).toBe(true);
  });
  it("writes ss for ß in Swiss German, except in URLs", () => {
    expect(swissSpelling("Die Straße [hier](https://example.org/straße) ist groß")).toBe("Die Strasse [hier](https://example.org/straße) ist gross");
  });
  it("reads the codes feeds use", () => {
    expect(["uk-UA", "no", "iw", "tl", "pa-PK", "pt-PT", "zh-TW", "xx", ""].map(normalizeLang)).toEqual(["uk", "nb", "he", "fil", "pa-Arab", "pt-BR", "zh-Hant", undefined, undefined]);
  });
  it("trusts the feed only between languages that look alike", () => {
    expect(pickLang("id", "ms")).toBe("ms");
    expect(pickLang("en", "ja")).toBe("en");
    expect(pickLang("", "yo")).toBe("yo");
    expect(pickLang("", undefined)).toBe("");
  });
});

describe("detection of more languages", () => {
  const cases: [string, string][] = [
    ["uk", "Уряд оголосив про нові заходи для підтримки економіки, які почнуть діяти наступного року."],
    ["bg", "Правителството обяви, че ще приеме нови мерки за подкрепа на икономиката, които да влязат в сила от следващата година."],
    ["sr", "Влада је објавила да ће следеће године донети нове мере за подршку привреди и грађанима."],
    ["kk", "Үкімет келесі жылы экономиканы қолдау үшін жаңа шаралар қабылдайтынын мәлімдеді."],
    ["mn", "Засгийн газар ирэх жил эдийн засгийг дэмжих шинэ арга хэмжээ авахаа мэдэгдлээ."],
    ["ru", "Новый объект откроют в следующем году, сообщили в правительстве."],
    ["el", "Η κυβέρνηση ανακοίνωσε νέα μέτρα για τη στήριξη της οικονομίας το επόμενο έτος."],
    ["he", "הממשלה הודיעה על צעדים חדשים לתמיכה בכלכלה בשנה הבאה."],
    ["pa", "ਸਰਕਾਰ ਨੇ ਅਗਲੇ ਸਾਲ ਲਈ ਨਵੇਂ ਕਦਮਾਂ ਦਾ ਐਲਾਨ ਕੀਤਾ ਹੈ।"],
    ["my", "အစိုးရသည် လာမည့်နှစ်အတွက် အစီအစဉ်သစ်များကို ကြေညာခဲ့သည်။"],
    ["am", "መንግሥት በሚቀጥለው ዓመት ኢኮኖሚውን ለመደገፍ አዲስ እርምጃ እንደሚወስድ አስታወቀ።"],
    ["ne", "सरकारले आगामी वर्षको बजेटमा शिक्षा क्षेत्रको लागि रकम बढाउने घोषणा गरेको छ र यो पनि लागू हुने भएको छ।"],
    ["ps", "حکومت وویل چې راتلونکی کال به د اقتصاد د ملاتړ لپاره نوي ګامونه پورته کړي او ښوونځي به جوړ کړي، څو خلک ګټه ترې واخلي."],
    ["nl", "De regering heeft aangekondigd dat het volgend jaar nieuwe maatregelen neemt voor de economie, maar niet voor het onderwijs."],
    ["pl", "Rząd zapowiedział, że w przyszłym roku nie będzie nowych podatków, a budżet jest już gotowy i został przyjęty przez sejm."],
    ["sv", "Regeringen säger att det inte är klart om de nya reglerna för skolan kommer att gälla från och med nästa år."],
    ["hu", "A kormány bejelentette, hogy az új intézkedések már jövőre életbe lépnek, és nem csak a gazdaságot érintik."],
    ["ro", "Guvernul a anunțat că noile măsuri pentru economie nu sunt gata și că vor fi aplicate în anul care vine."],
    ["fi", "Hallitus kertoi, että uudet säännöt ovat voimassa ensi vuonna, mutta kaikki eivät ole samaa mieltä, ja myös oppositio on huolissaan."],
    ["az", "Hökumət gələn il üçün iqtisadiyyatı dəstəkləyən yeni tədbirlər haqqında məlumat verdi."],
  ];
  for (const [lang, text] of cases) it(lang, () => expect(detectLanguage(text)).toBe(lang));
});
