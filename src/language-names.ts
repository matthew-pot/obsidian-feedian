// Obsidian（Electron）の Intl.DisplayNames に名前が無い言語の、表示言語ごとの名前。
// Unicode CLDR による（CLDR にも無いものだけ補った）。並びは CODES と同じ。

const CODES = ["bal", "skr", "ks", "sat", "ii", "mad", "min", "ban", "hil", "tpi", "pcm", "ff", "dyu", "mos", "zgh", "lua", "rn", "ki", "luo", "bem", "umb", "kmb", "kri"];

const NAMES: Record<string, string[]> = {
  en: ["Baluchi", "Saraiki", "Kashmiri", "Santali", "Sichuan Yi", "Madurese", "Minangkabau", "Balinese", "Hiligaynon", "Tok Pisin", "Nigerian Pidgin", "Fula", "Dyula", "Mossi", "Standard Moroccan Tamazight", "Luba-Lulua", "Rundi", "Kikuyu", "Luo", "Bemba", "Umbundu", "Kimbundu", "Krio"],
  ja: ["バルーチー語", "サライキ語", "カシミール語", "サンターリー語", "四川イ語", "マドゥラ語", "ミナンカバウ語", "バリ語", "ヒリガイノン語", "トク・ピシン語", "ナイジェリア・ピジン語", "フラ語", "ジュラ語", "モシ語", "標準モロッコ タマジクト語", "ルバ・ルルア語", "ルンディ語", "キクユ語", "ルオ語", "ベンバ語", "ムブンドゥ語", "キンブンド語", "クリオ語"],
  ko: ["발루치어", "사라이키어", "카슈미르어", "산탈리어", "쓰촨 이어", "마두라어", "미낭카바우어", "발리어", "헤리가뇬어", "토크 피신어", "나이지리아 피진어", "풀라어", "드율라어", "모시어", "표준 모로코 타마지트어", "루바-룰루아어", "룬디어", "키쿠유어", "루오어", "벰바어", "움분두어", "킴분두어", "크리오어"],
  "zh-Hans": ["俾路支语", "色莱基语", "克什米尔语", "桑塔利语", "凉山彝语", "马都拉语", "米南佳保语", "巴厘语", "希利盖农语", "托克皮辛语", "尼日利亚皮钦语", "富拉语", "迪尤拉语", "莫西语", "标准摩洛哥塔马塞特语", "卢巴-卢拉语", "隆迪语", "吉库尤语", "卢奥语", "本巴语", "翁本杜语", "金邦杜语", "克里奥语（塞拉利昂）"],
  "zh-Hant": ["俾路支文", "色萊基文", "喀什米爾文", "桑塔利文", "四川彝文", "馬都拉文", "米南卡堡文", "峇里文", "希利蓋農文", "托比辛文", "奈及利亞皮欽文", "富拉文", "迪尤拉文", "莫西文", "標準摩洛哥塔馬塞特文", "魯巴魯魯亞文", "隆迪文", "吉庫尤文", "盧奧文", "別姆巴文", "姆本杜文", "金邦杜文", "塞拉利昂克裏奧爾文"],
  es: ["baluchi", "saraiki", "cachemir", "santali", "yi de Sichuán", "madurés", "minangkabau", "balinés", "hiligaynon", "tok pisin", "pidgin de Nigeria", "fula", "diula", "mossi", "tamazight estándar marroquí", "luba-lulua", "kirundi", "kikuyu", "luo", "bemba", "umbundu", "kimbundu", "krio"],
  "pt-BR": ["balúchi", "saraiki", "caxemira", "santali", "sichuan yi", "madurês", "minangkabau", "balinês", "hiligaynon", "tok pisin", "pidgin nigeriano", "fula", "diúla", "mossi", "tamazirte marroqino padrão", "luba-lulua", "rundi", "quicuio", "luo", "bemba", "umbundu", "quimbundo", "krio"],
  de: ["Belutschisch", "Saraiki", "Kaschmiri", "Santali", "Yi", "Maduresisch", "Minangkabau", "Balinesisch", "Hiligaynon", "Neumelanesisch", "Nigerianisches Pidgin", "Ful", "Dyula", "Mossi", "Tamazight", "Luba-Lulua", "Rundi", "Kikuyu", "Luo", "Bemba", "Umbundu", "Kimbundu", "Krio"],
  fr: ["baloutchi", "saraiki", "cachemiri", "santali", "yi du Sichuan", "madurais", "minangkabau", "balinais", "hiligaynon", "tok pisin", "pidgin nigérian", "peul", "dioula", "moré", "amazighe standard marocain", "luba-kasaï (ciluba)", "roundi", "kikuyu", "luo", "bemba", "umbundu", "kimboundou", "krio"],
  it: ["beluci", "saraiki", "kashmiri", "santali", "sichuan yi", "madurese", "menangkabau", "balinese", "ilongo", "tok pisin", "pidgin nigeriano", "fulah", "diula", "mossi", "tamazight del Marocco standard", "luba-lulua", "rundi", "kikuyu", "luo", "wemba", "mbundu", "kimbundu", "krio"],
  id: ["Baluchi", "Saraiki", "Kashmir", "Santali", "Sichuan Yi", "Madura", "Minangkabau", "Bali", "Hiligaynon", "Tok Pisin", "Pidgin Nigeria", "Fula", "Dyula", "Mossi", "Tamazight Maroko Standar", "Luba-Lulua", "Rundi", "Kikuyu", "Luo", "Bemba", "Umbundu", "Kimbundu", "Krio"],
  hi: ["बलूची", "सराइकी", "कश्मीरी", "संथाली", "सिचुआन यी", "मादुरीस", "मिनांग्काबाउ", "बालिनीस", "हिलिगेनन", "टोक पिसिन", "नाइजीरियाई पिडगिन", "फुलाह", "ड्युला", "मोस्सी", "मानक मोरक्कन तामाज़ाइट", "ल्यूबा-लुलुआ", "रुन्दी", "किकुयू", "ल्युओ", "बेम्बा", "उम्बुन्डु", "किम्बन्दु", "क्रियो"],
  ar: ["البلوشية", "السرائيكية", "الكشميرية", "السانتالية", "السيتشيون يي", "المادريز", "المينانجكاباو", "البالينية", "الهيليجينون", "التوك بيسين", "البدجنية النيجيرية", "الفولانية", "الدايلا", "الموسي", "التمازيغية المغربية القياسية", "اللبا-لؤلؤ", "الرندي", "الكيكيو", "اللو", "البيمبا", "الأمبندو", "الكيمبندو", "الكريو"],
};

// 一部の表示言語にだけ名前が無いもの
const MORE: Record<string, Record<string, string>> = {
  id: { "az-Arab": "Azerbaijani (Arab)", "pa-Arab": "Punjabi (Arab)" },
};

/** 表示言語 ui での lang の名前（表に無ければ undefined） */
export function extraName(lang: string, ui: string): string | undefined {
  return NAMES[ui]?.[CODES.indexOf(lang)] ?? MORE[ui]?.[lang];
}
