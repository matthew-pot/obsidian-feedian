// タグの統制語彙（SKOS の考え方：代表の表記 prefLabel・別の表記 altLabel・上位 broader・関連 related）。
// 最上位は23分野で、26言語の表記を持つ（あとから足した13言語は MORE_FIELD_LABELS）。下位の話題は当面、英語と日本語の表記と別名だけを持ち、
// 他の言語では英語の表記を使う。

import { SUB_LABELS } from "./sub-labels";

export const CONTENT_LANGS = [
  "en", "ja", "ko", "zh-Hans", "zh-Hant", "es", "pt-BR", "ar", "hi", "id", "fr", "de", "it",
  // 0.21.0 で追加：表示（UI）は英語のまま。カタログ・分野の名前・翻訳先・言語の判定で使う
  "ru", "tr", "fa", "ur", "bn", "vi", "th", "fil", "sw", "mr", "te", "ta", "ms",
] as const;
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
   * 分類の軸（ランガナタンのファセット）。ふつうは主題（何について）。"scope" は報道の範囲（総合・国際・地域）で、
   * 主題とは別の軸なので、タグの意味を推定するときには使わない（「国際」という語が出てくるだけで「国際ニュース」にしない）
   */
  facet?: "scope";
}

/** 報道の範囲を表す概念（主題ではない） */
const SCOPE_CONCEPTS = new Set(["news", "general-news", "world-news", "local"]);

/** 主題の概念か（範囲の軸でない） */
export function isSubject(id: string): boolean {
  return !!CONCEPTS.get(id) && CONCEPTS.get(id)?.facet !== "scope";
}

type L13 = [string, string, string, string, string, string, string, string, string, string, string, string, string];
// 順序: en ja ko zh-Hans zh-Hant es pt-BR ar hi id fr de it
function l13(v: L13): Concept["labels"] {
  const out: Partial<Record<ContentLang, string>> = {};
  CONTENT_LANGS.slice(0, 13).forEach((lang, i) => (out[lang] = v[i]));
  return out as Concept["labels"];
}

