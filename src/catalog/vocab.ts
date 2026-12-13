// タグの統制語彙（SKOS の考え方：代表の表記 prefLabel・別の表記 altLabel・上位 broader・関連 related）。
// 最上位は18分野で、13言語の表記を持つ。下位の話題は当面、英語と日本語の表記と別名だけを持ち、
// 他の言語では英語の表記を使う。

import { SUB_LABELS } from "./sub-labels";

export const CONTENT_LANGS = ["en", "ja", "ko", "zh-Hans", "zh-Hant", "es", "pt-BR", "ar", "hi", "id", "fr", "de", "it"] as const;
export type ContentLang = (typeof CONTENT_LANGS)[number];

export interface Concept {
  id: string;
  /** 上位の概念（最上位の分野は undefined） */
  broader?: string;
  /** 関連の概念 */
  related?: string[];
  /** 言語ごとの代表の表記 */
  labels: Partial<Record<ContentLang, string>> & { en: string };
  /** 別の表記（言語を問わない） */
  alt?: string[];
  /**
   * 分類の軸（ランガナタンのファセット）。ふつうは主題（何について）。"scope" は報道の範囲（国際・地域）で、
   * 主題とは別の軸なので、タグの意味を推定するときには使わない（「国際」という語が出てくるだけで「国際ニュース」にしない）
   */
  facet?: "scope";
}

/** 報道の範囲を表す概念（主題ではない） */
const SCOPE_CONCEPTS = new Set(["world-news", "local"]);

/** 主題の概念か（範囲の軸でない） */
export function isSubject(id: string): boolean {
  return !!CONCEPTS.get(id) && CONCEPTS.get(id)?.facet !== "scope";
}

type L13 = [string, string, string, string, string, string, string, string, string, string, string, string, string];
// 順序: en ja ko zh-Hans zh-Hant es pt-BR ar hi id fr de it
function l13(v: L13): Concept["labels"] {
  const out: Partial<Record<ContentLang, string>> = {};
  CONTENT_LANGS.forEach((lang, i) => (out[lang] = v[i]));
  return out as Concept["labels"];
}

