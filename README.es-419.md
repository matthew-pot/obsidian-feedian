<h1 align="center">Feedian</h1>

<p align="center">Un lector de fuentes para Obsidian que muestra los artículos como tarjetas, los guarda como notas y los conecta con lo que ya sabes.</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ko.md">한국어</a> · Español (Latinoamérica) · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a></p>

<p align="center"><img src="assets/feedian-demo.gif" alt="Feedian: pasa el cursor sobre una tarjeta para ver el título completo y el resumen, y haz clic para leer el texto completo con notas relacionadas de tu bóveda" width="960"></p>

## Qué hace

- **Tarjetas en columnas.** Los artículos de tus fuentes aparecen como tarjetas con miniatura, agrupados en columnas por tema. Se muestran tantas columnas como quepan a lo ancho; un control deslizante te lleva a las demás. Puedes expandir una columna para que sus tarjetas ocupen toda la vista, o cambiar a tarjetas compactas que muestran una miniatura pequeña, el título, el sitio de origen y la fecha.
- **Columnas propias.** Además de las 23 áreas, añade columnas para más de 100 temas más concretos (derecho, tenis, nutrición, idiomas, Fórmula 1…), para vídeos o para una palabra tuya. Los artículos que encajan van a esa columna; desde una columna vacía puedes buscar fuentes para ella.
- **Lee dentro de Obsidian.** Cada artículo se abre en una ventana emergente con el texto completo, aunque la fuente solo incluya un resumen. Las teclas son las mismas de Feedly e Inoreader: <kbd>O</kbd> o <kbd>Enter</kbd> para abrir y cerrar, <kbd>J</kbd>/<kbd>K</kbd> para el artículo siguiente y el anterior, <kbd>V</kbd> para la página original, <kbd>S</kbd> para guardar, <kbd>M</kbd> para marcar como leído y <kbd>T</kbd> para traducir. Cada acción también es un comando, así que puedes asignarle tu propio atajo (Ajustes → **Comandos y atajos**).
- **Casi todos los atajos de Feedly.** Salvo las excepciones de abajo, todas las teclas de la lista de atajos de Feedly funcionan en el lector: <kbd>⌘K</kbd>/<kbd>Ctrl+K</kbd> para ir a una columna o fuente por su nombre, <kbd>G</kbd> y luego <kbd>T</kbd>, <kbd>A</kbd>, <kbd>L</kbd>, <kbd>O</kbd> o <kbd>P</kbd> para ir al inicio, a todos los artículos, a los guardados, a las suscripciones o a los ajustes, <kbd>Shift+J</kbd>/<kbd>Shift+K</kbd> para la columna o fuente siguiente o anterior, <kbd>N</kbd>/<kbd>P</kbd> para mover la selección, <kbd>R</kbd> para actualizar, <kbd>Shift+A</kbd> para marcar todo como leído, <kbd>X</kbd> para marcar como leído y ocultar (ambos se pueden deshacer) y <kbd>?</kbd> para ver todas las teclas. Las excepciones: <kbd>[</kbd> mueve las columnas en lugar de la barra lateral, <kbd>T</kbd> traduce en lugar de guardar en un tablero, y no están el Index de Feedly (<kbd>G</kbd> <kbd>I</kbd>), Buffer (<kbd>B</kbd>) ni Evernote (<kbd>C</kbd>).
- **O lee en una columna, sin interrupciones.** El botón de arriba cambia a una columna de artículos completos, uno tras otro, como en Reddit: los siguientes se cargan al acercarte al final, así que pasas de un artículo a otro sin pausa (como con la extensión AutoPagerize). <kbd>↑</kbd>/<kbd>↓</kbd> desplazan, <kbd>J</kbd>/<kbd>K</kbd> saltan al artículo siguiente o anterior, y el artículo que lees se marca como leído. Un selector que solo aparece en este modo elige **Todas las fuentes** (todas las columnas mezcladas) o **Por columna**. <kbd>←</kbd>/<kbd>→</kbd> cambian de columna, y al pasar de la primera o la última columna se llega a **Todas las fuentes**. Si la ventana es lo bastante ancha, **Preguntar a la IA** y las notas relacionadas quedan fijas junto al texto y cambian con el artículo que lees.
  <br><img src="assets/feedian-stream.gif" alt="Feedian en una columna: los artículos se suceden al desplazarte, J/K salta entre artículos y las flechas laterales cambian de columna" width="800">
- **Los artículos son notas.** Cada artículo es una nota Markdown en la carpeta `Feedian`, así que puedes enlazarla, buscarla y editarla. Cuando se llega al límite, se eliminan los artículos más antiguos, salvo los que guardaste y los que están enlazados desde tus notas.
- **Notas relacionadas de tu bóveda.** Junto a cada artículo, Feedian muestra las notas de tu bóveda más cercanas a él, una nota de otra parte de tu bóveda que se conecta con él y artículos parecidos, cada uno con el motivo por el que se eligió.
- **Ordenados según tus intereses o por llegada.** Elige ver primero los más recientes, o deja que Feedian ponga primero los artículos más cercanos a tus etiquetas de interés, tus notas recientes y lo que has leído. Aprende de lo que abres, lees hasta el final, guardas y cierras enseguida. Todo lo que aprende se queda en tu dispositivo.
- **Un catálogo en 26 idiomas.** Escribe etiquetas de interés en cualquier idioma (`machine learning`, `機械学習`, `Spiele` …) y Feedian se suscribe a fuentes que coincidan, tomadas de un catálogo verificado, en los idiomas que lees. Elige tu país y los demás que sigas, porque los intereses cambian de un país a otro aunque se hable el mismo idioma: la política, los deportes y los negocios de Estados Unidos, el Reino Unido y la India no son los mismos. Idiomas, países y etiquetas funcionan igual: ordénalos por prioridad arrastrándolos, y los primeros de la lista van primero (con dos idiomas, 67 % y 33 % de forma predeterminada; un control deslizante ajusta cuánto favorecer al primero).
- **Encuentra fuentes en la web pidiéndolas.** Si el catálogo no tiene lo que buscas, escríbelo con tus palabras en la búsqueda (`cocina casera japonesa`, `análisis técnico de F1`) y elige **Buscar en la web**. Una IA (Claude Code, Codex o cualquier modelo a través de una puerta de enlace de API) busca sitios y canales de YouTube en tus idiomas y países; luego Feedian comprueba cada uno y muestra solo los que tienen una fuente que funciona y se actualiza. Funciona con Claude Code o Codex en escritorio, o con una puerta de enlace de API en cualquier dispositivo.
- **Escribe lo que quieres seguir y listo.** Si el catálogo no lo tiene, escribe el nombre de un sitio o un tema en la búsqueda y presiona <kbd>Intro</kbd>. Feedian elige el sitio más adecuado, con Google Noticias para los nombres y la IA de arriba para lo demás, y te suscribe a su fuente (para un tema, hasta tres sitios); si el sitio no tiene, sigue sus novedades. Si ningún sitio encaja, te suscribe a noticias sobre tus palabras. Puedes deshacerlo en el momento o elegir otro de los sitios encontrados.
- **Pega un enlace para suscribirte.** Pega cualquier dirección web en el lector (<kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>V</kbd>): una fuente, un sitio o solo uno de sus artículos. Feedian encuentra la fuente del sitio y se suscribe, sin abrir nada. El comando **Suscribirse a la dirección del portapapeles** hace lo mismo desde cualquier lugar y admite un atajo.
- **Sigue sitios que no tienen fuente.** Agrega o pega la dirección de un sitio sin fuente RSS y Feedian igual trae sus novedades como artículos: a partir de las páginas nuevas de su mapa del sitio o de los enlaces nuevos a artículos en su página. Si un sitio rechaza el acceso automático, Feedian no lo elude; sigue sus artículos nuevos mediante búsquedas en Google Noticias y Bing Noticias (solo algunos traen resumen, y el texto completo se lee en el sitio).
- **Cronologías y listas de X, con tus propias claves de API.** Suscríbete a tu cronología principal de X, a cualquier lista o a las publicaciones de cualquier cuenta. Escribe las cuatro claves de tu propia app de desarrollador de X en Configuración → **X** y luego pega una dirección de x.com o escribe `@usuario` en la búsqueda. Feedian revisa X cada minuto de forma predeterminada y solo lee publicaciones más nuevas que la última, así que revisar a menudo apenas aumenta lo que X cobra a tu cuenta de desarrollador (a finales de 2026, unos 0,005 USD por publicación, 0,005 USD por imagen o video y 0,01 USD por autor). Una cronología con mucha actividad puede costar decenas de dólares al mes, así que fija un límite de gasto en la X Developer Console. Las listas se revisan como máximo cada 5 minutos. Feedian también deja de leer X por el resto del mes cuando su propia estimación llega a 50 USD; puedes cambiar este límite.
- **Exportar e importar suscripciones.** Guarda tus suscripciones como JSON, CSV u OPML y añade suscripciones desde un archivo así, para llevarlas a otra bóveda o moverlas entre Feedian y otros lectores de fuentes (Feedly, Inoreader, NetNewsWire y la mayoría leen y escriben OPML).
- **En tu idioma.** La interfaz está disponible en 13 idiomas: inglés, japonés, coreano, chino (simplificado y tradicional), español, portugués, árabe, hindi, indonesio, francés, alemán e italiano. Las fechas siguen la configuración de idioma y la hora siempre se muestra en formato de 24 horas.
- **Traducción.** El idioma de cada artículo se detecta a partir de su texto. Los artículos en otros idiomas se muestran en tu idioma: los títulos y resúmenes se traducen en cuanto llegan, y el texto completo al abrir el artículo (<kbd>T</kbd> muestra el original). Por defecto se traducen al idioma de Obsidian; puedes cambiarlo desde el menú de idioma de la ventana emergente. Usa DeepL, Google Cloud Translation o Proton Translate con tu propia clave de API, Claude Code o Codex en tu computadora, o cualquier modelo de IA a través de una puerta de enlace de API compatible con OpenAI.
- **Artículos originales traducidos en la propia página.** Configura **Navegador para los originales** como **Navegador interno** y los originales se abren en el Visor web, el complemento principal de Obsidian (actívalo en Configuración → Complementos principales). Los que están en otro idioma se traducen automáticamente en la misma página, conservando el diseño, las imágenes y los enlaces, y la traducción sigue a medida que te desplazas. Feedian pregunta solo una vez, antes de la primera traducción; desactívalo cuando quieras con **Traducir automáticamente los artículos originales**. Un botón en la pestaña alterna entre la traducción y el original, y traduce cualquier otra página al pulsarlo. Solo en escritorio.

## Instalación

Feedian todavía no está en el directorio de complementos de la comunidad de Obsidian. Descarga `main.js`, `manifest.json` y `styles.css` de la [versión más reciente](https://github.com/matthew-pot/obsidian-feedian/releases/latest), o compílalos desde el código fuente:

```
git clone https://github.com/matthew-pot/obsidian-feedian.git
cd obsidian-feedian
npm install
npm run build
```

Copia `main.js`, `manifest.json` y `styles.css` en `<your vault>/.obsidian/plugins/feedian/` y luego activa Feedian en **Configuración → Complementos de la comunidad**.

## Primeros pasos

1. Instala Feedian y actívalo.
2. Abre el lector desde el ícono de RSS de la barra lateral o con el comando **Feedian: Abrir lector**.
3. La primera vez, Feedian te pregunta qué idiomas lees y qué países y regiones sigues. Puedes cambiarlo cuando quieras con el botón del globo en la parte superior del lector. Empiezas con cuatro columnas (Noticias, Tecnología, Ciencia, y Negocios y economía) y una vacía al lado: presiónala para elegir una columna propia. Para leer sobre más temas, escribe etiquetas de interés en el campo que está junto al globo (con <kbd>#</kbd> vas directo a él) y Feedian se suscribirá a las fuentes del catálogo que coincidan. Para encontrar más fuentes, usa el botón **+** del lector y busca por tema, nombre del sitio o dirección; te suscribes directamente desde los resultados. Un sitio que no está en el catálogo se agrega pegando su dirección, la de su fuente o la de su canal de YouTube. El botón del engranaje abre la configuración de Feedian.

## Traducción

| Servicio | Qué necesitas | Notas |
|---|---|---|
| DeepL | Una clave de API (sirve el plan gratuito) | El texto del artículo se envía a DeepL |
| Google Cloud Translation | Una clave de API | El texto del artículo se envía a Google |
| [Proton Translate](https://developer.proton.me/translate-api) | Un plan de Proton que incluya la API de Lumo, créditos y una clave de API | El texto del artículo se envía a Proton, que afirma no guardar registros ni usarlo para entrenar |
| Claude Code (solo en escritorio) | [Claude Code](https://claude.com/claude-code) instalado y con la sesión iniciada | Usa tu plan de Claude. Elige el modelo (Haiku por defecto) y cuánto razona (bajo por defecto). Claude Code se ejecuta sin herramientas, sin servidores MCP y sin sesiones guardadas, así que el texto de un artículo solo se puede traducir, no seguir como instrucciones |
| Codex (solo en escritorio) | [Codex](https://developers.openai.com/codex) instalado y con la sesión iniciada | Usa tu plan de ChatGPT o tu clave de OpenAI. Se ejecuta en un entorno de solo lectura, sin tu configuración, reglas, apps ni plugins de Codex |
| Puerta de enlace de API | La URL de la puerta de enlace, un nombre de modelo y una clave si hace falta | Cualquier punto de acceso compatible con OpenAI: OpenRouter, LiteLLM, Ollama (local) y otros. El texto del artículo se envía a la puerta de enlace |

La misma IA también puede buscar fuentes en la web; elige cuál en **IA para buscar en la web**.

En la versión de escritorio, si Claude Code está instalado, se usa por defecto. Las traducciones se guardan en la nota del artículo y se reutilizan.

## Cómo se ordenan los artículos

El orden "Para ti" combina hallazgos de tres campos:

- **Psicología cognitiva.** El peso de una nota o de un artículo sigue la activación de nivel base de ACT-R: cuanto más seguido y más recientemente lo usaste, más fuerte es, y se va desvaneciendo como una potencia del tiempo. Desde ahí, el interés se propaga a términos y conceptos relacionados (activación propagada), y los artículos que pasaste de largo varias veces sin abrirlos pierden fuerza (habituación).
- **Teoría de redes.** Los artículos, las notas, los términos y los conceptos forman una sola red. El interés se propaga por ella mediante PageRank personalizado, más a través de términos poco comunes que de los frecuentes, y se divide entre lo que daría un recorrido sin sesgo, para que los artículos muy conectados no salgan favorecidos solo por eso.
- **Ciencias de la información.** Solo cuenta lo que eliges: los artículos que abres desde una lista, guardas, calificas, traduces o abres en su sitio original. El tiempo de lectura no se usa, porque no distingue una lectura rápida de la falta de interés; las aperturas más abajo en una columna cuentan más, para compensar el sesgo de posición; la probabilidad de que abras cada fuente se estima a partir de los artículos que realmente viste, con margen extra para las fuentes que has visto poco; los artículos parecidos se mantienen separados (relevancia marginal máxima), y cada sexto lugar se reserva para un artículo nuevo fuera de tus intereses actuales, para que el orden no se encierre en sí mismo.

El orden solo se recalcula cuando llegan artículos nuevos o cambias la configuración, así que las tarjetas no se mueven mientras lees.

## Mover tus suscripciones

En Ajustes → **Exportar e importar suscripciones** (o desde la paleta de comandos), **Exportar JSON**, **Exportar CSV** y **Exportar OPML** guardan tus suscripciones en un archivo en la raíz de tu bóveda: la dirección de cada fuente, su título, sitio, idioma, tipo (artículos o videos), columna y ajuste de texto completo. **Importar…** añade las suscripciones de un archivo JSON, CSV u OPML. Las fuentes que ya sigues se omiten, y las nuevas se descargan de inmediato. **Un CSV abierto en una hoja de cálculo puede hacer que sus celdas se lean como fórmulas, así que por seguridad exporta en JSON u OPML. Para tu propia copia de seguridad, JSON lo conserva todo, incluidas las suscripciones de X.**

**OPML** es el formato estándar para mover suscripciones entre lectores de fuentes. El OPML de Feedian pone cada columna en una carpeta con su nombre; al importar un archivo de otro lector, eliges entre conservar sus carpetas como columnas, con sus nombres y en su orden, u ordenar las fuentes según los temas de Feedian. Las fuentes que ya sigues se quedan en sus columnas. Las suscripciones de X no se incluyen en el OPML, porque otros lectores no pueden leerlas.

La importación también lee listas JSON y archivos CSV de otros lectores: una columna llamada `url`, `xmlUrl` o `feed` da la dirección (sin encabezado, la primera columna), y también se leen `title`, `category` y `htmlUrl`. El CSV se abre bien en Excel, y los valores que una hoja de cálculo podría tomar como fórmulas quedan protegidos.

## El catálogo

El catálogo (`catalog/feeds.json`) reúne fuentes que se comprobó que funcionan, con su idioma y sus temas. Cada semana, un script vuelve a revisar cada fuente; las que dejan de actualizarse o de responder se marcan como detenidas. Cada mes, Claude busca idiomas y temas con pocas fuentes y agrega otras buenas, siguiendo [`scripts/catalog/REVIEW.md`](scripts/catalog/REVIEW.md). Los sitios que rechazan las solicitudes automatizadas quedan fuera. Los medios estatales y algunos medios elegidos a mano están en una lista aparte (`catalog/search-only.json`): aparecen cuando buscas, pero Feedian nunca los sugiere ni se suscribe a ellos por su cuenta.

## Privacidad

- Feedian descarga las fuentes y las páginas de los artículos directamente desde tu dispositivo.
- Una vez al día, Feedian descarga el catálogo de fuentes más reciente desde este repositorio en GitHub. La solicitud no envía nada. Desactívalo en los ajustes para usar solo el catálogo incluido en el plugin.
- El texto de los artículos sale de tu dispositivo solo hacia el servicio de traducción que elijas. Eso incluye el texto de las páginas que se traducen en el Visor web, pero no lo que haya en los campos de entrada.
- Si te suscribes a un sitio que rechaza el acceso automático, Feedian envía la dirección del sitio a Google Noticias y Bing Noticias para buscar sus artículos nuevos, y a Google para obtener su ícono.
- Cuando Feedian busca un sitio a partir de tus palabras, las envía a Google Noticias; si eso no basta, a la IA elegida para la búsqueda web, y a Bing Noticias si te suscribe a noticias sobre ellas.
- Lo que Feedian aprende sobre tus intereses se guarda en los datos del complemento, en tu dispositivo.

## Licencia

[MIT](LICENSE)
