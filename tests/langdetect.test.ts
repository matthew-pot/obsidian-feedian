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