const FIELDS: Concept[] = [
  { id: "news", labels: l13(["News", "ニュース", "뉴스", "新闻", "新聞", "Noticias", "Notícias", "الأخبار", "समाचार", "Berita", "Actualités", "Nachrichten", "Notizie"]), alt: ["時事", "headlines", "current affairs"], related: ["politics-society"], facet: "scope" },
  { id: "technology", labels: l13(["Technology", "テクノロジー", "기술", "科技", "科技", "Tecnología", "Tecnologia", "التكنولوجيا", "प्रौद्योगिकी", "Teknologi", "Technologie", "Technologie", "Tecnologia"]), alt: ["tech", "テック", "IT"] },
  { id: "software-dev", labels: l13(["Software development", "ソフトウェア開発", "소프트웨어 개발", "软件开发", "軟體開發", "Desarrollo de software", "Desenvolvimento de software", "تطوير البرمجيات", "सॉफ़्टवेयर विकास", "Pengembangan perangkat lunak", "Développement logiciel", "Softwareentwicklung", "Sviluppo software"]), alt: ["programming", "プログラミング", "開発", "coding", "dev"], related: ["technology"] },
  { id: "ai-data", labels: l13(["AI & data", "AI・データ", "AI·데이터", "人工智能与数据", "人工智慧與資料", "IA y datos", "IA e dados", "الذكاء الاصطناعي والبيانات", "एआई और डेटा", "AI & data", "IA et données", "KI & Daten", "IA e dati"]), alt: ["AI", "人工知能", "artificial intelligence", "인공지능", "人工智能", "KI", "IA"], related: ["technology", "software-dev"] },
  { id: "science", labels: l13(["Science", "科学", "과학", "科学", "科學", "Ciencia", "Ciência", "العلوم", "विज्ञान", "Sains", "Science", "Wissenschaft", "Scienza"]), alt: ["サイエンス", "research", "研究"] },
  { id: "health", labels: l13(["Health & medicine", "健康・医療", "건강·의료", "健康与医疗", "健康與醫療", "Salud y medicina", "Saúde e medicina", "الصحة والطب", "स्वास्थ्य और चिकित्सा", "Kesehatan", "Santé et médecine", "Gesundheit & Medizin", "Salute e medicina"]), alt: ["health", "健康", "医療", "medical"], related: ["science"] },
  { id: "environment", labels: l13(["Environment & energy", "環境・エネルギー", "환경·에너지", "环境与能源", "環境與能源", "Medio ambiente y energía", "Meio ambiente e energia", "البيئة والطاقة", "पर्यावरण और ऊर्जा", "Lingkungan & energi", "Environnement et énergie", "Umwelt & Energie", "Ambiente ed energia"]), alt: ["環境", "エネルギー", "environment", "energy"], related: ["science"] },
  { id: "business", labels: l13(["Business & economy", "ビジネス・経済", "비즈니스·경제", "商业与经济", "商業與經濟", "Negocios y economía", "Negócios e economia", "الأعمال والاقتصاد", "व्यापार और अर्थव्यवस्था", "Bisnis & ekonomi", "Économie et entreprises", "Wirtschaft", "Economia e impresa"]), alt: ["ビジネス", "経済", "business", "economy"] },
  { id: "finance", labels: l13(["Finance & investing", "金融・投資", "금융·투자", "金融与投资", "金融與投資", "Finanzas e inversión", "Finanças e investimentos", "المال والاستثمار", "वित्त और निवेश", "Keuangan & investasi", "Finance et investissement", "Finanzen & Geldanlage", "Finanza e investimenti"]), alt: ["金融", "投資", "finance", "money", "お金"], related: ["business"] },
  { id: "politics-society", labels: l13(["Politics & society", "政治・社会", "정치·사회", "政治与社会", "政治與社會", "Política y sociedad", "Política e sociedade", "السياسة والمجتمع", "राजनीति और समाज", "Politik & masyarakat", "Politique et société", "Politik & Gesellschaft", "Politica e società"]), alt: ["政治", "社会", "politics", "society"] },
  { id: "culture-humanities", labels: l13(["Culture & humanities", "文化・人文", "문화·인문", "文化与人文", "文化與人文", "Cultura y humanidades", "Cultura e humanidades", "الثقافة والعلوم الإنسانية", "संस्कृति और मानविकी", "Budaya & humaniora", "Culture et sciences humaines", "Kultur & Geisteswissenschaften", "Cultura e scienze umane"]), alt: ["文化", "人文", "culture", "humanities"] },
  { id: "fine-art", labels: l13(["Art", "美術", "미술", "美术", "美術", "Arte", "Arte", "الفنون التشكيلية", "कला", "Seni rupa", "Art", "Kunst", "Arte"]), alt: ["アート", "美術・アート", "fine art", "Bellas artes", "Artes plásticas", "الفنون الجميلة", "ललित कला", "Beaux-arts", "Bildende Kunst", "Belle arti"], related: ["design-art", "culture-humanities"] },
  // id は、美術もここにあった頃のもの（利用者の設定に残っているので変えない）
  { id: "design-art", labels: l13(["Design", "デザイン", "디자인", "设计", "設計", "Diseño", "Design", "التصميم", "डिज़ाइन", "Desain", "Design", "Design", "Design"]), alt: ["design", "Design & art", "デザイン・アート"] },
  { id: "music", labels: l13(["Music", "音楽", "음악", "音乐", "音樂", "Música", "Música", "الموسيقى", "संगीत", "Musik", "Musique", "Musik", "Musica"]), alt: ["ミュージック", "songs", "가요", "الأغاني", "गाने", "म्यूज़िक", "lagu"], related: ["entertainment"] },
  { id: "entertainment", labels: l13(["Entertainment", "エンタメ", "엔터테인먼트", "娱乐", "娛樂", "Entretenimiento", "Entretenimento", "الترفيه", "मनोरंजन", "Hiburan", "Divertissement", "Unterhaltung", "Intrattenimento"]), alt: ["エンターテインメント", "芸能"] },
  { id: "games", labels: l13(["Games", "ゲーム", "게임", "游戏", "遊戲", "Videojuegos", "Games", "الألعاب", "गेम्स", "Gim", "Jeux vidéo", "Spiele", "Videogiochi"]), alt: ["gaming", "game"] },
  // VTuber と配信者は、ゲームやエンタメの下に置かず、独立した分野にする（中身はチャンネルごとで、ゲームの記事とは読み方が違う）
  { id: "vtuber", labels: l13(["VTuber", "VTuber", "버튜버", "虚拟主播", "VTuber", "VTuber", "VTuber", "VTuber", "VTuber", "VTuber", "VTuber", "VTuber", "VTuber"]), alt: ["VTubers", "Vチューバー", "ブイチューバー", "バーチャルYouTuber", "バーチャルユーチューバー", "Virtual YouTuber", "ホロライブ", "hololive", "にじさんじ", "NIJISANJI", "ぶいすぽ", "VSPO", "버추얼 유튜버", "버추얼 스트리머", "虚拟UP主", "虚拟偶像", "虛擬主播", "虛擬實況主", "虛擬YouTuber"] },
  { id: "streamer", labels: l13(["Streamer", "配信者・ゲーム実況", "스트리머", "游戏主播", "實況主", "Streamers", "Streamers", "صنّاع بث الألعاب", "स्ट्रीमर", "Streamer", "Streamers", "Streamer", "Streamer"]), alt: ["streamers", "game streamer", "gaming YouTuber", "Let's Play", "配信者", "ゲーム実況", "ゲーム実況者", "ゲーム配信", "ストリーマー", "실황", "게임 스트리머", "게임 방송", "主播", "游戏直播", "遊戲實況", "直播主", "ستريمر", "गेम स्ट्रीमर", "Letsplayer"] },
  { id: "sports", labels: l13(["Sports", "スポーツ", "스포츠", "体育", "體育", "Deportes", "Esportes", "الرياضة", "खेल", "Olahraga", "Sport", "Sport", "Sport"]), alt: ["sport"] },
  { id: "lifestyle", labels: l13(["Lifestyle", "暮らし", "라이프스타일", "生活", "生活", "Estilo de vida", "Estilo de vida", "أسلوب الحياة", "जीवनशैली", "Gaya hidup", "Art de vivre", "Leben & Alltag", "Stile di vita"]), alt: ["ライフスタイル", "生活", "life"] },
  // id は、地域のニュースもここにあった頃のもの（利用者の設定に残っているので変えない）
  { id: "travel-regional", labels: l13(["Travel & outdoors", "旅行・アウトドア", "여행·아웃도어", "旅行与户外", "旅行與戶外", "Viajes y aire libre", "Viagem e ar livre", "السفر والأنشطة الخارجية", "यात्रा और आउटडोर", "Perjalanan & alam terbuka", "Voyages et plein air", "Reisen & Outdoor", "Viaggi e outdoor"]), alt: ["旅行・地域", "Travel & places", "travel", "観光"] },
  { id: "education", labels: l13(["Education & learning", "教育・学習", "교육·학습", "教育与学习", "教育與學習", "Educación y aprendizaje", "Educação e aprendizagem", "التعليم والتعلم", "शिक्षा और अधिगम", "Pendidikan & belajar", "Éducation et apprentissage", "Bildung & Lernen", "Istruzione e apprendimento"]), alt: ["教育", "学習", "勉強", "education", "learning"] },
  { id: "hobbies-making", labels: l13(["Hobbies & making", "趣味・ものづくり", "취미·만들기", "爱好与创作", "嗜好與創作", "Aficiones y creación", "Hobbies e criação", "الهوايات والصناعة اليدوية", "शौक और निर्माण", "Hobi & kerajinan", "Loisirs et création", "Hobbys & Selbermachen", "Hobby e fai da te"]), alt: ["趣味", "ものづくり", "hobby", "DIY", "maker"] },
];