const FIELDS: Concept[] = [
  { id: "technology", labels: l13(["Technology", "テクノロジー", "기술", "科技", "科技", "Tecnología", "Tecnologia", "التكنولوجيا", "प्रौद्योगिकी", "Teknologi", "Technologie", "Technologie", "Tecnologia"]), alt: ["tech", "テック", "IT"] },
  { id: "software-dev", labels: l13(["Software development", "ソフトウェア開発", "소프트웨어 개발", "软件开发", "軟體開發", "Desarrollo de software", "Desenvolvimento de software", "تطوير البرمجيات", "सॉफ़्टवेयर विकास", "Pengembangan perangkat lunak", "Développement logiciel", "Softwareentwicklung", "Sviluppo software"]), alt: ["programming", "プログラミング", "開発", "coding", "dev"], related: ["technology"] },
  { id: "ai-data", labels: l13(["AI & data", "AI・データ", "AI·데이터", "人工智能与数据", "人工智慧與資料", "IA y datos", "IA e dados", "الذكاء الاصطناعي والبيانات", "एआई और डेटा", "AI & data", "IA et données", "KI & Daten", "IA e dati"]), alt: ["AI", "人工知能", "artificial intelligence", "인공지능", "人工智能", "KI", "IA"], related: ["technology", "software-dev"] },
  { id: "science", labels: l13(["Science", "科学", "과학", "科学", "科學", "Ciencia", "Ciência", "العلوم", "विज्ञान", "Sains", "Science", "Wissenschaft", "Scienza"]), alt: ["サイエンス", "research", "研究"] },
  { id: "health", labels: l13(["Health & medicine", "健康・医療", "건강·의료", "健康与医疗", "健康與醫療", "Salud y medicina", "Saúde e medicina", "الصحة والطب", "स्वास्थ्य और चिकित्सा", "Kesehatan", "Santé et médecine", "Gesundheit & Medizin", "Salute e medicina"]), alt: ["health", "健康", "医療", "medical"], related: ["science"] },
  { id: "environment", labels: l13(["Environment & energy", "環境・エネルギー", "환경·에너지", "环境与能源", "環境與能源", "Medio ambiente y energía", "Meio ambiente e energia", "البيئة والطاقة", "पर्यावरण और ऊर्जा", "Lingkungan & energi", "Environnement et énergie", "Umwelt & Energie", "Ambiente ed energia"]), alt: ["環境", "エネルギー", "environment", "energy"], related: ["science"] },
  { id: "business", labels: l13(["Business & economy", "ビジネス・経済", "비즈니스·경제", "商业与经济", "商業與經濟", "Negocios y economía", "Negócios e economia", "الأعمال والاقتصاد", "व्यापार और अर्थव्यवस्था", "Bisnis & ekonomi", "Économie et entreprises", "Wirtschaft", "Economia e impresa"]), alt: ["ビジネス", "経済", "business", "economy"] },
  { id: "finance", labels: l13(["Finance & investing", "金融・投資", "금융·투자", "金融与投资", "金融與投資", "Finanzas e inversión", "Finanças e investimentos", "المال والاستثمار", "वित्त और निवेश", "Keuangan & investasi", "Finance et investissement", "Finanzen & Geldanlage", "Finanza e investimenti"]), alt: ["金融", "投資", "finance", "money", "お金"], related: ["business"] },
  { id: "politics-society", labels: l13(["Politics & society", "政治・社会", "정치·사회", "政治与社会", "政治與社會", "Política y sociedad", "Política e sociedade", "السياسة والمجتمع", "राजनीति और समाज", "Politik & masyarakat", "Politique et société", "Politik & Gesellschaft", "Politica e società"]), alt: ["政治", "社会", "politics", "society", "news", "ニュース", "時事"] },
  { id: "culture-humanities", labels: l13(["Culture & humanities", "文化・人文", "문화·인문", "文化与人文", "文化與人文", "Cultura y humanidades", "Cultura e humanidades", "الثقافة والعلوم الإنسانية", "संस्कृति और मानविकी", "Budaya & humaniora", "Culture et sciences humaines", "Kultur & Geisteswissenschaften", "Cultura e scienze umane"]), alt: ["文化", "人文", "culture", "humanities"] },
  { id: "design-art", labels: l13(["Design & art", "デザイン・アート", "디자인·아트", "设计与艺术", "設計與藝術", "Diseño y arte", "Design e arte", "التصميم والفن", "डिज़ाइन और कला", "Desain & seni", "Design et art", "Design & Kunst", "Design e arte"]), alt: ["デザイン", "アート", "design", "art", "美術"] },
  { id: "entertainment", labels: l13(["Entertainment", "エンタメ", "엔터테인먼트", "娱乐", "娛樂", "Entretenimiento", "Entretenimento", "الترفيه", "मनोरंजन", "Hiburan", "Divertissement", "Unterhaltung", "Intrattenimento"]), alt: ["エンターテインメント", "芸能"] },
  { id: "games", labels: l13(["Games", "ゲーム", "게임", "游戏", "遊戲", "Videojuegos", "Games", "الألعاب", "गेम्स", "Gim", "Jeux vidéo", "Spiele", "Videogiochi"]), alt: ["gaming", "game"] },
  { id: "sports", labels: l13(["Sports", "スポーツ", "스포츠", "体育", "體育", "Deportes", "Esportes", "الرياضة", "खेल", "Olahraga", "Sport", "Sport", "Sport"]), alt: ["sport"] },
  { id: "lifestyle", labels: l13(["Lifestyle", "暮らし", "라이프스타일", "生活", "生活", "Estilo de vida", "Estilo de vida", "أسلوب الحياة", "जीवनशैली", "Gaya hidup", "Art de vivre", "Leben & Alltag", "Stile di vita"]), alt: ["ライフスタイル", "生活", "life"] },
  { id: "travel-regional", labels: l13(["Travel & places", "旅行・地域", "여행·지역", "旅行与地方", "旅行與地方", "Viajes y lugares", "Viagem e lugares", "السفر والأماكن", "यात्रा और स्थान", "Perjalanan & daerah", "Voyages et territoires", "Reisen & Regionen", "Viaggi e territori"]), alt: ["旅行", "地域", "travel", "観光"] },
  { id: "education", labels: l13(["Education & learning", "教育・学習", "교육·학습", "教育与学习", "教育與學習", "Educación y aprendizaje", "Educação e aprendizagem", "التعليم والتعلم", "शिक्षा और अधिगम", "Pendidikan & belajar", "Éducation et apprentissage", "Bildung & Lernen", "Istruzione e apprendimento"]), alt: ["教育", "学習", "勉強", "education", "learning"] },
  { id: "hobbies-making", labels: l13(["Hobbies & making", "趣味・ものづくり", "취미·만들기", "爱好与创作", "嗜好與創作", "Aficiones y creación", "Hobbies e criação", "الهوايات والصناعة اليدوية", "शौक और निर्माण", "Hobi & kerajinan", "Loisirs et création", "Hobbys & Selbermachen", "Hobby e fai da te"]), alt: ["趣味", "ものづくり", "hobby", "DIY", "maker"] },
];

