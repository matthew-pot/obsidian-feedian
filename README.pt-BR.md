<h1 align="center">Feedian</h1>

<p align="center">Um leitor de feeds para o Obsidian que mostra os artigos como cartões, guarda cada um como nota e os conecta ao que você já sabe.</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ko.md">한국어</a> · <a href="README.es-419.md">Español (Latinoamérica)</a> · Português (Brasil) · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a></p>

<p align="center"><img src="assets/feedian-demo.gif" alt="Feedian: passe o cursor sobre um cartão para ver o título completo e o resumo, e clique para ler o texto completo com notas relacionadas do seu cofre" width="960"></p>

## O que ele faz

- **Cartões em colunas.** Os artigos dos seus feeds aparecem como cartões com miniatura, separados em colunas por tema. São mostradas quantas colunas couberem na largura; um controle deslizante leva às demais. Expanda uma coluna para que os cartões dela ocupem a tela toda, ou mude para cartões compactos, que mostram uma miniatura pequena, o título, a fonte e a data.
- **Colunas suas.** Além das 23 áreas, adicione colunas para mais de 100 temas mais específicos (direito, tênis, nutrição, idiomas, Fórmula 1…), para vídeos ou para uma palavra sua. Os artigos que se encaixam vão para essa coluna; numa coluna vazia, você pode buscar feeds para ela.
- **Leia dentro do Obsidian.** O artigo abre em uma janela pop-up com o texto completo, mesmo quando o feed traz só um resumo. As teclas são as mesmas do Feedly e do Inoreader: <kbd>O</kbd> ou <kbd>Enter</kbd> para abrir e fechar, <kbd>J</kbd>/<kbd>K</kbd> para o próximo artigo e o anterior, <kbd>V</kbd> para a página original, <kbd>S</kbd> para salvar, <kbd>M</kbd> para marcar como lido e <kbd>T</kbd> para traduzir. Cada ação também é um comando, então você pode atribuir seu próprio atalho (Configurações → **Comandos e atalhos**).
- **Quase todos os atalhos do Feedly.** Fora as exceções abaixo, todas as teclas da lista de atalhos do Feedly funcionam no leitor: <kbd>⌘K</kbd>/<kbd>Ctrl+K</kbd> para ir a uma coluna ou feed pelo nome, <kbd>G</kbd> e depois <kbd>T</kbd>, <kbd>A</kbd>, <kbd>L</kbd>, <kbd>O</kbd> ou <kbd>P</kbd> para ir ao início, a todos os artigos, aos salvos, às assinaturas ou às configurações, <kbd>Shift+J</kbd>/<kbd>Shift+K</kbd> para a coluna ou feed seguinte ou anterior, <kbd>N</kbd>/<kbd>P</kbd> para mover a seleção, <kbd>R</kbd> para atualizar, <kbd>Shift+A</kbd> para marcar tudo como lido, <kbd>X</kbd> para marcar como lido e ocultar (os dois podem ser desfeitos) e <kbd>?</kbd> para ver todas as teclas. As exceções: <kbd>[</kbd> move as colunas em vez da barra lateral, <kbd>T</kbd> traduz em vez de salvar em um board, e não há o Index do Feedly (<kbd>G</kbd> <kbd>I</kbd>), Buffer (<kbd>B</kbd>) nem Evernote (<kbd>C</kbd>).
- **Ou leia em uma coluna, sem interrupção.** O botão no alto muda para uma coluna de artigos completos, um após o outro, como no Reddit: os próximos são carregados quando você se aproxima do fim, e você passa de um artigo a outro sem pausa (como com a extensão AutoPagerize). <kbd>↑</kbd>/<kbd>↓</kbd> rolam, <kbd>J</kbd>/<kbd>K</kbd> vão ao artigo seguinte ou anterior, e o artigo que você lê é marcado como lido. Um seletor que só aparece neste modo escolhe **Todos os feeds** (todas as colunas misturadas) ou **Por coluna**. <kbd>←</kbd>/<kbd>→</kbd> trocam de coluna, e, ao passar da primeira ou da última coluna, chega-se a **Todos os feeds**. Se a janela for larga o bastante, **Perguntar à IA** e as notas relacionadas ficam fixas ao lado do texto e acompanham o artigo que você lê.
  <br><img src="assets/feedian-stream.gif" alt="Feedian em uma coluna: os artigos se sucedem ao rolar, J/K salta entre artigos e as setas laterais trocam de coluna" width="800">
- **Artigos são notas.** Cada artigo é uma nota Markdown na pasta `Feedian`, então você pode criar links para ela, buscá-la e editá-la. Quando o limite é atingido, os artigos mais antigos são removidos, menos os que você salvou e os que têm links nas suas notas.
- **Notas relacionadas do seu cofre.** Ao lado de cada artigo, o Feedian mostra as notas do seu cofre mais próximas dele, uma nota de outra parte do cofre que se conecta a ele e artigos parecidos, cada um com o motivo da escolha.
- **Em ordem de interesse ou de chegada.** Escolha ver os mais recentes primeiro ou deixe o Feedian colocar na frente os artigos mais próximos das suas tags de interesse, das suas notas recentes e do que você já leu. Ele aprende com o que você abre, lê até o fim, salva e fecha logo em seguida. Tudo o que ele aprende fica no seu dispositivo.
- **Um catálogo em 26 idiomas.** Digite tags de interesse em qualquer idioma (`machine learning`, `機械学習`, `Spiele` …) e o Feedian assina os feeds correspondentes de um catálogo verificado, nos idiomas que você lê. Escolha o seu país e outros que você acompanha, porque os interesses mudam de país para país mesmo no mesmo idioma: política, esportes e negócios dos EUA, do Reino Unido e da Índia não são a mesma coisa. Idiomas, países e tags funcionam do mesmo jeito: ordene-os por prioridade arrastando, e os primeiros da lista vêm primeiro (com dois idiomas, 67% e 33% por padrão; um controle deslizante ajusta o quanto favorecer o primeiro).
- **Encontre feeds na web pedindo.** Quando o catálogo não tem o que você quer, escreva com suas palavras na busca (`culinária caseira japonesa`, `análise técnica da F1`) e escolha **Buscar na web**. Uma IA (Claude Code, Codex ou qualquer modelo por um gateway de API) procura sites e canais do YouTube nos seus idiomas e países; depois o Feedian verifica cada um e mostra só os que têm um feed funcionando e atualizado. Funciona com o Claude Code ou o Codex no desktop, ou com um gateway de API em qualquer dispositivo.
- **É só digitar o que você quer acompanhar.** Quando o catálogo não tem nada, digite o nome de um site ou um assunto na busca e pressione <kbd>Enter</kbd>. O Feedian escolhe o site mais adequado, com o Google Notícias para nomes e a IA acima para o resto, e assina o feed dele (para um assunto, até três sites); se o site não tiver feed, acompanha as novidades. Se nenhum site servir, assina notícias sobre as suas palavras. Você pode desfazer na hora ou escolher outro dos sites encontrados.
- **Cole um link para assinar.** Cole qualquer endereço da web no leitor (<kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>V</kbd>): um feed, um site ou só um dos artigos dele. O Feedian encontra o feed do site e assina, sem abrir nada. O comando **Assinar o endereço da área de transferência** faz o mesmo de qualquer lugar e aceita um atalho.
- **Acompanhe sites que não têm feed.** Adicione ou cole o endereço de um site sem feed RSS e o Feedian traz as novidades dele como artigos mesmo assim: a partir das páginas novas do mapa do site ou dos novos links de artigos na página. Quando um site recusa acesso automático, o Feedian não contorna a recusa; ele acompanha os artigos novos por buscas no Google Notícias e no Bing Notícias (só alguns vêm com resumo, e o texto completo é lido no site).
- **Timelines e listas do X, com suas próprias chaves de API.** Assine sua timeline inicial do X, qualquer lista ou os posts de qualquer conta. Informe as quatro chaves do seu próprio app de desenvolvedor do X em Configurações → **X** e cole um endereço do x.com ou digite `@usuario` na busca. Por padrão, o Feedian verifica o X a cada minuto e só lê posts mais novos que o último, então verificar com frequência quase não aumenta o que o X cobra da sua conta de desenvolvedor (no fim de 2026, cerca de US$ 0,005 por post, US$ 0,005 por imagem ou vídeo e US$ 0,01 por autor). Uma timeline movimentada ainda pode custar dezenas de dólares por mês, então defina um limite de gastos no X Developer Console. As listas são verificadas no máximo a cada 5 minutos. O Feedian também para de ler o X pelo resto do mês quando a própria estimativa chega a US$ 50; você pode mudar esse limite.
- **Exportar e importar assinaturas.** Salve suas assinaturas como JSON, CSV ou OPML e adicione assinaturas de um arquivo assim, para levá-las a outro cofre ou movê-las entre o Feedian e outros leitores de feeds (Feedly, Inoreader, NetNewsWire e a maioria leem e gravam OPML).
- **No seu idioma.** A interface está disponível em 13 idiomas: inglês, japonês, coreano, chinês (simplificado e tradicional), espanhol, português, árabe, hindi, indonésio, francês, alemão e italiano. As datas seguem a configuração de idioma, e os horários são sempre no formato de 24 horas.
- **Tradução.** O idioma de cada artigo é detectado pelo texto. Artigos em outros idiomas aparecem no seu idioma: títulos e resumos são traduzidos assim que chegam, e o texto completo quando você abre o artigo (<kbd>T</kbd> mostra o original). Por padrão, a tradução é para o idioma do Obsidian; você pode mudar isso no menu de idioma da janela pop-up. Use o DeepL, o Google Cloud Translation ou o Proton Translate com a sua própria chave de API, o Claude Code ou o Codex no seu computador, ou qualquer modelo de IA por um gateway de API compatível com OpenAI.
- **Artigos originais traduzidos na própria página.** Defina **Navegador para os originais** como **Navegador interno** e os originais abrem no Visualizador web, plugin nativo do Obsidian (ative-o em Configurações → Plugins nativos). Os que estão em outro idioma são traduzidos automaticamente na própria página, mantendo o layout, as imagens e os links, e a tradução continua conforme você rola. O Feedian pergunta só uma vez, antes da primeira tradução; desative quando quiser em **Traduzir artigos originais automaticamente**. Um botão na aba alterna entre a tradução e o original e traduz qualquer outra página quando você o pressiona. Só no desktop.

## Instalação

O Feedian ainda não está no diretório de plugins da comunidade do Obsidian. Baixe `main.js`, `manifest.json` e `styles.css` da [versão mais recente](https://github.com/matthew-pot/obsidian-feedian/releases/latest) ou compile a partir do código-fonte:

```
git clone https://github.com/matthew-pot/obsidian-feedian.git
cd obsidian-feedian
npm install
npm run build
```

Copie `main.js`, `manifest.json` e `styles.css` para `<your vault>/.obsidian/plugins/feedian/` e depois ative o Feedian em **Configurações → Plugins da comunidade**.

## Primeiros passos

1. Instale o Feedian e ative-o.
2. Abra o leitor pelo ícone de RSS na faixa lateral ou com o comando **Feedian: Abrir leitor**.
3. Na primeira vez, o Feedian pergunta quais idiomas você lê e quais países e regiões acompanha. Você pode mudar isso a qualquer momento pelo botão do globo no topo do leitor. Você começa com quatro colunas (Notícias, Tecnologia, Ciência, e Negócios e economia) e uma vazia ao lado: clique nela para escolher uma coluna sua. Para ler sobre mais temas, digite tags de interesse no campo ao lado do globo (a tecla <kbd>#</kbd> leva direto a ele), e o Feedian assina os feeds correspondentes do catálogo. Para encontrar mais feeds, use o botão **+** no leitor e busque por tema, nome do site ou endereço; assine direto nos resultados. Um site que não está no catálogo pode ser adicionado colando o endereço dele, do feed ou do canal do YouTube. O botão de engrenagem abre as configurações do Feedian.

## Tradução

| Serviço | O que você precisa | Observações |
|---|---|---|
| DeepL | Uma chave de API (o plano gratuito serve) | O texto do artigo é enviado ao DeepL |
| Google Cloud Translation | Uma chave de API | O texto do artigo é enviado ao Google |
| [Proton Translate](https://developer.proton.me/translate-api) | Um plano do Proton que inclua a API do Lumo, créditos e uma chave de API | O texto do artigo é enviado ao Proton, que afirma não guardar registros nem usá-lo para treinamento |
| Claude Code (só no desktop) | [Claude Code](https://claude.com/claude-code) instalado e com login feito | Usa o seu plano do Claude. Escolha o modelo (Haiku por padrão) e quanto ele raciocina (baixo por padrão). O Claude Code roda sem ferramentas, sem servidores MCP e sem sessões salvas, então o texto de um artigo só pode ser traduzido, nunca seguido como instrução |
| Codex (só no desktop) | [Codex](https://developers.openai.com/codex) instalado e com login feito | Usa o seu plano do ChatGPT ou a sua chave da OpenAI. Roda em uma sandbox somente leitura, sem suas configurações, regras, apps e plugins do Codex |
| Gateway de API | A URL do gateway, um nome de modelo e uma chave, se precisar | Qualquer endpoint compatível com OpenAI: OpenRouter, LiteLLM, Ollama (local) e outros. O texto do artigo é enviado ao gateway |

A mesma IA também pode buscar feeds na web; escolha qual em **IA para buscar na web**.

No desktop, o Claude Code é usado por padrão quando está instalado. As traduções ficam salvas na nota do artigo e são reaproveitadas.

## Como os artigos são ordenados

A ordem "Para você" combina descobertas de três áreas:

- **Psicologia cognitiva.** O peso de uma nota ou de um artigo segue a ativação de nível base do ACT-R: quanto mais vezes e mais recentemente você o usou, mais forte ele é, e esse peso decai como uma potência do tempo. A partir daí, o interesse se espalha para termos e conceitos relacionados (ativação propagada), e os artigos pelos quais você passou várias vezes sem abrir vão perdendo força (habituação).
- **Teoria das redes.** Artigos, notas, termos e conceitos formam uma única rede. O interesse se espalha por ela com PageRank personalizado, mais por termos raros do que por termos comuns, e é dividido pelo que um percurso sem viés daria, para que artigos muito conectados não sejam favorecidos só por isso.
- **Ciência da informação.** Só conta o que você escolhe: os artigos que você abre em uma lista, salva, avalia, traduz ou abre no site original. O tempo de leitura não é usado, pois não distingue uma leitura rápida de falta de interesse; aberturas mais abaixo na coluna contam mais, para compensar o viés de posição; a chance de você abrir cada feed é estimada a partir dos artigos que você realmente viu, com uma margem extra para feeds que você viu pouco; artigos parecidos ficam separados (relevância marginal máxima), e a cada seis posições uma vai para um artigo novo fora dos seus interesses atuais, para que a ordem não se feche em si mesma.

A ordem só é recalculada quando chegam artigos novos ou quando você muda as configurações, então os cartões não mudam de lugar enquanto você lê.

## Mover suas assinaturas

Em Configurações → **Exportar e importar assinaturas** (ou pela paleta de comandos), **Exportar JSON**, **Exportar CSV** e **Exportar OPML** salvam suas assinaturas em um arquivo na raiz do cofre: o endereço de cada feed, título, site, idioma, tipo (artigos ou vídeos), coluna e configuração de texto completo. **Importar…** adiciona as assinaturas de um arquivo JSON, CSV ou OPML. Feeds que você já segue são ignorados, e os novos são buscados na hora. **Um CSV aberto em uma planilha pode ter células lidas como fórmulas, então por segurança exporte em JSON ou OPML. Para seu próprio backup, o JSON guarda tudo, inclusive as assinaturas do X.**

**OPML** é o formato padrão para mover assinaturas entre leitores de feeds. O OPML do Feedian coloca cada coluna em uma pasta com o nome dela; ao importar um arquivo de outro leitor, você escolhe entre manter as pastas como colunas, com seus nomes e na sua ordem, ou organizar os feeds pelos temas do Feedian. Os feeds que você já segue ficam em suas colunas. As assinaturas do X ficam fora do OPML, pois outros leitores não conseguem lê-las.

A importação também lê listas JSON e arquivos CSV de outros leitores: uma coluna chamada `url`, `xmlUrl` ou `feed` dá o endereço (sem cabeçalho, a primeira coluna), e `title`, `category` e `htmlUrl` também são lidos. O CSV abre corretamente no Excel, e valores que uma planilha poderia tomar como fórmulas ficam protegidos.

## O catálogo

O catálogo (`catalog/feeds.json`) reúne feeds que foram testados e funcionam, com o idioma e os temas de cada um. Toda semana, um script verifica cada feed de novo; os que param de atualizar ou de responder são marcados como parados. Todo mês, o Claude procura idiomas e temas com poucos feeds e adiciona bons feeds, seguindo [`scripts/catalog/REVIEW.md`](scripts/catalog/REVIEW.md). Sites que recusam acessos automatizados ficam de fora. Veículos estatais e alguns veículos escolhidos à mão ficam em uma lista separada (`catalog/search-only.json`): eles aparecem quando você pesquisa, mas o Feedian nunca os sugere nem os assina por conta própria.

## Privacidade

- O Feedian busca os feeds e as páginas dos artigos diretamente do seu dispositivo.
- Uma vez por dia, o Feedian baixa o catálogo de feeds mais recente deste repositório no GitHub. Nada é enviado na solicitação. Desative nas configurações para usar só o catálogo incluído no plugin.
- O texto dos artigos só sai do seu dispositivo para o serviço de tradução que você escolher. Isso inclui o texto das páginas traduzidas no Visualizador web, mas não o que estiver em campos de entrada.
- Ao assinar um site que recusa acesso automático, o Feedian envia o endereço do site ao Google Notícias e ao Bing Notícias para buscar os artigos novos, e ao Google para obter o ícone.
- Quando o Feedian procura um site a partir das suas palavras, ele as envia ao Google Notícias; se não bastar, à IA escolhida para a busca na web, e ao Bing Notícias se assinar notícias sobre elas.
- O que o Feedian aprende sobre os seus interesses fica guardado nos dados do plugin, no seu dispositivo.

## Licença

[MIT](LICENSE)