// あとから足した13言語の分野の名前。順序: ru tr fa ur bn vi th fil sw mr te ta ms
const MORE_LANGS = ["ru", "tr", "fa", "ur", "bn", "vi", "th", "fil", "sw", "mr", "te", "ta", "ms"] as const;
const MORE_FIELD_LABELS: Record<string, string[]> = {
  news: ["Новости", "Haberler", "اخبار", "خبریں", "সংবাদ", "Tin tức", "ข่าว", "Balita", "Habari", "बातम्या", "వార్తలు", "செய்திகள்", "Berita"],
  technology: ["Технологии", "Teknoloji", "فناوری", "ٹیکنالوجی", "প্রযুক্তি", "Công nghệ", "เทคโนโลยี", "Teknolohiya", "Teknolojia", "तंत्रज्ञान", "సాంకేతికత", "தொழில்நுட்பம்", "Teknologi"],
  "software-dev": ["Разработка ПО", "Yazılım geliştirme", "توسعه نرم‌افزار", "سافٹ ویئر ڈیولپمنٹ", "সফটওয়্যার ডেভেলপমেন্ট", "Phát triển phần mềm", "การพัฒนาซอฟต์แวร์", "Pagbuo ng software", "Uundaji wa programu", "सॉफ्टवेअर विकास", "సాఫ్ట్‌వేర్ అభివృద్ధి", "மென்பொருள் உருவாக்கம்", "Pembangunan perisian"],
  "ai-data": ["ИИ и данные", "Yapay zekâ ve veri", "هوش مصنوعی و داده", "مصنوعی ذہانت اور ڈیٹا", "এআই ও ডেটা", "AI và dữ liệu", "AI และข้อมูล", "AI at datos", "AI na data", "एआय आणि डेटा", "ఏఐ మరియు డేటా", "செயற்கை நுண்ணறிவு & தரவு", "AI & data"],
  science: ["Наука", "Bilim", "علم", "سائنس", "বিজ্ঞান", "Khoa học", "วิทยาศาสตร์", "Agham", "Sayansi", "विज्ञान", "విజ్ఞానం", "அறிவியல்", "Sains"],
  health: ["Здоровье и медицина", "Sağlık ve tıp", "سلامت و پزشکی", "صحت اور طب", "স্বাস্থ্য ও চিকিৎসা", "Sức khỏe và y tế", "สุขภาพและการแพทย์", "Kalusugan at medisina", "Afya na tiba", "आरोग्य आणि वैद्यक", "ఆరోగ్యం మరియు వైద్యం", "உடல்நலம் & மருத்துவம்", "Kesihatan & perubatan"],
  environment: ["Экология и энергетика", "Çevre ve enerji", "محیط زیست و انرژی", "ماحولیات اور توانائی", "পরিবেশ ও জ্বালানি", "Môi trường và năng lượng", "สิ่งแวดล้อมและพลังงาน", "Kapaligiran at enerhiya", "Mazingira na nishati", "पर्यावरण आणि ऊर्जा", "పర్యావరణం మరియు శక్తి", "சுற்றுச்சூழல் & ஆற்றல்", "Alam sekitar & tenaga"],
  business: ["Бизнес и экономика", "İş dünyası ve ekonomi", "کسب‌وکار و اقتصاد", "کاروبار اور معیشت", "ব্যবসা ও অর্থনীতি", "Kinh doanh và kinh tế", "ธุรกิจและเศรษฐกิจ", "Negosyo at ekonomiya", "Biashara na uchumi", "व्यवसाय आणि अर्थव्यवस्था", "వ్యాపారం మరియు ఆర్థిక వ్యవస్థ", "வணிகம் & பொருளாதாரம்", "Perniagaan & ekonomi"],
  finance: ["Финансы и инвестиции", "Finans ve yatırım", "مالی و سرمایه‌گذاری", "مالیات اور سرمایہ کاری", "অর্থ ও বিনিয়োগ", "Tài chính và đầu tư", "การเงินและการลงทุน", "Pananalapi at pamumuhunan", "Fedha na uwekezaji", "वित्त आणि गुंतवणूक", "ఆర్థికం మరియు పెట్టుబడి", "நிதி & முதலீடு", "Kewangan & pelaburan"],
  "politics-society": ["Политика и общество", "Siyaset ve toplum", "سیاست و جامعه", "سیاست اور معاشرہ", "রাজনীতি ও সমাজ", "Chính trị và xã hội", "การเมืองและสังคม", "Pulitika at lipunan", "Siasa na jamii", "राजकारण आणि समाज", "రాజకీయాలు మరియు సమాజం", "அரசியல் & சமூகம்", "Politik & masyarakat"],
  "culture-humanities": ["Культура и гуманитарные науки", "Kültür ve beşeri bilimler", "فرهنگ و علوم انسانی", "ثقافت اور انسانیات", "সংস্কৃতি ও মানবিক বিদ্যা", "Văn hóa và nhân văn", "วัฒนธรรมและมนุษยศาสตร์", "Kultura at humanidades", "Utamaduni na taaluma za binadamu", "संस्कृती आणि मानव्यविद्या", "సంస్కృతి మరియు మానవీయ శాస్త్రాలు", "பண்பாடு & மானுடவியல்", "Budaya & kemanusiaan"],
  "fine-art": ["Искусство", "Sanat", "هنر", "فن", "শিল্পকলা", "Mỹ thuật", "ศิลปะ", "Sining", "Sanaa", "कला", "కళ", "கலை", "Seni"],
  "design-art": ["Дизайн", "Tasarım", "طراحی", "ڈیزائن", "ডিজাইন", "Thiết kế", "การออกแบบ", "Disenyo", "Ubunifu", "डिझाइन", "డిజైన్", "வடிவமைப்பு", "Reka bentuk"],
  music: ["Музыка", "Müzik", "موسیقی", "موسیقی", "সংগীত", "Âm nhạc", "ดนตรี", "Musika", "Muziki", "संगीत", "సంగీతం", "இசை", "Muzik"],
  entertainment: ["Развлечения", "Eğlence", "سرگرمی", "تفریح", "বিনোদন", "Giải trí", "บันเทิง", "Libangan", "Burudani", "मनोरंजन", "వినోదం", "பொழுதுபோக்கு", "Hiburan"],
  games: ["Игры", "Oyunlar", "بازی‌ها", "گیمز", "গেমস", "Trò chơi", "เกม", "Mga laro", "Michezo ya video", "गेम्स", "గేమ్స్", "கேம்கள்", "Permainan"],
  vtuber: ["Витуберы", "VTuber", "وی‌تیوبر", "وی ٹیوبر", "ভিটিউবার", "VTuber", "VTuber", "VTuber", "VTuber", "व्हीट्यूबर", "వీట్యూబర్", "விடியூபர்", "VTuber"],
  streamer: ["Стримеры", "Yayıncılar", "استریمرها", "اسٹریمر", "স্ট্রিমার", "Streamer", "สตรีมเมอร์", "Mga streamer", "Watiririshaji wa michezo", "स्ट्रीमर", "స్ట్రీమర్", "ஸ்ட்ரீமர்", "Penstrim"],
  sports: ["Спорт", "Spor", "ورزش", "کھیل", "খেলাধুলা", "Thể thao", "กีฬา", "Palakasan", "Michezo", "खेळ", "క్రీడలు", "விளையாட்டு", "Sukan"],
  lifestyle: ["Образ жизни", "Yaşam tarzı", "سبک زندگی", "طرز زندگی", "জীবনধারা", "Phong cách sống", "ไลฟ์สไตล์", "Pamumuhay", "Mtindo wa maisha", "जीवनशैली", "జీవనశైలి", "வாழ்க்கை முறை", "Gaya hidup"],
  "travel-regional": ["Путешествия и активный отдых", "Seyahat ve açık hava", "سفر و طبیعت‌گردی", "سفر اور آؤٹ ڈور", "ভ্রমণ ও আউটডোর", "Du lịch và dã ngoại", "ท่องเที่ยวและกิจกรรมกลางแจ้ง", "Paglalakbay at outdoor", "Safari na shughuli za nje", "प्रवास आणि आउटडोअर", "ప్రయాణం మరియు అవుట్‌డోర్", "பயணம் & வெளிப்புறச் செயல்பாடுகள்", "Pelancongan & aktiviti luar"],
  education: ["Образование и обучение", "Eğitim ve öğrenme", "آموزش و یادگیری", "تعلیم اور سیکھنا", "শিক্ষা ও শেখা", "Giáo dục và học tập", "การศึกษาและการเรียนรู้", "Edukasyon at pag-aaral", "Elimu na kujifunza", "शिक्षण आणि अध्ययन", "విద్య మరియు అభ్యాసం", "கல்வி & கற்றல்", "Pendidikan & pembelajaran"],
  "hobbies-making": ["Хобби и творчество", "Hobiler ve üretim", "سرگرمی‌ها و ساختن", "مشاغل اور تخلیق", "শখ ও সৃজন", "Sở thích và tự làm", "งานอดิเรกและงานประดิษฐ์", "Mga hilig at paggawa", "Mambo ya kupenda na ufundi", "छंद आणि निर्मिती", "అభిరుచులు మరియు తయారీ", "பொழுதுபோக்குகள் & உருவாக்கம்", "Hobi & kraf tangan"],
};
for (const f of FIELDS) MORE_LANGS.forEach((lang, i) => (f.labels[lang] = MORE_FIELD_LABELS[f.id]?.[i] ?? f.labels.en));