type Sub = [id: string, broader: string, en: string, ja: string, alt?: string[], related?: string[]];
const SUBS: Sub[] = [
  ["gadgets", "technology", "Gadgets", "ガジェット", ["devices", "デバイス", "スマートフォン", "smartphone"]],
  ["web", "technology", "The web", "ウェブ", ["internet", "インターネット"]],
  ["security", "technology", "Security", "セキュリティ", ["cybersecurity", "サイバーセキュリティ", "infosec"], ["software-dev"]],
  ["mobile", "technology", "Mobile", "モバイル", ["iPhone", "Android"], ["gadgets"]],
  ["programming-languages", "software-dev", "Programming languages", "プログラミング言語", ["TypeScript", "Python", "Rust", "JavaScript", "Go"]],
  ["web-dev", "software-dev", "Web development", "ウェブ開発", ["frontend", "フロントエンド", "CSS", "HTML"], ["web"]],
  ["open-source", "software-dev", "Open source", "オープンソース", ["OSS", "GitHub"]],
  ["devops-cloud", "software-dev", "DevOps & cloud", "DevOps・クラウド", ["cloud", "クラウド", "AWS", "Kubernetes", "インフラ"]],
  ["machine-learning", "ai-data", "Machine learning", "機械学習", ["ML", "マシンラーニング", "deep learning", "ディープラーニング", "深層学習"], ["data-science"]],
  ["generative-ai", "ai-data", "Generative AI", "生成AI", ["LLM", "大規模言語モデル", "ChatGPT", "Claude", "プロンプト", "prompt"], ["machine-learning"]],
  ["data-science", "ai-data", "Data science", "データサイエンス", ["データ分析", "data analysis", "statistics", "統計"]],
  ["space-astronomy", "science", "Space & astronomy", "宇宙・天文", ["宇宙", "天文", "space", "astronomy", "天体観測"]],
  ["physics", "science", "Physics", "物理学", ["物理", "quantum", "量子"]],
  ["mathematics", "science", "Mathematics", "数学", ["math", "maths", "mathematics", "数理", "定理", "theorem"]],
  ["psychology", "science", "Psychology", "心理学", ["psychology", "心理", "行動科学", "behavioral science"], ["neuroscience", "mental-health"]],
  ["biology", "science", "Biology", "生物学", ["生物", "genetics", "遺伝"], ["medicine"]],
  ["neuroscience", "science", "Neuroscience", "脳科学", ["脳", "brain", "認知科学", "cognitive science"], ["sleep", "mental-health"]],
  ["medicine", "health", "Medicine", "医学", ["医療", "医学研究"]],
  ["nutrition", "health", "Nutrition", "栄養", ["diet", "食事", "栄養学"], ["food-cooking"]],
  ["mental-health", "health", "Mental health", "メンタルヘルス", ["心の健康", "ストレス", "stress"]],
  ["sleep", "health", "Sleep", "睡眠", ["眠り"], ["neuroscience"]],
  ["climate", "environment", "Climate", "気候変動", ["climate change", "温暖化", "気候"]],
  ["energy", "environment", "Energy", "エネルギー", ["再生可能エネルギー", "renewables", "電力"]],
  ["startups", "business", "Startups", "スタートアップ", ["起業", "venture", "ベンチャー"], ["technology"]],
  ["management", "business", "Management", "マネジメント", ["経営", "組織", "leadership", "リーダーシップ", "意思決定"]],
  ["marketing", "business", "Marketing", "マーケティング", ["広告", "branding", "ブランディング"]],
  ["economics", "business", "Economics", "経済学", ["economics", "経済政策", "インフレ", "inflation", "GDP"], ["finance"]],
  ["investing", "finance", "Investing", "投資", ["株式", "stocks", "資産運用"]],
  ["personal-finance", "finance", "Personal finance", "家計・個人の金融", ["家計", "節約", "確定申告", "税金", "tax", "帳簿", "budget"]],
  ["crypto", "finance", "Crypto", "暗号資産", ["bitcoin", "ビットコイン", "blockchain", "ブロックチェーン", "仮想通貨"]],
  ["world-news", "politics-society", "World news", "国際ニュース", ["国際", "world", "international"]],
  ["domestic-politics", "politics-society", "Domestic politics", "国内政治", ["選挙", "election", "国会"]],
  ["law", "politics-society", "Law", "法律", ["法", "legal", "裁判"]],
  ["books-reading", "culture-humanities", "Books & reading", "本・読書", ["読書", "本", "books", "reading", "書評", "読書ノート"], ["education"]],
  ["history", "culture-humanities", "History", "歴史", ["歴史学"]],
  ["philosophy", "culture-humanities", "Philosophy", "哲学", ["倫理", "ethics", "思想", "古典"]],
  ["linguistics", "culture-humanities", "Linguistics", "言語学", ["linguistics", "語源", "etymology", "文法", "grammar"], ["language-learning"]],
  ["ui-ux", "design-art", "UI/UX", "UI・UX", ["UX", "UI", "user experience", "ユーザー体験", "インターフェース"], ["web-dev"]],
  ["typography", "design-art", "Typography", "タイポグラフィ", ["フォント", "font", "書体"]],
  ["illustration", "design-art", "Illustration", "イラスト", ["drawing", "絵"]],
  ["architecture", "design-art", "Architecture", "建築", ["建築デザイン"]],
  ["film", "entertainment", "Film", "映画", ["movies", "cinema"]],
  ["music", "entertainment", "Music", "音楽", ["音楽制作"]],
  ["anime-manga", "entertainment", "Anime & manga", "アニメ・マンガ", ["アニメ", "マンガ", "漫画", "anime", "manga"]],
  ["tv", "entertainment", "TV & streaming", "テレビ・配信", ["ドラマ", "drama", "streaming", "配信"]],
  ["video-games", "games", "Video games", "ビデオゲーム", ["コンソール", "PC games", "Nintendo", "PlayStation"]],
  ["board-games", "games", "Board games", "ボードゲーム", ["boardgame", "テーブルゲーム", "ボドゲ"]],
  ["football", "sports", "Football", "サッカー", ["soccer"]],
  ["baseball", "sports", "Baseball", "野球", ["MLB", "プロ野球"]],
  ["food-cooking", "lifestyle", "Food & cooking", "料理・食", ["料理", "レシピ", "recipe", "cooking", "food", "グルメ"]],
  ["home", "lifestyle", "Home", "住まい", ["インテリア", "interior", "家事"]],
  ["parenting", "lifestyle", "Parenting", "子育て", ["育児", "家族"]],
  ["productivity", "lifestyle", "Productivity", "仕事術・生産性", ["生産性", "仕事術", "PKM", "ノート術", "note-taking", "Obsidian", "習慣", "habits", "集中"], ["education"]],
  ["travel", "travel-regional", "Travel", "旅行", ["trip", "観光", "旅"]],
  ["local", "travel-regional", "Local & regional", "地域・ローカル", ["地方", "ローカル"]],
  ["learning", "education", "Learning", "学び方", ["勉強法", "study", "記憶", "memory"]],
  ["edtech", "education", "EdTech", "教育テック", ["eラーニング", "e-learning"]],
  ["diy-electronics", "hobbies-making", "DIY electronics", "電子工作", ["Arduino", "Raspberry Pi", "ラズパイ", "maker"]],
  ["photography", "hobbies-making", "Photography", "写真", ["カメラ", "camera"]],
  ["crafts", "hobbies-making", "Crafts", "手芸・クラフト", ["手芸", "craft", "工作"]],
  ["cars", "lifestyle", "Cars & mobility", "自動車・モビリティ", ["cars", "automotive", "EV", "電気自動車", "車", "クルマ"], ["technology", "energy"]],
  ["fashion-beauty", "lifestyle", "Fashion & beauty", "ファッション・美容", ["fashion", "beauty", "ファッション", "美容", "コスメ"]],
  ["fitness", "health", "Fitness", "フィットネス", ["exercise", "workout", "運動", "筋トレ", "ランニング"], ["sports"]],
  ["literature", "culture-humanities", "Literature", "文学", ["poetry", "詩", "小説", "fiction"], ["books-reading"]],
  ["religion", "culture-humanities", "Religion & spirituality", "宗教・精神文化", ["religion", "spirituality", "宗教", "astrology", "占い"], ["philosophy"]],
  ["schools", "education", "Schools & teaching", "学校・教育現場", ["school", "teachers", "学校", "教員", "教師"]],
  ["higher-ed", "education", "Universities & study abroad", "大学・留学", ["university", "college", "study abroad", "大学", "留学"]],
  ["careers", "business", "Jobs & careers", "仕事・キャリア", ["jobs", "careers", "就職", "転職", "キャリア"], ["education"]],
  ["cricket", "sports", "Cricket", "クリケット", ["IPL"]],
  ["basketball", "sports", "Basketball", "バスケットボール", ["NBA", "バスケ"]],
  ["motorsport", "sports", "Motorsport", "モータースポーツ", ["F1", "Formula 1", "MotoGP", "IndyCar", "WRC", "モータースポーツ", "レース"]],
  ["tennis", "sports", "Tennis", "テニス", ["ATP", "WTA", "Wimbledon", "ウィンブルドン", "全豪オープン", "全仏オープン", "全米オープン", "Grand Slam"]],
  ["rugby", "sports", "Rugby", "ラグビー", ["rugby union", "rugby league", "Six Nations"]],
  ["combat-sports", "sports", "Combat sports", "格闘技", ["boxing", "ボクシング", "MMA", "UFC", "柔道", "judo", "相撲", "sumo", "wrestling", "レスリング"]],
  ["esports", "games", "Esports", "eスポーツ", ["e-sports", "competitive gaming", "League of Legends", "Valorant"], ["sports", "video-games"]],
  ["language-learning", "education", "Language learning", "語学学習", ["語学", "英語学習", "foreign languages", "外国語", "英会話"], ["learning"]],
  ["disaster-weather", "environment", "Weather & disasters", "気象・防災", ["weather", "天気", "気象", "防災", "disaster", "地震", "earthquake", "台風", "hurricane"], ["climate"]],
];

