<h1 align="center">Feedian</h1>

<p align="center">Ein Feedreader für Obsidian, der Artikel als Karten zeigt, sie als Notizen aufbewahrt und mit dem verbindet, was du schon weißt.</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ko.md">한국어</a> · <a href="README.es-419.md">Español (Latinoamérica)</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · Deutsch · <a href="README.fr.md">Français</a></p>

<p align="center"><img src="assets/feedian-demo.gif" alt="Feedian: Mit der Maus über eine Karte fahren zeigt den vollen Titel und die Zusammenfassung, ein Klick öffnet den Volltext mit verwandten Notizen aus deinem Vault" width="960"></p>

## Was Feedian kann

- **Karten in Spalten.** Artikel aus deinen Feeds erscheinen als Karten mit Vorschaubild, nach Themen in Spalten sortiert. Es werden so viele Spalten gezeigt, wie in die Breite passen; mit einem Schieberegler erreichst du die übrigen. Du kannst eine Spalte vergrößern, sodass ihre Karten die ganze Ansicht füllen, oder zu kompakten Karten wechseln, die ein kleines Vorschaubild, den Titel, die Quelle und das Datum zeigen.
- **Eigene Spalten.** Neben den 23 Fachgebieten kannst du Spalten für mehr als 100 engere Themen (Recht, Tennis, Ernährung, Sprachenlernen, Formel 1 …), für Videos oder für ein eigenes Wort hinzufügen. Passende Artikel kommen in die erste dieser Spalten; eine leere Spalte bietet an, Feeds dafür zu suchen.
- **Lesen in Obsidian.** Ein Artikel öffnet sich in einem Pop-up mit dem Volltext, auch wenn der Feed nur eine Zusammenfassung enthält. Die Tasten sind die von Feedly und Inoreader: <kbd>O</kbd> oder <kbd>Enter</kbd> öffnet und schließt, <kbd>J</kbd>/<kbd>K</kbd> wechselt zum nächsten und vorherigen Artikel, <kbd>V</kbd> öffnet die Originalseite, <kbd>S</kbd> speichert, <kbd>M</kbd> markiert als gelesen, <kbd>T</kbd> übersetzt. Jede Aktion ist auch ein Befehl, du kannst ihr also ein eigenes Tastenkürzel geben (Einstellungen → **Befehle und Tastenkürzel**).
- **Fast alle Tastenkürzel von Feedly.** Bis auf die Ausnahmen unten funktionieren alle Tasten aus Feedlys Liste der Tastenkürzel im Reader: <kbd>⌘K</kbd>/<kbd>Strg+K</kbd> springt per Name zu einer Spalte oder einem Feed, <kbd>G</kbd> und dann <kbd>T</kbd>, <kbd>A</kbd>, <kbd>L</kbd>, <kbd>O</kbd> oder <kbd>P</kbd> führen zum Anfang, zu allen Artikeln, zu gespeicherten Artikeln, zu den Abonnements oder zu den Einstellungen, <kbd>Umschalt+J</kbd>/<kbd>Umschalt+K</kbd> zur nächsten oder vorherigen Spalte bzw. zum Feed, <kbd>N</kbd>/<kbd>P</kbd> bewegen die Auswahl, <kbd>R</kbd> aktualisiert, <kbd>Umschalt+A</kbd> markiert alles als gelesen, <kbd>X</kbd> markiert als gelesen und blendet aus (beides lässt sich rückgängig machen), und <kbd>?</kbd> zeigt alle Tasten. Die Ausnahmen: <kbd>[</kbd> verschiebt die Spalten statt der Seitenleiste, <kbd>T</kbd> übersetzt, statt auf einem Board zu speichern, und Feedlys Index (<kbd>G</kbd> <kbd>I</kbd>), Buffer (<kbd>B</kbd>) und Evernote (<kbd>C</kbd>) gibt es nicht.
- **Oder in einer Spalte lesen, ohne Unterbrechung.** Der Knopf oben wechselt zu einer Spalte mit ganzen Artikeln, einer nach dem anderen, wie bei Reddit: Die nächsten werden geladen, wenn du dich dem Ende näherst, so liest du ohne Pause von Artikel zu Artikel (wie mit der Erweiterung AutoPagerize). <kbd>↑</kbd>/<kbd>↓</kbd> blättern, <kbd>J</kbd>/<kbd>K</kbd> springen zum nächsten oder vorherigen Artikel, und der Artikel, den du liest, wird als gelesen markiert. Ein Schalter, der nur in dieser Ansicht erscheint, wählt **Alle Feeds** (alle Spalten gemischt) oder **Nach Spalte**. <kbd>←</kbd>/<kbd>→</kbd> wechseln die Spalte, und über die erste oder letzte Spalte hinaus geht es zu **Alle Feeds**. Ist das Fenster breit genug, bleiben **KI fragen** und die verwandten Notizen neben dem Text stehen und folgen dem Artikel, den du gerade liest.
  <br><img src="assets/feedian-stream.gif" alt="Feedian in einer Spalte: Beim Scrollen folgt Artikel auf Artikel, J/K springt zwischen Artikeln, die Pfeile an der Seite wechseln die Spalte" width="800">
- **Artikel sind Notizen.** Jeder Artikel ist eine Markdown-Notiz im Ordner `Feedian`, die du verlinken, durchsuchen und bearbeiten kannst. Ist die Obergrenze erreicht, werden alte Artikel entfernt, außer denen, die du gespeichert hast oder auf die deine Notizen verlinken.
- **Verwandte Notizen aus deinem Vault.** Neben jedem Artikel zeigt Feedian die Notizen aus deinem Vault, die ihm am nächsten sind, eine Notiz aus einem anderen Teil deines Vaults, die sich mit ihm verbinden lässt, und ähnliche Artikel, jeweils mit dem Grund für die Auswahl.
- **Nach deinen Interessen oder nach Eingang sortiert.** Wähle die neuesten zuerst, oder lass Feedian die Artikel nach vorn stellen, die deinen Interessen-Tags, deinen letzten Notizen und dem bisher Gelesenen am nächsten sind. Es lernt daraus, was du öffnest, zu Ende liest, speicherst und sofort wieder schließt. Alles, was es lernt, bleibt auf deinem Gerät.
- **Ein Katalog in 26 Sprachen.** Gib Interessen-Tags in einer beliebigen Sprache ein (`machine learning`, `機械学習`, `Spiele` …), und Feedian abonniert passende Feeds aus einem geprüften Katalog, in den Sprachen, die du liest. Wähle dein Land und weitere, die dich interessieren, denn die Interessen unterscheiden sich von Land zu Land, selbst bei gleicher Sprache: Politik, Sport und Wirtschaft in den USA, Großbritannien und Indien sind nicht dasselbe. Sprachen, Länder und Tags funktionieren alle gleich: Ordne sie durch Ziehen nach Priorität, und was oben steht, kommt zuerst (bei zwei Sprachen standardmäßig 67 % und 33 %; wie stark die erste bevorzugt wird, stellst du mit einem Schieberegler ein).
- **Feeds im Web finden, einfach per Frage.** Wenn der Katalog nichts Passendes hat, beschreibe es in der Suche mit eigenen Worten (`japanische Hausmannskost`, `technische Analyse Formel 1`) und wähle **Im Web suchen**. Eine KI (Claude Code, Codex oder ein beliebiges Modell über ein API-Gateway) sucht Websites und YouTube-Kanäle in deinen Sprachen und Ländern; Feedian prüft dann jeden Treffer selbst und zeigt nur die mit einem funktionierenden, aktuellen Feed. Das geht mit Claude Code oder Codex auf dem Desktop oder auf jedem Gerät mit einem API-Gateway.
- **Einfach eingeben, was du verfolgen möchtest.** Hat der Katalog nichts Passendes, gib in der Suche den Namen einer Website oder ein Thema ein und drücke <kbd>Enter</kbd>. Feedian wählt die passendste Website aus, bei Namen mit Google News, sonst mit der oben genannten KI, und abonniert ihren Feed (bei einem Thema bis zu drei Websites); hat sie keinen, verfolgt Feedian ihre Neuigkeiten. Passt keine Website, abonniert es Nachrichten zu deinen Suchwörtern. Du kannst das sofort rückgängig machen oder eine andere gefundene Website wählen.
- **Link einfügen und abonnieren.** Füge eine beliebige Webadresse in den Reader ein (<kbd>⌘</kbd>/<kbd>Strg</kbd>+<kbd>V</kbd>): einen Feed, eine Website oder nur einen ihrer Artikel. Feedian findet den Feed der Website und abonniert ihn, ohne dass du etwas öffnen musst. Der Befehl **Adresse aus der Zwischenablage abonnieren** macht dasselbe von überall aus und kann ein Tastenkürzel bekommen.
- **Websites ohne Feed folgen.** Füge die Adresse einer Website ohne RSS-Feed hinzu, und Feedian holt ihre Neuigkeiten trotzdem als Artikel: aus neuen Seiten in der Sitemap oder aus neuen Artikellinks auf der Seite. Lehnt eine Website automatische Zugriffe ab, umgeht Feedian das nicht, sondern folgt ihren neuen Artikeln über Suchen in Google News und Bing News (nur manche haben eine Zusammenfassung, und den Volltext liest du auf der Website).
- **Timelines und Listen von X, mit deinen eigenen API-Schlüsseln.** Abonniere deine Start-Timeline auf X, eine beliebige Liste oder die Beiträge eines beliebigen Kontos. Trage unter Einstellungen → **X** die vier Schlüssel deiner eigenen X-Entwickler-App ein und füge dann eine x.com-Adresse in die Suche ein oder gib `@name` ein. Feedian prüft X standardmäßig jede Minute und liest nur Beiträge, die neuer als der letzte sind; häufiges Prüfen erhöht daher kaum, was X deinem Entwicklerkonto berechnet (Ende 2026 etwa 0,005 US-Dollar pro Beitrag, 0,005 US-Dollar pro Bild oder Video und 0,01 US-Dollar pro Autor). Eine Timeline mit vielen Beiträgen kann trotzdem mehrere zehn Dollar im Monat kosten; lege deshalb in der X Developer Console ein Ausgabenlimit fest. Listen werden höchstens alle 5 Minuten geprüft. Auch Feedian liest X für den Rest des Monats nicht mehr, sobald die eigene Schätzung 50 US-Dollar erreicht; dieses Limit kannst du ändern.
- **Abos exportieren und importieren.** Speichere deine Abos als JSON, CSV oder OPML und füge Abos aus einer solchen Datei hinzu, um sie in einen anderen Vault oder zwischen Feedian und anderen Feedreadern zu übertragen (Feedly, Inoreader, NetNewsWire und die meisten anderen lesen und schreiben OPML).
- **In deiner Sprache.** Die Oberfläche gibt es in 13 Sprachen: Englisch, Japanisch, Koreanisch, Chinesisch (vereinfacht und traditionell), Spanisch, Portugiesisch, Arabisch, Hindi, Indonesisch, Französisch, Deutsch und Italienisch. Datumsangaben richten sich nach deiner Spracheinstellung, Uhrzeiten stehen immer im 24-Stunden-Format.
- **Übersetzung.** Die Sprache jedes Artikels wird an seinem Text erkannt. Artikel in anderen Sprachen erscheinen in deiner Sprache: Titel und Zusammenfassungen werden beim Eintreffen übersetzt, der Volltext beim Öffnen (<kbd>T</kbd> wechselt zum Original). Standardmäßig übersetzt Feedian in die Sprache von Obsidian; ändern kannst du das im Sprachmenü des Pop-ups. Verwende DeepL, Google Cloud Translation oder Proton Translate mit deinem eigenen API-Schlüssel, Claude Code oder Codex auf deinem Computer oder ein beliebiges KI-Modell über ein OpenAI-kompatibles API-Gateway.
- **Originalartikel, direkt auf der Seite übersetzt.** Stelle **Browser für Originalartikel** auf **Interner Browser**, und Originale öffnen sich im Web-Viewer, einer der Obsidian-Erweiterungen (einschalten unter Einstellungen → Obsidian-Erweiterungen). Ist der Artikel in einer anderen Sprache, wird er automatisch direkt auf der Seite übersetzt; Layout, Bilder und Links bleiben erhalten, und beim Scrollen geht die Übersetzung weiter. Feedian fragt nur einmal, vor dem ersten Mal; mit **Originalartikel automatisch übersetzen** schaltest du es jederzeit aus. Eine Schaltfläche im Tab wechselt zwischen Übersetzung und Original und übersetzt auf Druck auch jede andere Seite. Nur auf dem Desktop.

## Installation

Feedian steht noch nicht im Verzeichnis der externen Erweiterungen von Obsidian. Lade `main.js`, `manifest.json` und `styles.css` aus der [neuesten Version](https://github.com/matthew-pot/obsidian-feedian/releases/latest) herunter oder baue sie aus dem Quellcode:

```
git clone https://github.com/matthew-pot/obsidian-feedian.git
cd obsidian-feedian
npm install
npm run build
```

Kopiere `main.js`, `manifest.json` und `styles.css` nach `<your vault>/.obsidian/plugins/feedian/` und schalte Feedian dann unter **Einstellungen → Externe Erweiterungen** ein.

## Erste Schritte

1. Installiere Feedian und aktiviere es.
2. Öffne den Reader über das RSS-Symbol in der Werkzeugleiste oder mit dem Befehl **Feedian: Reader öffnen**.
3. Beim ersten Mal fragt Feedian, welche Sprachen du liest und welchen Ländern und Regionen du folgst. Ändern kannst du das jederzeit über die Schaltfläche mit der Weltkugel oben im Reader. Zu Beginn gibt es vier Spalten (Nachrichten, Technologie, Wissenschaft und Wirtschaft) und daneben eine leere: Klicke darauf, um eine eigene Spalte zu wählen. Für weitere Themen gib im Feld neben der Weltkugel Interessen-Tags ein (mit <kbd>#</kbd> springst du dorthin). Feedian abonniert passende Feeds aus dem Katalog. Weitere Feeds findest du über die Schaltfläche **+** im Reader: Suche nach Thema, Name der Website oder Adresse und abonniere direkt aus den Ergebnissen. Eine Website, die nicht im Katalog steht, fügst du hinzu, indem du ihre Adresse oder die ihres Feeds oder YouTube-Kanals einfügst. Die Schaltfläche mit dem Zahnrad öffnet die Einstellungen von Feedian.

## Übersetzung

| Dienst | Was du brauchst | Hinweise |
|---|---|---|
| DeepL | Einen API-Schlüssel (der kostenlose Tarif genügt) | Der Artikeltext wird an DeepL gesendet |
| Google Cloud Translation | Einen API-Schlüssel | Der Artikeltext wird an Google gesendet |
| [Proton Translate](https://developer.proton.me/translate-api) | Einen Proton-Tarif mit Lumo API, Guthaben und einen API-Schlüssel | Der Artikeltext wird an Proton gesendet. Proton gibt an, nichts zu protokollieren und nicht damit zu trainieren |
| Claude Code (nur Desktop) | [Claude Code](https://claude.com/claude-code), installiert und angemeldet | Nutzt deinen Claude-Tarif. Wähle das Modell (standardmäßig Haiku) und wie viel es nachdenkt (standardmäßig wenig). Claude Code läuft ohne Werkzeuge, MCP-Server und gespeicherte Sitzungen; Text in einem Artikel kann also nur übersetzt, nicht als Anweisung befolgt werden |
| Codex (nur Desktop) | [Codex](https://developers.openai.com/codex), installiert und angemeldet | Nutzt deinen ChatGPT-Tarif oder OpenAI-Schlüssel. Läuft in einer schreibgeschützten Sandbox; deine eigenen Codex-Einstellungen, Regeln, Apps und Plugins sind dabei ausgeschaltet |
| API-Gateway | Die URL des Gateways, einen Modellnamen und, falls nötig, einen Schlüssel | Jeder OpenAI-kompatible Endpunkt: OpenRouter, LiteLLM, Ollama (lokal) und andere. Der Artikeltext wird an das Gateway gesendet |

Dieselbe KI kann auch im Web nach Feeds suchen; welche das tut, wählst du unter **KI für die Websuche**.

Auf dem Desktop wird standardmäßig Claude Code verwendet, wenn es installiert ist. Übersetzungen werden in der Artikelnotiz gespeichert und wiederverwendet.

## Wie Artikel sortiert werden

Die Reihenfolge „Für dich“ verbindet Erkenntnisse aus drei Fachgebieten:

- **Kognitionspsychologie.** Wie stark eine Notiz oder ein Artikel zählt, folgt der Grundaktivierung (base-level activation) aus ACT-R: Je öfter und je kürzlicher du etwas benutzt hast, desto stärker ist es, und mit der Zeit nimmt die Stärke nach einer Potenzfunktion ab. Von dort breitet sich das Interesse auf verwandte Wörter und Begriffe aus (Aktivierungsausbreitung), und Artikel, an denen du mehrmals vorbeigescrollt bist, ohne sie zu öffnen, verblassen (Habituation).
- **Netzwerktheorie.** Artikel, Notizen, Wörter und Begriffe bilden ein Netzwerk. Das Interesse breitet sich darin per personalisiertem PageRank aus, über seltene Wörter stärker als über häufige, und wird durch den Wert geteilt, den ein neutraler Zufallslauf ergäbe. So werden gut vernetzte Artikel nicht allein deshalb bevorzugt.
- **Informationswissenschaft.** Es zählt nur, was du auswählst: Artikel, die du aus einer Liste öffnest, speicherst, bewertest, übersetzt oder im Original öffnest. Die Lesezeit wird nicht verwendet, da sie schnelles Lesen nicht von fehlendem Interesse unterscheiden kann; weiter unten in einer Spalte geöffnete Artikel zählen mehr, um den Positionseffekt auszugleichen; wie wahrscheinlich ein Feed geöffnet wird, wird aus den Artikeln geschätzt, die du wirklich gesehen hast, mit zusätzlichem Spielraum für Feeds, von denen du erst wenig gesehen hast; ähnliche Artikel werden auseinandergehalten (Maximal Marginal Relevance), und jeder sechste Platz geht an einen neuen Artikel außerhalb deiner aktuellen Interessen, damit sich die Auswahl nicht immer weiter verengt.

Die Reihenfolge wird nur neu berechnet, wenn neue Artikel eintreffen oder du die Einstellungen änderst; beim Lesen bewegen sich die Karten also nicht.

## Abos übertragen

Unter Einstellungen → **Abos exportieren und importieren** (oder über die Befehlspalette) speichern **Als JSON exportieren**, **Als CSV exportieren** und **Als OPML exportieren** deine Abos als Datei auf der obersten Ebene deines Vaults: für jeden Feed Adresse, Titel, Website, Sprache, Art (Artikel oder Videos), Spalte und Volltext-Einstellung. **Importieren…** fügt die Abos aus einer JSON-, CSV- oder OPML-Datei hinzu. Feeds, denen du schon folgst, werden übersprungen, neue sofort abgerufen. **Wird eine CSV-Datei in einer Tabellenkalkulation geöffnet, können Zellen als Formeln gelesen werden; exportiere aus Sicherheitsgründen daher als JSON oder OPML. Für deine eigene Sicherung eignet sich JSON: Es behält alles, auch die X-Abos.**

**OPML** ist das Standardformat, um Abos zwischen Feedreadern zu übertragen. In der OPML-Datei von Feedian steht jede Spalte in einem Ordner mit ihrem Namen. Importierst du eine Datei aus einem anderen Reader, wählst du, ob dessen Ordner mit Namen und Reihenfolge als Spalten bleiben oder ob die Feeds nach Feedians Themen eingeordnet werden. Feeds, denen du schon folgst, bleiben in ihren Spalten. X-Abos fehlen in der OPML-Datei, weil andere Reader sie nicht lesen können.

Beim Import werden auch JSON-Listen und CSV-Dateien anderer Reader gelesen: Eine Spalte namens `url`, `xmlUrl` oder `feed` liefert die Adresse (ohne Kopfzeile die erste Spalte), außerdem werden `title`, `category` und `htmlUrl` gelesen. Die CSV-Datei öffnet sich in Excel korrekt, und Werte, die eine Tabellenkalkulation für Formeln halten könnte, sind geschützt.

## Der Katalog

Der Katalog (`catalog/feeds.json`) enthält Feeds, deren Funktion geprüft wurde, mit Sprache und Themen. Jede Woche prüft ein Skript jeden Feed erneut und nimmt Kandidaten auf, die vorher nicht erreichbar waren; Feeds, die nicht mehr aktualisiert werden oder nicht mehr antworten, werden als eingestellt markiert. Jeden Monat sucht Claude nach Sprachen und Themen mit wenigen Feeds und ergänzt gute, nach den Regeln in [`scripts/catalog/REVIEW.md`](scripts/catalog/REVIEW.md). Websites, die automatische Anfragen ablehnen, werden nicht aufgenommen. Staatliche Medien und einige von Hand ausgewählte Medien stehen in einer eigenen Liste (`catalog/search-only.json`): Sie erscheinen bei der Suche, aber Feedian schlägt sie nie vor und abonniert sie nie von sich aus.

## Datenschutz

- Feedian ruft Feeds und Artikelseiten direkt von deinem Gerät aus ab.
- Einmal am Tag lädt Feedian den neuesten Feed-Katalog aus diesem Repository auf GitHub herunter. Mit der Anfrage wird nichts gesendet. Schalte das in den Einstellungen aus, um nur den mitgelieferten Katalog zu verwenden.
- Artikeltext verlässt dein Gerät nur für den Übersetzungsdienst, den du wählst. Das gilt auch für den Text von Seiten, die im Web-Viewer übersetzt werden, nicht aber für den Inhalt von Eingabefeldern.
- Bei einer Website, die automatische Zugriffe ablehnt, sendet Feedian ihre Adresse an Google News und Bing News, um nach neuen Artikeln zu suchen, und an Google, um ihr Symbol abzurufen.
- Wenn Feedian anhand deiner Wörter eine Website sucht, sendet es sie an Google News, falls das nicht reicht an die für die Websuche gewählte KI, und an Bing News, wenn es Nachrichten dazu abonniert.
- Was Feedian über deine Interessen lernt, wird in den Daten des Plugins auf deinem Gerät gespeichert.

## Lizenz

[MIT](LICENSE)
