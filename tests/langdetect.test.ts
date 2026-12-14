import { describe, expect, it } from "vitest";
import { detectLanguage } from "../src/langdetect";

describe("language detection", () => {
  it.each([
    ["en", "The new model is trained on a large dataset and it shows that the results are better for most of the tasks."],
    ["ja", "新しいモデルは大量のデータで学習され、多くの課題で結果が良くなったことが示された。"],
    ["ko", "새로운 모델은 대량의 데이터로 학습되었으며 대부분의 과제에서 결과가 좋아졌다."],
    ["zh-Hans", "这个新模型在大量数据上进行训练，结果显示大多数问题的表现都更好了。"],
    ["zh-Hant", "這個新模型在大量資料上進行訓練，結果顯示大多數問題的表現都更好了。"],
    ["es", "El nuevo modelo se entrena con una gran cantidad de datos y los resultados son mejores para la mayoría de las tareas."],
    ["pt-BR", "O novo modelo é treinado com uma grande quantidade de dados e os resultados são melhores para a maioria das tarefas, não só uma."],
    ["fr", "Le nouveau modèle est entraîné sur un grand jeu de données et les résultats sont meilleurs pour la plupart des tâches."],
    ["de", "Das neue Modell wird mit einer großen Datenmenge trainiert und die Ergebnisse sind für die meisten Aufgaben auch nicht schlechter."],
    ["it", "Il nuovo modello è addestrato su una grande quantità di dati e i risultati sono migliori per la maggior parte dei compiti, anche per gli altri."],
    ["id", "Model baru ini dilatih dengan data yang sangat besar dan hasilnya lebih baik untuk sebagian besar tugas dalam penelitian ini."],
    ["ar", "تم تدريب النموذج الجديد على كمية كبيرة من البيانات وأظهرت النتائج تحسنا في معظم المهام."],
    ["hi", "नए मॉडल को बड़ी मात्रा में डेटा पर प्रशिक्षित किया गया और अधिकांश कार्यों में परिणाम बेहतर रहे।"],
  ])("%s", (lang, text) => expect(detectLanguage(text)).toBe(lang));
  it("returns nothing when unsure", () => {
    expect(detectLanguage("GPT-5")).toBe("");
    expect(detectLanguage("Apple iPhone Pro Max")).toBe("");
  });
});

describe("languages added in 0.21.0", () => {
  const cases: [string, string][] = [
    ["ru", "Президент заявил, что правительство примет новые меры для поддержки экономики в следующем году."],
    ["tr", "Merkez Bankası bu yıl faiz oranlarını değiştirmedi ve enflasyon için daha çok önlem alacağını açıkladı."],
    ["vi", "Chính phủ đã công bố kế hoạch mới cho người dân và các doanh nghiệp trong năm tới để phát triển kinh tế."],
    ["fil", "Ayon sa ulat, hindi pa rin naibabalik ang kuryente sa mga bayan na tinamaan ng bagyo at naghihintay ang mga residente."],
    ["sw", "Serikali ya Kenya imesema kwamba itaongeza bajeti ya elimu katika mwaka ujao wa fedha kwa ajili ya shule za msingi."],
    ["th", "รัฐบาลประกาศมาตรการใหม่เพื่อช่วยเหลือประชาชนที่ได้รับผลกระทบจากน้ำท่วมในภาคเหนือ"],
    ["bn", "সরকার আগামী বছরের বাজেটে শিক্ষা খাতে বরাদ্দ বাড়ানোর ঘোষণা দিয়েছে বলে জানা গেছে।"],
    ["ta", "தமிழ்நாடு அரசு புதிய கல்வித் திட்டத்தை இன்று அறிவித்தது என்று செய்திகள் தெரிவிக்கின்றன."],
    ["te", "రాష్ట్ర ప్రభుత్వం కొత్త విద్యా విధానాన్ని ఈరోజు ప్రకటించింది అని వార్తలు చెబుతున్నాయి."],
    ["fa", "دولت ایران اعلام کرد که برنامه‌های جدیدی برای کاهش تورم و کمک به کشاورزان در نظر گرفته است."],
    ["ur", "حکومت پاکستان نے اعلان کیا ہے کہ اگلے سال تعلیم کے بجٹ میں اضافہ کیا جائے گا اور نئے اسکول بنائے جائیں گے۔"],
    ["ar", "أعلنت الحكومة أنها ستتخذ إجراءات جديدة لدعم الاقتصاد في العام المقبل وتحسين الخدمات العامة."],
    ["mr", "राज्य सरकारने नवीन शैक्षणिक धोरण जाहीर केले आहे आणि त्या मध्ये अनेक बदल आहेत."],
    ["hi", "सरकार ने कहा है कि अगले साल शिक्षा के बजट में बढ़ोतरी की जाएगी और नए स्कूल खोले जाएंगे।"],
  ];
  for (const [lang, text] of cases) it(lang, () => expect(detectLanguage(text)).toBe(lang));
});