export const VOCAB: Concept[] = [
  ...FIELDS,
  ...SUBS.map(([id, broader, en, ja, alt, related]) => {
    // 英語と日本語以外の表記と別名は sub-labels.ts にある
    const more = SUB_LABELS[id] ?? {};
    const labels: Concept["labels"] = { en, ja };
    const extra: string[] = [];
    for (const [lang, v] of Object.entries(more)) {
      if (!v) continue;
      labels[lang as ContentLang] = v.label;
      extra.push(...(v.alt ?? []));
    }
    return { id, broader, related, labels, alt: [...(alt ?? []), ...extra], ...(SCOPE_CONCEPTS.has(id) ? { facet: "scope" as const } : {}) };
  }),
];

export const CONCEPTS = new Map(VOCAB.map((c) => [c.id, c]));

/** 概念の表示名（なければ英語） */
export function conceptLabel(id: string, lang: string): string {
  const c = CONCEPTS.get(id);
  if (!c) return id;
  return c.labels[lang as ContentLang] ?? c.labels.en;
}

/** 最上位の分野 */
export function topField(id: string): string {
  let c = CONCEPTS.get(id);
  while (c?.broader) c = CONCEPTS.get(c.broader);
  return c?.id ?? id;
}

export function normalizeTerm(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/^#/, "").replace(/[\s_\-・/]+/g, "");
}

/** 表記（どの言語の代表・別の表記でも）→ 概念 id */
export const TERM_INDEX: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const c of VOCAB) {
    for (const v of [...Object.values(c.labels), ...(c.alt ?? [])]) {
      if (v) m.set(normalizeTerm(v), c.id);
    }
  }
  return m;
})();