type Sub = [id: string, broader: string, en: string, ja: string, alt?: string[], related?: string[]];
// 列を足す画面には、この並びのまま出る
const SUBS: Sub[] = [
  ["general-news", "news", "General news", "総合ニュース", ["top stories", "主要ニュース", "トップニュース"]],
  ["world-news", "news", "World news", "国際ニュース", ["国際", "world", "international"]],
  ["local", "news", "Local & regional", "地域・ローカル", ["地域", "地方", "ローカル", "local news"]],
  ["gadgets", "technology", "Gadgets", "ガジェット", ["devices", "デバイス", "スマートフォン", "smartphone"]],
  ["web", "technology", "Internet & social media", "インターネット・SNS", ["the web", "web", "ウェブ", "internet", "インターネット", "SNS", "social media", "ソーシャルメディア"]],
  ["security", "technology", "Security", "セキュリティ", ["cybersecurity", "サイバーセキュリティ", "infosec"], ["software-dev"]],
  ["mobile", "technology", "Mobile", "モバイル", ["iPhone", "Android"], ["gadgets"]],
  ["os-platforms", "technology", "Operating systems & platforms", "OS・プラットフォーム", ["operating system", "オペレーティングシステム", "Windows", "macOS", "iOS", "Linux", "ChromeOS"], ["mobile"]],
  ["robotics", "technology", "Robotics", "ロボティクス", ["robots", "robot", "ロボット", "ロボット工学", "humanoid", "ヒューマノイド", "drones", "ドローン"], ["automation"]],
  ["additive-manufacturing", "technology", "3D printing", "3Dプリント", ["3D printer", "3D printers", "3Dプリンター", "3Dプリンタ", "additive manufacturing", "積層造形"], ["manufacturing", "diy-electronics"]],
  ["automation", "technology", "Automation", "オートメーション", ["industrial automation", "factory automation", "ファクトリーオートメーション", "工場自動化", "自動化"], ["robotics", "control-software", "manufacturing"]],
  ["mechanical-engineering", "technology", "Mechanical engineering", "機械工学", ["機械設計", "mechanical design", "CAD", "CAE"], ["manufacturing", "materials-science"]],
  ["manufacturing", "technology", "Manufacturing engineering", "生産技術", ["manufacturing", "製造業", "工作機械", "machine tools", "machining", "lean manufacturing", "カイゼン"], ["automation", "mechanical-engineering"]],
  ["xr", "technology", "XR", "XR", ["VR", "AR", "MR", "virtual reality", "augmented reality", "mixed reality", "extended reality", "仮想現実", "拡張現実", "複合現実", "VR/AR", "smart glasses", "スマートグラス", "VRゲーム", "VRヘッドセット", "VRゴーグル", "ARグラス", "VR頭盔", "VR眼鏡", "VR眼镜", "AR眼鏡", "AR眼镜"], ["gadgets", "video-games"]],
  ["programming-languages", "software-dev", "Programming languages", "プログラミング言語", ["TypeScript", "Python", "Rust", "JavaScript", "Go"]],
  ["web-dev", "software-dev", "Web development", "ウェブ開発", ["frontend", "フロントエンド", "CSS", "HTML"], ["web"]],
  ["open-source", "software-dev", "Open source", "オープンソース", ["OSS", "GitHub"]],
  ["devops-cloud", "software-dev", "DevOps & cloud", "DevOps・クラウド", ["cloud", "クラウド", "AWS", "Kubernetes", "インフラ"]],
  ["embedded", "software-dev", "Embedded software", "組込みソフトウェア", ["embedded systems", "組み込みソフトウェア", "組込み", "組み込み", "組込みシステム", "firmware", "ファームウェア", "RTOS", "microcontrollers", "マイコン"], ["diy-electronics", "control-software"]],
  ["control-software", "software-dev", "Control software", "制御ソフトウェア", ["PLC", "SCADA", "制御工学", "control engineering", "シーケンス制御", "industrial control systems"], ["automation", "embedded"]],
  ["machine-learning", "ai-data", "Machine learning", "機械学習", ["ML", "マシンラーニング", "deep learning", "ディープラーニング", "深層学習"], ["data-science"]],
  ["generative-ai", "ai-data", "Generative AI", "生成AI", ["LLM", "大規模言語モデル", "ChatGPT", "Claude", "プロンプト", "prompt"], ["machine-learning"]],
  ["data-science", "ai-data", "Data science", "データサイエンス", ["データ分析", "data analysis", "statistics", "統計"]],
  ["space-astronomy", "science", "Space & astronomy", "宇宙・天文", ["宇宙", "天文", "space", "astronomy", "天体観測"]],
  ["physics", "science", "Physics", "物理学", ["物理", "quantum", "量子"]],
  ["chemistry", "science", "Chemistry", "化学", ["有機化学", "organic chemistry"], ["physics"]],
  ["materials-science", "science", "Materials science", "材料科学", ["materials engineering", "材料工学", "nanomaterials", "ナノ材料", "新素材", "composites", "複合材料"], ["chemistry", "physics"]],
  ["mathematics", "science", "Mathematics", "数学", ["math", "maths", "mathematics", "数理", "定理", "theorem"]],
  ["biology", "science", "Biology", "生物学", ["生物", "genetics", "遺伝"], ["medicine"]],
  ["earth-science", "science", "Earth science", "地球科学", ["geology", "地質学", "地質", "oceanography", "海洋学", "volcano", "火山", "地学"], ["climate", "disaster-weather"]],
  ["neuroscience", "science", "Neuroscience", "脳科学", ["脳", "brain", "認知科学", "cognitive science"], ["mental-health"]],
  ["psychology", "science", "Psychology", "心理学", ["psychology", "心理", "行動科学", "behavioral science"], ["neuroscience", "mental-health"]],
  ["medicine", "health", "Medicine", "医学", ["医療", "医学研究"]],
  ["public-health", "health", "Public health & infectious diseases", "公衆衛生・感染症", ["public health", "公衆衛生", "感染症", "infectious disease", "infectious diseases", "epidemiology", "疫学", "vaccine", "ワクチン", "pandemic", "パンデミック"], ["medicine"]],
  ["nutrition", "health", "Nutrition", "栄養", ["diet", "食事", "栄養学"], ["food-cooking"]],
  ["mental-health", "health", "Mental health & sleep", "メンタルヘルス・睡眠", ["mental health", "メンタルヘルス", "心の健康", "ストレス", "stress", "sleep", "睡眠", "眠り"], ["neuroscience"]],
  ["fitness", "health", "Fitness", "フィットネス", ["exercise", "workout", "運動", "筋トレ", "ランニング"], ["sports"]],
  ["climate", "environment", "Climate", "気候変動", ["climate change", "温暖化", "気候"]],
  ["energy", "environment", "Energy", "エネルギー", ["再生可能エネルギー", "renewables", "電力"]],
  ["nature", "environment", "Nature & biodiversity", "自然・生物多様性", ["biodiversity", "生物多様性", "wildlife", "野生動物", "自然保護", "nature conservation", "生態系", "ecosystem"], ["biology"]],
  ["disaster-weather", "environment", "Weather & disasters", "気象・防災", ["weather", "天気", "気象", "防災", "disaster", "地震", "earthquake", "台風", "hurricane"], ["climate"]],
  ["startups", "business", "Startups", "スタートアップ", ["起業", "venture", "ベンチャー"], ["technology"]],
  ["management", "business", "Management", "マネジメント", ["経営", "組織", "leadership", "リーダーシップ", "意思決定"]],
  ["marketing", "business", "Marketing", "マーケティング", ["広告", "branding", "ブランディング"]],
  ["economics", "business", "Economy & economic policy", "経済・経済政策", ["economics", "経済学", "経済政策", "economic policy", "インフレ", "inflation", "GDP"], ["finance"]],
  ["careers", "business", "Jobs & careers", "仕事・キャリア", ["jobs", "careers", "就職", "転職", "キャリア"], ["education"]],
  ["investing", "finance", "Investing", "投資", ["株式", "stocks", "資産運用"]],
  ["personal-finance", "finance", "Personal finance", "家計・個人の金融", ["家計", "節約", "確定申告", "税金", "tax", "帳簿", "budget"]],
  ["crypto", "finance", "Crypto", "暗号資産", ["bitcoin", "ビットコイン", "blockchain", "ブロックチェーン", "仮想通貨"]],
  ["domestic-politics", "politics-society", "Politics & policy by country", "各国の政治・政策", ["domestic politics", "国内政治", "選挙", "election", "国会"]],
  ["defense", "politics-society", "Security & defense", "安全保障・防衛", ["安全保障", "防衛", "軍事", "defense", "defence", "military", "national security"], ["world-news"]],
  ["law", "politics-society", "Law", "法律", ["法", "legal", "裁判"]],
  ["social-issues", "politics-society", "Social issues & human rights", "社会問題・人権", ["社会問題", "人権", "social issues", "human rights", "貧困", "poverty", "格差", "inequality", "ジェンダー", "gender equality"], ["law"]],
  ["literature", "culture-humanities", "Books & literature", "本・文学", ["literature", "文学", "poetry", "詩", "小説", "fiction", "books & reading", "本・読書", "読書", "本", "books", "reading", "書評", "読書ノート"], ["education"]],
  ["history", "culture-humanities", "History", "歴史", ["歴史学"]],
  ["philosophy", "culture-humanities", "Philosophy", "哲学", ["倫理", "ethics", "思想", "古典"]],
  ["linguistics", "culture-humanities", "Linguistics", "言語学", ["linguistics", "語源", "etymology", "文法", "grammar"], ["language-learning"]],
  ["religion", "culture-humanities", "Religion & spirituality", "宗教・精神文化", ["religion", "spirituality", "宗教", "astrology", "占い"], ["philosophy"]],
  ["painting-sculpture", "fine-art", "Painting", "絵画", ["painting", "paintings", "日本画", "油絵", "oil painting"], ["sculpture"]],
  ["sculpture", "fine-art", "Sculpture", "彫刻", ["sculptor", "彫刻家", "彫像"], ["painting-sculpture"]],
  ["contemporary-art", "fine-art", "Contemporary art", "現代美術", ["現代アート", "modern art", "コンテンポラリーアート", "インスタレーション"]],
  ["art-history", "fine-art", "Art history", "美術史", ["印象派", "impressionism", "浮世絵", "ukiyo-e", "ルネサンス"], ["history"]],
  ["museums", "fine-art", "Museums", "美術館", ["博物館", "展覧会", "art museum", "museum", "exhibition", "exhibitions"], ["history"]],
  ["illustration", "fine-art", "Illustration", "イラスト", ["drawing", "絵"], ["design-art"]],
  ["ui-ux", "design-art", "UI/UX", "UI・UX", ["UX", "UI", "user experience", "ユーザー体験", "インターフェース"], ["web-dev"]],
  ["typography", "design-art", "Typography", "タイポグラフィ", ["フォント", "font", "書体"]],
  ["architecture", "design-art", "Architecture", "建築", ["建築デザイン"]],
  ["pop-music", "music", "Pop music", "ポップ・ミュージック", ["ポップス", "ポップミュージック", "pop", "pop songs", "洋楽"]],
  ["rock", "music", "Rock music", "ロック", ["rock", "ロックバンド", "ロックフェス", "ロックミュージック", "rock band"]],
  ["indie-alternative", "music", "Indie rock", "インディーロック", ["indie music", "indie pop", "インディーポップ", "インディーズ", "alternative rock", "alternative music", "オルタナティブロック", "オルタナ"], ["rock", "pop-music"]],
  ["hard-rock", "music", "Hard rock", "ハードロック", ["classic rock", "クラシックロック", "ハードロックバンド", "hard rock band"], ["rock", "metal-punk"]],
  ["metal-punk", "music", "Heavy metal", "ヘビーメタル", ["metal", "メタル", "ヘヴィメタル", "death metal", "デスメタル", "ラウドロック"], ["rock", "punk"]],
  ["punk", "music", "Punk rock", "パンク", ["punk", "パンクロック", "hardcore punk"], ["rock", "metal-punk"]],
  ["k-pop", "music", "K-pop", "K-pop", ["Kポップ", "K-popアイドル", "韓国アイドル", "BTS", "BLACKPINK"], ["pop-music"]],
  // 中国の音楽と日本の音楽は、それぞれジャンルを問わず一つにまとめる
  ["chinese-music", "music", "Chinese music", "中国の音楽", ["中国音楽", "C-pop", "Mandopop", "Cantopop", "华语音乐", "華語音樂", "华语流行", "華語流行", "中国ヒップホップ", "二胡"]],
  ["japanese-music", "music", "Japanese music", "日本の音楽", ["邦楽", "J-pop", "Jポップ", "J-rock", "邦楽ロック", "日本語ラップ", "ジャパメタ", "ボカロ", "ボーカロイド", "Vocaloid", "シティポップ", "city pop", "ヴィジュアル系", "演歌", "和楽器"]],
  ["hip-hop-rnb", "music", "Hip-hop & R&B", "HIPHOP/R&B", ["hip hop", "hip-hop", "ヒップホップ", "rap", "ラップ", "rapper", "rappers", "ラッパー", "rap music", "R&B", "RnB", "soul music", "ソウルミュージック", "neo soul", "ネオソウル"]],
  ["funk", "music", "Funk", "ファンク", ["funk music", "ファンクミュージック"], ["hip-hop-rnb", "disco"]],
  ["disco", "music", "Disco", "ディスコ", ["disco music", "ディスコミュージック"], ["funk", "house"]],
  ["gospel", "music", "Gospel", "ゴスペル", ["gospel music", "Christian music", "worship music"]],
  ["electronic-music", "music", "Electronic music", "電子音楽", ["EDM", "クラブミュージック", "club music"]],
  ["house", "music", "House music", "ハウスミュージック", ["deep house", "ディープハウス"], ["electronic-music", "techno"]],
  ["tech-house", "music", "Tech house", "テックハウス", ["tech-house", "techhouse", "テック・ハウス", "テック ハウス"], ["house", "techno", "electronic-music"]],
  ["techno", "music", "Techno", "テクノ", ["テクノミュージック", "techno music"], ["electronic-music", "house"]],
  ["drum-and-bass", "music", "Drum and bass", "ドラムンベース", ["drum & bass", "drum n bass", "jungle music"], ["electronic-music", "dubstep"]],
  ["dubstep", "music", "Dubstep", "ダブステップ", [], ["electronic-music", "drum-and-bass"]],
  ["ambient", "music", "Ambient music", "アンビエント", ["ambient", "new age music", "ニューエイジ音楽"], ["electronic-music"]],
  ["jazz", "music", "Jazz", "ジャズ", ["jazz music"], ["blues"]],
  ["blues", "music", "Blues", "ブルース", ["blues music", "ブルースロック"], ["jazz"]],
  ["classical-music", "music", "Classical music", "クラシック", ["クラシック音楽", "オーケストラ", "orchestra", "交響曲", "symphony", "交響楽団", "歌劇", "室内楽", "chamber music"]],
  ["folk-country", "music", "Country music", "カントリーミュージック", ["bluegrass", "ブルーグラス", "Americana music"], ["folk"]],
  ["folk", "music", "Folk music", "フォークソング", ["folk song", "folk songs", "フォークミュージック"], ["folk-country"]],
  ["latin-music", "music", "Latin music", "ラテン音楽", ["ラテンミュージック", "tango music", "タンゴ"]],
  ["reggaeton", "music", "Reggaeton", "レゲトン", ["reguetón", "música urbana", "perreo"], ["latin-music", "dembow", "dancehall"]],
  ["dembow", "music", "Dembow", "デンボウ", ["dembow dominicano", "Dominican dembow"], ["latin-music", "reggaeton"]],
  ["salsa", "music", "Salsa", "サルサ", ["salsa music", "サルサ音楽"], ["latin-music"]],
  ["bachata", "music", "Bachata", "バチャータ", [], ["latin-music", "dembow"]],
  ["cumbia", "music", "Cumbia", "クンビア", [], ["latin-music", "mexican-music"]],
  ["mexican-music", "music", "Mexican music", "メキシコの音楽", ["música mexicana", "regional mexicano", "corridos", "corridos tumbados", "コリード", "mariachi", "マリアッチ"], ["latin-music"]],
  ["brazilian-music", "music", "Brazilian music", "ブラジルの音楽", ["samba", "サンバ", "bossa nova", "ボサノヴァ", "ボサノバ", "MPB", "sertanejo", "pagode", "forró"], ["latin-music", "baile-funk"]],
  ["baile-funk", "music", "Baile funk", "バイリファンキ", ["バイレファンキ", "funk carioca", "funk brasileiro", "Brazilian funk", "ブラジリアンファンク"], ["brazilian-music"]],
  ["reggae", "music", "Reggae", "レゲエ", ["roots reggae", "dub reggae", "ska music", "スカミュージック"], ["dancehall"]],
  ["dancehall", "music", "Dancehall", "ダンスホール", ["dancehall reggae", "ダンスホールレゲエ"], ["reggae"]],
  ["soca", "music", "Soca", "ソカ", ["soca music", "calypso music", "カリプソ音楽"], ["dancehall"]],
  ["afrobeats", "music", "Afrobeats", "アフロビーツ", ["afrobeat", "アフロビート", "afropop", "アフロポップ", "highlife", "ハイライフ音楽", "alté"], ["amapiano"]],
  ["amapiano", "music", "Amapiano", "アマピアノ", [], ["afro-house", "afrobeats"]],
  ["afro-house", "music", "Afro house", "アフロハウス", ["gqom", "kwaito", "kuduro", "クドゥーロ"], ["amapiano", "house"]],
  ["indian-music", "music", "Indian music", "インドの音楽", ["インド音楽", "Bollywood music", "ボリウッド音楽", "Carnatic", "Hindustani music", "Punjabi music"]],
  ["arabic-music", "music", "Arabic music", "アラブの音楽", ["アラブ音楽", "Arab music", "Arabic pop"]],
  ["turkish-music", "music", "Turkish music", "トルコの音楽", ["トルコ音楽", "Turkish pop", "Anatolian rock"]],
  ["world-music", "music", "World music", "ワールドミュージック", ["民族音楽", "伝統音楽", "traditional music"]],
  ["soundtracks", "music", "Soundtracks", "サウンドトラック", ["soundtrack", "サントラ", "映画音楽", "ゲーム音楽", "film score", "劇伴"], ["film", "video-games"]],
  ["music-production", "music", "Music production", "音楽制作", ["DTM", "作曲", "synthesizer", "シンセサイザー"], ["instruments"]],
  ["instruments", "music", "Musical instruments", "楽器", ["musical instrument", "ギタリスト", "guitarist", "bassist", "ベーシスト"], ["music-production"]],
  ["dance", "entertainment", "Dance", "ダンス", ["dance", "dancer", "dancers", "ダンサー", "ballet", "バレエ", "choreography", "choreographer", "振付", "street dance", "ストリートダンス", "breakdance", "breakdancing", "ブレイキン", "ブレイクダンス", "社交ダンス", "ballroom dance", "コンテンポラリーダンス", "contemporary dance", "ダンスバトル"]],
  ["film", "entertainment", "Film", "映画", ["movies", "cinema"]],
  ["anime-manga", "entertainment", "Anime & manga", "アニメ・漫画", ["アニメ", "マンガ", "漫画", "anime", "manga"]],
  ["tv", "entertainment", "TV & streaming", "テレビ・配信", ["ドラマ", "drama", "streaming", "配信"]],
  ["video-games", "games", "Video games", "ビデオゲーム", ["コンソール", "PC games", "Nintendo", "PlayStation"]],
  ["board-games", "games", "Board games", "ボードゲーム", ["boardgame", "テーブルゲーム", "ボドゲ"]],
  ["esports", "games", "Esports", "eスポーツ", ["e-sports", "competitive gaming", "League of Legends", "Valorant"], ["sports", "video-games"]],
  ["football", "sports", "Football", "サッカー", ["soccer"]],
  ["baseball", "sports", "Baseball", "野球", ["MLB", "プロ野球"]],
  ["american-football", "sports", "American football", "アメリカンフットボール", ["NFL", "アメフト", "Super Bowl", "スーパーボウル"]],
  ["cricket", "sports", "Cricket", "クリケット", ["IPL"]],
  ["basketball", "sports", "Basketball", "バスケットボール", ["NBA", "バスケ"]],
  ["motorsport", "sports", "Motorsport", "モータースポーツ", ["F1", "Formula 1", "MotoGP", "IndyCar", "WRC", "モータースポーツ", "レース"]],
  ["tennis", "sports", "Tennis", "テニス", ["ATP", "WTA", "Wimbledon", "ウィンブルドン", "全豪オープン", "全仏オープン", "全米オープン", "Grand Slam"]],
  ["golf", "sports", "Golf", "ゴルフ", ["PGA", "LPGA", "PGA Tour"]],
  ["rugby", "sports", "Rugby", "ラグビー", ["rugby union", "rugby league", "Six Nations"]],
  ["combat-sports", "sports", "Combat sports", "格闘技", ["boxing", "ボクシング", "MMA", "UFC", "柔道", "judo", "相撲", "sumo", "wrestling", "レスリング"]],
  ["volleyball", "sports", "Volleyball", "バレーボール", ["バレー部", "beach volleyball", "ビーチバレー", "ネーションズリーグ"]],
  ["athletics", "sports", "Track and field", "陸上競技", ["athletics", "陸上", "マラソン", "marathon", "駅伝", "箱根駅伝", "World Athletics", "世界陸上", "ダイヤモンドリーグ"], ["fitness"]],
  ["swimming", "sports", "Swimming", "水泳", ["競泳", "swimmer", "swimmers", "世界水泳", "アーティスティックスイミング"]],
  ["cycling", "sports", "Cycle racing", "自転車競技", ["自転車レース", "ロードレース", "Tour de France", "ツール・ド・フランス", "Giro d'Italia", "ジロ・デ・イタリア", "シクロクロス", "cyclocross", "cyclo-cross", "pro cycling"], ["bicycles"]],
  ["badminton", "sports", "Badminton", "バドミントン", ["BWF", "shuttlecock"]],
  ["table-tennis", "sports", "Table tennis", "卓球", ["ping pong", "ピンポン", "WTT", "ITTF"]],
  ["handball", "sports", "Handball", "ハンドボール", ["EHF"]],
  ["gymnastics", "sports", "Gymnastics", "体操", ["gymnast", "gymnasts", "体操競技", "新体操", "トランポリン"]],
  ["skiing", "sports", "Skiing", "スキー", ["skier", "skiers", "スキー場", "スキーヤー", "アルペンスキー", "スキージャンプ", "クロスカントリースキー", "ゲレンデ", "alpine skiing", "ski jumping", "ski resort"], ["snowboarding", "outdoors"]],
  ["snowboarding", "sports", "Snowboarding", "スノーボード", ["snowboard", "snowboarder", "スノボ", "ハーフパイプ"], ["skiing"]],
  ["figure-skating", "sports", "Figure skating", "フィギュアスケート", ["figure skater", "figure skaters", "アイスダンス", "ice dance"]],
  ["ice-hockey", "sports", "Ice hockey", "アイスホッケー", ["NHL", "Stanley Cup", "スタンレーカップ"]],
  ["surfing", "sports", "Surfing", "サーフィン", ["surfer", "surfers", "サーファー", "World Surf League", "WSL"]],
  ["skateboarding", "sports", "Skateboarding", "スケートボード", ["skateboard", "skateboarder", "スケボー"], ["snowboarding"]],
  ["climbing", "sports", "Climbing", "クライミング", ["climbers", "rock climbing", "bouldering", "ボルダリング", "スポーツクライミング", "フリークライミング"], ["outdoors"]],
  ["kabaddi", "sports", "Kabaddi", "カバディ", ["Pro Kabaddi", "PKL"]],
  ["food-cooking", "lifestyle", "Food & cooking", "料理・食", ["料理", "レシピ", "recipe", "cooking", "food", "グルメ"]],
  ["home", "lifestyle", "Home", "住まい", ["インテリア", "interior", "家事"]],
  ["parenting", "lifestyle", "Parenting", "子育て", ["育児", "家族"]],
  ["pets", "lifestyle", "Pets & animals", "ペット・動物", ["pets", "ペット", "動物", "dogs", "cats", "愛犬", "愛猫"], ["nature"]],
  ["productivity", "lifestyle", "Productivity", "仕事術・生産性", ["生産性", "仕事術", "PKM", "ノート術", "note-taking", "Obsidian", "習慣", "habits", "集中"], ["education"]],
  ["cars", "lifestyle", "Cars & mobility", "自動車・モビリティ", ["cars", "automotive", "EV", "電気自動車", "車", "クルマ"], ["technology", "energy"]],
  ["bicycles", "lifestyle", "Bicycles", "自転車", ["bicycle", "クロスバイク", "ロードバイク", "電動アシスト自転車", "サイクリング", "自転車通勤", "マウンテンバイク", "mountain bike", "e-bike", "e-bikes", "bike lane", "bike lanes", "cycling"], ["cycling"]],
  ["motorcycles", "lifestyle", "Motorcycles", "バイク", ["motorcycle", "motorbike", "motorbikes", "オートバイ", "二輪車", "原付", "Harley-Davidson", "ハーレーダビッドソン"], ["cars", "motorsport"]],
  ["fashion-beauty", "lifestyle", "Fashion", "ファッション", ["ストリートウェア", "streetwear", "haute couture", "オートクチュール", "Modewelt"], ["beauty", "watches"]],
  ["beauty", "lifestyle", "Beauty", "美容", ["コスメ", "スキンケア", "化粧品", "skincare", "makeup", "cosmetics"], ["fashion-beauty"]],
  ["watches", "lifestyle", "Watches", "腕時計", ["wristwatch", "wristwatches", "watchmaking", "watchmaker", "高級時計", "機械式時計", "Rolex", "ロレックス"], ["fashion-beauty"]],
  ["travel", "travel-regional", "Travel", "旅行", ["trip", "観光", "旅"]],
  ["outdoors", "travel-regional", "Outdoors & hiking", "アウトドア・登山", ["outdoors", "アウトドア", "登山", "hiking", "mountaineering", "キャンプ", "camping", "トレッキング", "trekking"], ["nature", "fitness"]],
  ["learning", "education", "Learning", "学び方", ["勉強法", "study", "記憶", "memory"]],
  ["edtech", "education", "EdTech", "教育テック", ["eラーニング", "e-learning"]],
  ["schools", "education", "Schools & teaching", "学校・教育現場", ["school", "teachers", "学校", "教員", "教師"]],
  ["higher-ed", "education", "Universities & study abroad", "大学・留学", ["university", "college", "study abroad", "大学", "留学"]],
  ["language-learning", "education", "Language learning", "語学学習", ["語学", "英語学習", "foreign languages", "外国語", "英会話"], ["learning"]],
  ["diy-electronics", "hobbies-making", "DIY electronics", "電子工作", ["Arduino", "Raspberry Pi", "ラズパイ", "maker"]],
  ["gardening", "hobbies-making", "Gardening", "園芸", ["ガーデニング", "家庭菜園", "gardens"], ["nature", "home"]],
  ["photography", "hobbies-making", "Photography", "写真", ["カメラ", "camera"]],
  ["crafts", "hobbies-making", "Crafts", "手芸・クラフト", ["手芸", "craft", "工作"]],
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

/**
 * ほかの意味でもよく使う表記（「ブロックチェーン」の「ロック」、「地質の rock」、タイヤの「パンク」、野球の「クラシック」など）。
 * タグがこの表記そのものなら話題として読むが、記事の見出しや、ほかの言葉の一部からは拾わない
 */
export const VAGUE_TERMS: ReadonlySet<string> = new Set([
  "pop", "rock", "ロック", "metal", "メタル", "punk", "パンク", "rap", "ラップ", "funk", "ファンク", "techno", "テクノ", "blues", "ブルース",
  // 「ガイダンス」の「ダンス」、Discord の「ディスコ」、料理の salsa、ファイル共有の Samba
  "ダンス", "disco", "ディスコ", "salsa", "サルサ", "samba", "サンバ", "soca", "ソカ", "ambient", "アンビエント",
  // 「ウイスキー」「スキーマ」の「スキー」、「株価が climbing」、「sci-fi」
  "スキー", "스키", "स्की", "sci", "climbing", "marathon", "athletics",
  // 「ロードバイク」の「バイク」、「She watches」、「dark mode」、「beauty of math」
  // 「自動化」はソフトウェアの話にも、AR は州の略号に、MR は敬称に、composites は別の意味にも使う
  "automation", "オートメーション", "自動化", "自动化", "자동화", "AR", "MR", "CAD", "組込み", "組み込み", "composites", "automatización", "automação", "automatisation", "automazione", "Automatisierung", "otomasi", "الأتمتة", "स्वचालन", "manufacturing", "製造業",
  "バイク", "watches", "mode", "beauty", "belleza", "beleza", "beauté", "bellezza", "الجمال", "सौंदर्य", "surf", "skate", "PKL", "folk", "조각",
  // 「youtuber」だけのタグや、ニュースの司会者（主播）を、配信者と読まないように
  "gaming YouTuber", "主播",
  "クラシック", "DTM", "art", "アート", "arte", "Kunst", "कला", "Sanat", "Seni", "洋楽", "록", "팝", "힙합", "Pop", "Rock", "Clásica", "Klassik",
].map(normalizeTerm));

/** 名前の一部だけのタグ（「ライブ」「live」「バーチャル」「YouTuber」）を、その名前の話題とは読まない表記 */
export const NAME_TERMS: ReadonlySet<string> = new Set(["ホロライブ", "hololive", "にじさんじ", "NIJISANJI", "ぶいすぽ", "VSPO", "バーチャルYouTuber", "バーチャルユーチューバー", "Virtual YouTuber", "虛擬YouTuber"].map(normalizeTerm));

/** 分野のうち、範囲がはっきりしていて、言葉から読み取ってよいもの（streamer は「配信」など、ほかの意味の語と重なるので入れない） */
const NARROW_FIELDS = new Set(["fine-art", "music", "vtuber"]);

/** 記事の見出しやノートの言葉から読み取ってよい、範囲の狭い話題か。「科学」のような広い分野は、フィードの分類だけで決める */
export function isNarrow(id: string): boolean {
  return !!CONCEPTS.get(id)?.broader || NARROW_FIELDS.has(id);
}

/** なくした話題 → まとめた先の話題。利用者の設定に残っている古い id を読み替える */
export const MERGED_CONCEPTS: Readonly<Record<string, string>> = { sleep: "mental-health", "books-reading": "literature" };

/** 記事の列を決めるとき、並びの先頭のタグより優先する話題 */
const LEADING = ["general-news", "defense"];

/**
 * フィードの主な話題。ふつうは先頭のタグ。0.37 で足した話題は、それを知らない前の版でも列の名前が崩れないように、
 * カタログでは前からある話題の後ろに書いてある。そのうち分野が変わるものだけ、ここで先に見る
 */
export function mainTopic(tags: readonly string[]): string {
  return LEADING.find((t) => tags.includes(t)) ?? tags[0] ?? "";
}

/**
 * 0.38 で分野になった話題は、前の版のために、カタログでは前の分野も先に書いてある（["design-art", "fine-art", …]）。
 * この版では前の分野を外して読む（美術のフィードを、デザインのフィードとして数えたり薦めたりしないように）
 */
export function currentTags(tags: string[]): string[] {
  return tags.includes("fine-art") ? tags.filter((t) => t !== "design-art") : tags;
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
