<h1 align="center">Feedian</h1>

<p align="center">Un lecteur de flux pour Obsidian qui affiche les articles sous forme de cartes, les conserve comme notes et les relie à ce que vous savez déjà.</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ko.md">한국어</a> · <a href="README.es-419.md">Español (Latinoamérica)</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.de.md">Deutsch</a> · Français</p>

<p align="center"><img src="assets/feedian-demo.gif" alt="Feedian : survolez une carte pour voir son titre complet et son résumé, cliquez pour lire le texte intégral avec les notes liées de votre coffre" width="960"></p>

## Ce que fait Feedian

- **Des cartes en colonnes.** Les articles de vos flux apparaissent sous forme de cartes avec une miniature, classés par thème dans des colonnes. Autant de colonnes que la largeur le permet sont affichées ; un curseur fait défiler les autres. Vous pouvez agrandir une colonne pour que ses cartes remplissent la vue, ou passer aux cartes compactes, qui montrent une petite miniature, le titre, la source et la date.
- **Vos propres colonnes.** En plus des 23 domaines, ajoutez une colonne pour l’un des plus de 100 thèmes plus précis (droit, tennis, nutrition, apprentissage des langues, Formule 1…), pour les vidéos ou pour un mot de votre choix. Les articles qui correspondent vont dans la première de ces colonnes ; une colonne vide propose de chercher des flux pour elle.
- **Lire dans Obsidian.** Un article s’ouvre dans une fenêtre avec son texte intégral, même si le flux ne contient qu’un résumé. Les touches sont celles de Feedly et d’Inoreader : <kbd>O</kbd> ou <kbd>Entrée</kbd> pour ouvrir et fermer, <kbd>J</kbd>/<kbd>K</kbd> pour l’article suivant et le précédent, <kbd>V</kbd> pour la page d’origine, <kbd>S</kbd> pour enregistrer, <kbd>M</kbd> pour marquer comme lu, <kbd>T</kbd> pour traduire. Chaque action est aussi une commande : vous pouvez lui donner votre propre raccourci (Paramètres → **Commandes et raccourcis**).
- **Presque tous les raccourcis de Feedly.** À part les exceptions ci-dessous, toutes les touches de la liste des raccourcis de Feedly fonctionnent dans le lecteur : <kbd>⌘K</kbd>/<kbd>Ctrl+K</kbd> pour aller à une colonne ou un flux par son nom, <kbd>G</kbd> puis <kbd>T</kbd>, <kbd>A</kbd>, <kbd>L</kbd>, <kbd>O</kbd> ou <kbd>P</kbd> pour aller au début, à tous les articles, aux articles enregistrés, aux abonnements ou aux paramètres, <kbd>Maj+J</kbd>/<kbd>Maj+K</kbd> pour la colonne ou le flux suivant ou précédent, <kbd>N</kbd>/<kbd>P</kbd> pour déplacer la sélection, <kbd>R</kbd> pour actualiser, <kbd>Maj+A</kbd> pour tout marquer comme lu, <kbd>X</kbd> pour marquer comme lu et masquer (les deux peuvent être annulés) et <kbd>?</kbd> pour voir toutes les touches. Les exceptions : <kbd>[</kbd> fait défiler les colonnes au lieu de la barre latérale, <kbd>T</kbd> traduit au lieu d’enregistrer dans un tableau, et l’Index de Feedly (<kbd>G</kbd> <kbd>I</kbd>), Buffer (<kbd>B</kbd>) et Evernote (<kbd>C</kbd>) ne sont pas disponibles.
- **Ou lire sur une colonne, sans interruption.** Le bouton du haut passe à une colonne d’articles complets, l’un après l’autre, comme sur Reddit : les suivants se chargent quand vous approchez de la fin, et vous passez d’un article à l’autre sans pause (comme avec l’extension AutoPagerize). <kbd>↑</kbd>/<kbd>↓</kbd> font défiler, <kbd>J</kbd>/<kbd>K</kbd> vont à l’article suivant ou précédent, et l’article que vous lisez est marqué comme lu. Un sélecteur, affiché seulement dans ce mode, choisit **Tous les flux** (toutes les colonnes mélangées) ou **Par colonne**. <kbd>←</kbd>/<kbd>→</kbd> changent de colonne, et au-delà de la première ou de la dernière colonne, on arrive à **Tous les flux**. Si la fenêtre est assez large, **Demander à l’IA** et les notes liées restent à côté du texte et suivent l’article que vous lisez.
  <br><img src="assets/feedian-stream.gif" alt="Feedian sur une colonne : les articles se suivent pendant le défilement, J/K passe d’un article à l’autre, les flèches latérales changent de colonne" width="800">
- **Les articles sont des notes.** Chaque article est une note Markdown dans le dossier `Feedian` : vous pouvez créer des liens vers elle, la rechercher et la modifier. Les anciens articles sont supprimés quand la limite est atteinte, sauf ceux que vous avez enregistrés et ceux vers lesquels vos notes pointent.
- **Les notes liées de votre coffre.** À côté de chaque article, Feedian montre les notes de votre coffre qui en sont les plus proches, une note d’une autre partie du coffre qui s’y rattache et des articles similaires, chacun avec la raison de ce choix.
- **Triés selon vos centres d’intérêt, ou par date.** Choisissez les plus récents d’abord, ou laissez Feedian placer en tête les articles les plus proches de vos tags d’intérêt, de vos notes récentes et de ce que vous avez lu. Il apprend de ce que vous ouvrez, lisez jusqu’au bout, enregistrez et refermez aussitôt. Tout ce qu’il apprend reste sur votre appareil.
- **Un catalogue en 26 langues.** Saisissez des tags d’intérêt dans n’importe quelle langue (`machine learning`, `機械学習`, `Spiele` …) et Feedian s’abonne aux flux correspondants d’un catalogue vérifié, dans les langues que vous lisez. Choisissez votre pays et ceux que vous suivez, car les centres d’intérêt changent d’un pays à l’autre, même dans une même langue : la politique, le sport et l’économie ne sont pas les mêmes aux États-Unis, au Royaume-Uni et en Inde. Langues, pays et tags fonctionnent de la même façon : classez-les par priorité en les faisant glisser, et les premiers de la liste passent en premier (avec deux langues, 67 % et 33 % par défaut ; un curseur règle l’avantage donné à la première).
- **Trouver des flux sur le web en le demandant.** Si le catalogue n’a pas ce que vous cherchez, décrivez-le avec vos mots dans la recherche (`cuisine familiale japonaise`, `analyse technique de la F1`) et choisissez **Chercher sur le web**. Une IA (Claude Code, Codex ou n’importe quel modèle via une passerelle d’API) cherche des sites et des chaînes YouTube dans vos langues et vos pays ; Feedian vérifie ensuite chacun lui-même et n’affiche que ceux dont le flux fonctionne et est à jour. Cela marche avec Claude Code ou Codex sur ordinateur, ou partout avec une passerelle d’API.
- **Tapez simplement ce que vous voulez suivre.** Si le catalogue n’a rien, tapez le nom d’un site ou un sujet dans la recherche et appuyez sur <kbd>Entrée</kbd>. Feedian choisit le site le plus adapté, avec Google Actualités pour les noms et l’IA ci-dessus pour le reste, et vous abonne à son flux (pour un sujet, trois sites au maximum) ; si le site n’en a pas, il suit ses nouveautés. Si aucun site ne convient, il vous abonne aux actualités sur vos mots. Vous pouvez annuler aussitôt ou choisir un autre des sites trouvés.
- **Coller un lien pour s’abonner.** Collez n’importe quelle adresse web dans le lecteur (<kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>V</kbd>) : un flux, un site ou un seul de ses articles. Feedian trouve le flux du site et s’y abonne, sans rien ouvrir. La commande **S’abonner à l’adresse du presse-papiers** fait la même chose depuis n’importe où et accepte un raccourci.
- **Suivre les sites sans flux.** Ajoutez ou collez l’adresse d’un site sans flux RSS : Feedian récupère quand même ses nouveautés sous forme d’articles, à partir des nouvelles pages de son plan de site (sitemap) ou des nouveaux liens d’articles sur sa page. Si un site refuse les accès automatiques, Feedian ne contourne pas ce refus ; il suit ses nouveaux articles par des recherches dans Google Actualités et Bing Actualités (seuls certains ont un résumé, et le texte intégral se lit sur le site).
- **Les fils et les listes de X, avec vos propres clés d’API.** Abonnez-vous à votre fil d’accueil X, à n’importe quelle liste ou aux posts de n’importe quel compte. Saisissez les quatre clés de votre propre app de développeur X dans Paramètres → **X**, puis collez une adresse x.com ou tapez `@nom` dans la recherche. Feedian vérifie X toutes les minutes par défaut et ne lit que les posts plus récents que le dernier : des vérifications fréquentes n’augmentent donc guère ce que X facture à votre compte de développeur (fin 2026 : environ 0,005 $ par post, 0,005 $ par image ou vidéo et 0,01 $ par auteur). Un fil très actif peut tout de même coûter des dizaines de dollars par mois : fixez une limite de dépenses dans la X Developer Console. Les listes sont vérifiées au plus toutes les 5 minutes. Feedian cesse aussi de lire X pour le reste du mois quand sa propre estimation atteint 50 $ ; vous pouvez modifier cette limite.
- **Exporter et importer les abonnements.** Enregistrez vos abonnements en JSON, CSV ou OPML, et ajoutez des abonnements depuis un tel fichier, pour les transférer vers un autre coffre ou entre Feedian et d’autres lecteurs de flux (Feedly, Inoreader, NetNewsWire et la plupart des autres lisent et écrivent l’OPML).
- **Dans votre langue.** L’interface existe en 13 langues : anglais, japonais, coréen, chinois (simplifié et traditionnel), espagnol, portugais, arabe, hindi, indonésien, français, allemand et italien. Les dates suivent votre réglage de langue, et les heures sont toujours au format 24 heures.
- **Traduction.** La langue de chaque article est détectée à partir de son texte. Les articles dans d’autres langues s’affichent dans la vôtre : les titres et les résumés sont traduits à leur arrivée, et le texte intégral à l’ouverture de l’article (<kbd>T</kbd> affiche l’original). Par défaut, Feedian traduit dans la langue d’Obsidian ; vous pouvez la changer dans le menu des langues de la fenêtre. Utilisez DeepL, Google Cloud Translation ou Proton Translate avec votre propre clé d’API, Claude Code ou Codex sur votre ordinateur, ou n’importe quel modèle d’IA via une passerelle d’API compatible avec OpenAI.
- **Les articles originaux, traduits dans la page.** Réglez **Navigateur pour les originaux** sur **Navigateur interne** et les originaux s’ouvrent dans l’Afficheur web, un module principal d’Obsidian (à activer dans Paramètres → Modules principaux). Un article dans une autre langue est traduit automatiquement dans la page même, en gardant la mise en page, les images et les liens, et la traduction se poursuit quand vous faites défiler. Feedian ne pose la question qu’une fois, avant la première traduction ; désactivez-la à tout moment avec **Traduire automatiquement les articles originaux**. Un bouton dans l’onglet bascule entre la traduction et l’original, et traduit aussi n’importe quelle autre page quand vous appuyez dessus. Sur ordinateur uniquement.

## Installation

Feedian ne figure pas encore dans le répertoire des modules complémentaires d’Obsidian. Téléchargez `main.js`, `manifest.json` et `styles.css` depuis la [dernière version](https://github.com/matthew-pot/obsidian-feedian/releases/latest), ou compilez-les à partir du code source :

```
git clone https://github.com/matthew-pot/obsidian-feedian.git
cd obsidian-feedian
npm install
npm run build
```

Copiez `main.js`, `manifest.json` et `styles.css` dans `<your vault>/.obsidian/plugins/feedian/`, puis activez Feedian dans **Paramètres → Modules complémentaires**.

## Premiers pas

1. Installez Feedian et activez-le.
2. Ouvrez le lecteur avec l’icône RSS du ruban, ou avec la commande **Feedian: Ouvrir le lecteur**.
3. La première fois, Feedian demande quelles langues vous lisez et quels pays et régions vous suivez. Vous pouvez les changer à tout moment avec le bouton en forme de globe en haut du lecteur. Vous commencez avec quatre colonnes (Actualités, Technologie, Science, Économie et entreprises) et une colonne vide à côté : cliquez dessus pour choisir la vôtre. Pour suivre d’autres sujets, saisissez des tags d’intérêt dans le champ voisin du globe (<kbd>#</kbd> y place le curseur). Feedian s’abonne aux flux correspondants du catalogue. Pour trouver d’autres flux, appuyez sur le bouton **+** du lecteur et cherchez par thème, nom de site ou adresse ; abonnez-vous directement depuis les résultats. Un site absent du catalogue s’ajoute en collant son adresse, ou celle de son flux ou de sa chaîne YouTube. Le bouton en forme d’engrenage ouvre les paramètres de Feedian.

## Traduction

| Service | Ce qu’il vous faut | Remarques |
|---|---|---|
| DeepL | Une clé d’API (l’offre gratuite suffit) | Le texte des articles est envoyé à DeepL |
| Google Cloud Translation | Une clé d’API | Le texte des articles est envoyé à Google |
| [Proton Translate](https://developer.proton.me/translate-api) | Une offre Proton comprenant l’API Lumo, des crédits et une clé d’API | Le texte des articles est envoyé à Proton, qui déclare ne conserver aucun journal et ne pas s’en servir pour l’entraînement |
| Claude Code (ordinateur uniquement) | [Claude Code](https://claude.com/claude-code) installé et connecté | Utilise votre forfait Claude. Choisissez le modèle (Haiku par défaut) et son niveau de réflexion (faible par défaut). Claude Code s’exécute sans outils, sans serveurs MCP et sans sessions enregistrées : le texte d’un article peut seulement être traduit, pas suivi comme une instruction |
| Codex (ordinateur uniquement) | [Codex](https://developers.openai.com/codex) installé et connecté | Utilise votre forfait ChatGPT ou votre clé OpenAI. S’exécute dans un bac à sable en lecture seule, avec vos propres réglages, règles, apps et plugins Codex désactivés |
| Passerelle d’API | L’URL de la passerelle, un nom de modèle et une clé si elle en demande une | Tout point d’accès compatible avec OpenAI : OpenRouter, LiteLLM, Ollama (local) et d’autres. Le texte des articles est envoyé à la passerelle |

La même IA peut aussi chercher des flux sur le web ; choisissez laquelle dans **IA pour la recherche web**.

Sur ordinateur, Claude Code est utilisé par défaut quand il est installé. Les traductions sont enregistrées dans la note de l’article et réutilisées.

## Comment les articles sont triés

L’ordre « Pour vous » combine des résultats issus de trois domaines :

- **Psychologie cognitive.** Le poids d’une note ou d’un article suit l’activation de base (base-level activation) d’ACT-R : plus vous l’avez utilisé souvent et récemment, plus il est fort, et il décline avec le temps selon une loi de puissance. L’intérêt se propage de là aux mots et aux concepts liés (diffusion de l’activation), et les articles que vous avez fait défiler plusieurs fois sans les ouvrir s’estompent (habituation).
- **Théorie des réseaux.** Les articles, les notes, les mots et les concepts forment un seul réseau. L’intérêt s’y propage par PageRank personnalisé, davantage par les mots rares que par les mots courants, et il est divisé par ce que donnerait une marche aléatoire neutre : les articles très connectés ne sont donc pas favorisés pour cette seule raison.
- **Sciences de l’information.** Seul compte ce que vous choisissez : les articles que vous ouvrez depuis une liste, enregistrez, notez, traduisez ou ouvrez sur leur site d’origine. Le temps de lecture n’est pas utilisé, car il ne distingue pas une lecture rapide d’un manque d’intérêt ; une ouverture plus bas dans une colonne compte davantage, pour compenser le biais de position ; la probabilité d’ouvrir les articles de chaque flux est estimée d’après ceux que vous avez réellement vus, avec une marge supplémentaire pour les flux que vous avez peu vus ; les articles similaires sont espacés (pertinence marginale maximale), et une place sur six revient à un article récent hors de vos centres d’intérêt actuels, pour que la sélection ne se referme pas sur elle-même.

L’ordre n’est recalculé que lorsque de nouveaux articles arrivent ou que vous changez les paramètres : les cartes ne bougent donc pas pendant votre lecture.

## Transférer vos abonnements

Dans Paramètres → **Exporter et importer les abonnements** (ou depuis la palette de commandes), **Exporter en JSON**, **Exporter en CSV** et **Exporter en OPML** enregistrent vos abonnements dans un fichier à la racine de votre coffre : pour chaque flux, l’adresse, le titre, le site, la langue, le type (articles ou vidéos), la colonne et le réglage du texte intégral. **Importer…** ajoute les abonnements d’un fichier JSON, CSV ou OPML. Les flux que vous suivez déjà sont ignorés, et les nouveaux sont récupérés aussitôt. **Dans un CSV ouvert avec un tableur, des cellules peuvent être lues comme des formules ; par sécurité, exportez donc en JSON ou en OPML. Pour votre propre sauvegarde, le JSON conserve tout, y compris les abonnements X.**

**OPML** est le format standard pour transférer des abonnements entre lecteurs de flux. L’OPML de Feedian place chaque colonne dans un dossier à son nom. Quand vous importez un fichier d’un autre lecteur, vous choisissez entre garder ses dossiers comme colonnes, avec leurs noms et dans leur ordre, et classer les flux selon les thèmes de Feedian. Les flux que vous suivez déjà restent dans leurs colonnes. Les abonnements X sont exclus de l’OPML, car les autres lecteurs ne peuvent pas les lire.

L’import lit aussi les listes JSON et les fichiers CSV d’autres lecteurs : une colonne nommée `url`, `xmlUrl` ou `feed` donne l’adresse (sans ligne d’en-tête, la première colonne), et `title`, `category` et `htmlUrl` sont lus aussi. Le CSV s’ouvre correctement dans Excel, et les valeurs qu’un tableur pourrait prendre pour des formules sont protégées.

## Le catalogue

Le catalogue (`catalog/feeds.json`) répertorie des flux dont le fonctionnement a été vérifié, avec leur langue et leurs thèmes. Chaque semaine, un script vérifie à nouveau chaque flux et ajoute les candidats qui étaient injoignables jusque-là ; les flux qui ne sont plus mis à jour ou ne répondent plus sont marqués comme arrêtés. Chaque mois, Claude cherche les langues et les thèmes qui ont peu de flux et en ajoute de bons, en suivant [`scripts/catalog/REVIEW.md`](scripts/catalog/REVIEW.md). Les sites qui refusent les requêtes automatiques ne sont pas inclus. Les médias d’État et quelques médias choisis à la main figurent dans une liste à part (`catalog/search-only.json`) : ils apparaissent quand vous cherchez, mais Feedian ne les suggère jamais et ne s’y abonne jamais de lui-même.

## Confidentialité

- Feedian récupère les flux et les pages des articles directement depuis votre appareil.
- Une fois par jour, Feedian télécharge le dernier catalogue de flux depuis ce dépôt GitHub. Rien n’est envoyé avec la requête. Désactivez cette option dans les paramètres pour n’utiliser que le catalogue fourni avec le plugin.
- Le texte des articles ne quitte votre appareil que pour le service de traduction que vous choisissez. Cela comprend le texte des pages traduites dans l’Afficheur web, mais pas le contenu des champs de saisie.
- Pour un site qui refuse les accès automatiques, Feedian envoie l’adresse du site à Google Actualités et à Bing Actualités pour chercher ses nouveaux articles, et à Google pour obtenir son icône.
- Quand Feedian cherche un site à partir de vos mots, il les envoie à Google Actualités, puis, si cela ne suffit pas, à l’IA choisie pour la recherche web, et à Bing Actualités s’il vous abonne aux actualités correspondantes.
- Ce que Feedian apprend de vos centres d’intérêt est conservé dans les données du plugin, sur votre appareil.

## Licence

[MIT](LICENSE)
