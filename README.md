# Gerenciador de Builds D4

Programa local para guardar, editar e acompanhar builds de Diablo 4, com importação do Maxroll e do Mobalytics.

## Baixar e usar
1. Baixe o [GerenciadorBuildsD4.zip](../../raw/versoes/GerenciadorBuildsD4.zip) da última versão e extraia para uma pasta sua.
2. Abra `GerenciadorBuildsD4.exe`. Ele roda em janela própria, usando o WebView2 que já vem no Windows 10 e 11.

O Windows pode mostrar um aviso porque o programa não tem certificado pago: "Mais informações" > "Executar assim mesmo".

**Atualizações são obrigatórias.** Quando sai uma versão nova, o programa avisa ao abrir e só continua depois de um clique em "Atualizar agora": ele baixa, confere a assinatura, se troca e abre de novo. No meio do jogo ele espera você parar de acompanhar. Sem internet, ou se a troca falhar, dá para continuar com a versão que você tem. Builds e personagem não são tocados.

- **Guias do Maxroll:** tier list de endgame em faixas, como no site; leveling em separado (sem tier list no site, mostra os guias por classe); e a lista completa. Abra a build como prévia e salve a que quiser.
- **Habilidades e excelência (na build e em Meu personagem):** árvore e tabuleiros desenhados como no jogo (`web/mapa.js`), com zoom, arraste e descrição de cada ponto. Posições, ícones e atributos vêm do catálogo.
- **Imagens:** itens e ícones de classe vêm do Maxroll na primeira vez e ficam na pasta de cache.
- **Maxroll por link:** cole o link do guia ou do planner.
- **Atualizar do Maxroll:** no alto da build. Busca o guia de novo, mostra o que mudou e só troca se você aceitar. Mantém marcas, notas, etapas criadas por você e peças editadas à mão, e dá para desfazer (`web/atualizar.js`).
- **Mobalytics:** o site bloqueia programas. Abra a build, Ctrl+U, Ctrl+A, Ctrl+C e cole em Importar.
- As builds ficam em `%AppData%\GerenciadorBuildsD4\builds`, um arquivo por build. Erros ficam em `erros.log`, na pasta acima dessa.

Na primeira abertura, três passos (`web/tela-inicio.js`): escolher a classe, escolher a build e ligar **Acompanhar o jogo**.

**Relatar problema**, no fim do menu, abre no navegador uma página de [issue](../../issues) já preenchida com a versão, a tela aberta e os últimos erros (`relato.go`, `web/relato.js`). Os dados aparecem antes na tela, sem o nome da pessoa no computador, e-mail ou nome de personagem, e só são enviados quando a pessoa confirma no GitHub.

## Meu personagem

- **Prints:** passe o mouse no item, Win+Shift+S, recorte a descrição e cole com Ctrl+V. A leitura é feita no próprio computador (Tesseract).
- **Ouvir o jogo** (no menu "…" do personagem): lê o registro do leitor de tela NVDA (`%TEMP%\nvda.log`, nível entrada/saída). Só as falas são usadas. Nesse nível o NVDA também registra as teclas digitadas, então volte ao nível informação depois de usar.
- **Assistente:** compara equipado e inventário com a build e lista os próximos passos. Regras fixas, sem internet.
- **Equipado:** tela Personagem como a do jogo (`web/boneco.js`): espaços nas laterais, inventário em grade e a descrição ao passar o mouse ou clicar. A descrição mostra primeiro todos os afixos da peça em uso ("Sua peça tem") e depois só o que falta para a build.
  Gemas e runas aparecem em cima do desenho (`web/tela-engastes.js`): acesa, já está na sua peça; apagada, a build pede; círculo preto, engaste vazio. O jogo não escreve o nome da gema, só o efeito, e o número dele diz qual é. Itens lidos antes desta versão precisam que o mouse pare neles de novo no jogo. A leitura de runas dentro de um item ainda não foi conferida com um print de verdade.
- **Leituras tortas:** um item novo só é guardado se duas leituras, em tamanhos diferentes, derem igual (uma terceira desempata). O nome e o tipo são conferidos com as palavras que o jogo usa (`cat.words`): letra errada é consertada, e o que não existe não é guardado. Uma leitura ruim de uma peça já anotada não vira outra peça.
- **Limpar inventário** (`web/tela-limpeza.js`): fica nas abas Inventário e Equipado. Marca de uma vez tudo, leituras estranhas, repetidos, os que não melhoram nenhuma build ou os mais antigos (no jogo cabem 33), e dá para desfazer.
- **O que saiu do inventário:** com Acompanhar o jogo ligado, basta abrir o inventário sem o mouse em cima de uma peça (ou colar um print da tela inteira assim). O programa conta os 33 espaços ocupados (`web/bolsa.js`, `bolsa.go`), reconhece o desenho das peças que já viu ali e marca as da lista que não estão mais lá. Só tira com a sua confirmação. Vale para as abas Equipamento e Talismã.
- **Números dos afixos:** ao lado de cada afixo aparece quanto falta para o máximo ("20 de 22"), quando o jogo mostra a faixa. Duas peças com os mesmos afixos são comparadas pelos números, e o conselho diz o que sobe e o que desce.
- **Descrição dos aspectos** (`web/poder.js`): embaixo do nome aparece o que o aspecto faz, na peça em uso, no que falta, no inventário, na página da build e no Códice. Os números vêm dos arquivos do jogo ([d4data](https://github.com/DiabloTools/d4data), licença MIT) e vão do aspecto mais fraco ao mais forte de um item ancestral. Fica "X" quando o número depende do personagem ou não dá para saber. Colar e arma de duas mãos avisam que o valor costuma ser maior.
- **Cidade** (`web/cidade.js`, tela em `web/tela-cidade.js`): tudo o que fazer na cidade em uma viagem só, separado por quem atende (Ferreiro, Ocultista, Joalheiro, Provedor de Curiosidades). Marcar como feito já atualiza a peça, e a última marca pode ser desfeita. Com três coisas ou mais, vira um cartão só em O que fazer agora.
- **Defesa** (`web/defesa.js`, em Equipado): soma armadura, vida e resistências das peças lidas e diz qual resistência está fraca e em qual peça melhorar. Um print da tela de atributos do jogo dá os números finais. Essa leitura só foi testada com imagens montadas.
- **Maximizar** (`web/maximizar.js`, em Equipado): em qual peça gastar primeiro os materiais da maximização, do nível 70 em diante, e por que esperar nas outras. A qualidade ("12/25") é lida da descrição do item ou digitada.
- **Glifos** (`web/glifos.js`, em Excelência): nível de cada glifo da build e qual subir primeiro, pela conta dos pontos da build que entram no alcance nos níveis 15 e 46. O nível vem de um print do glifo ou é digitado.
- **Códice** (`web/codice.js`): os aspectos que você já tem no Códice do Poder, marcados à mão. O Assistente diz quais já dá para imprimir, qual peça do inventário desmanchar, e o conselho deixa de mandar vender a peça com um aspecto que a build pede. Um aspecto que aparece em uma peça já lida é marcado sozinho, porque só pode ter vindo do Códice. A tela do Códice ainda não é lida do jogo.
- **Força do aspecto** (`powerNums` e `powerGap` em `web/personagem.js`): lê o número do aspecto na peça e mostra de quanto a quanto ele vai. Peça com o mesmo aspecto e número maior nunca vira "pode vender", e o conselho manda desmanchar se ela melhorar o Códice. Quando um dos números não foi lido, o programa diz isso em vez de decidir.
- **Ler o Códice do print** (`web/codice-print.js`): na aba Códice, cole o print da tela do jogo. O programa lista os aspectos cujo nome ou efeito achou, e só marca os que a pessoa escolher, porque a tela do jogo também mostra os que ela não tem. Feito sem um print real do Códice: falta conferir com um.
- **Mudar de etapa** (`web/etapa.js`, conta em `nextStage`): avisa no Assistente, em O que fazer agora e uma vez por cima do jogo quando os itens combinam mais com uma etapa adiante da mesma build (5 pontos ou mais), ou quando a de agora passou de 95%. Só troca se a pessoa aceitar.
- **Versão nova** (`rede.go`, `trocar.go`, `web/trocar.js`): ao abrir e a cada 20 a 30 minutos, o programa lê `versao.json` do [ramo `versoes`](../../tree/versoes) deste repositório, onde ficam os arquivos prontos. Nada sobre a pessoa é enviado. Só aceita aviso e zip assinados com a chave deste programa. Um zip novo na pasta Downloads também serve. Clicar no número da versão procura na hora ou deixa escolher o arquivo.
- **Árvore inteira de uma vez:** com a árvore de habilidades aberta no jogo (ou em um print dela), olha as ligações vermelhas (`web/arvore.js`) e anota os aprimoramentos comprados e os pontos devolvidos que aparecem na tela, sem precisar parar o mouse em cada um. O grau de uma habilidade ainda vem da descrição dela. As árvores das classes são parecidas, então a primeira leitura pede para parar o mouse uma vez em uma habilidade, para confirmar que é a deste personagem. Ao vivo, um ponto só é tirado depois de duas imagens iguais.
- **Acompanhar o jogo** (no alto do menu, em qualquer tela): enquanto ligado, captura a imagem da janela do Diablo IV e lê a descrição do item ou da habilidade em que o mouse parar e os tabuleiros de excelência abertos na tela. Não lê a memória do jogo nem envia teclas. O item com a faixa EQUIPADO é atualizado sozinho quando duas leituras concordam; os outros vão para conferência. Precisa de janela ou tela cheia sem borda.
- **Peso no computador:** a captura reaproveita a mesma memória e procura de novo só quando a imagem muda (`olhar.go`, `tela.go`). Depois de 5 segundos sem mexer no teclado nem no mouse, olha uma vez por segundo. Os leitores de texto que ficam parados são dispensados, e todos saem quando o acompanhamento para. A mesma imagem não é lida duas vezes. Com o jogo na frente, o programa e a janela dele ficam com prioridade abaixo do normal, então o jogo usa o processador primeiro (`prioridade_windows.go`).
- **Histórico:** anota com data e hora trocas, encantos, excelência e habilidades (até 400 linhas por personagem).
- **Conversar:** o que o programa já sabe, ele responde na hora e exato, sem IA: eventos, chefes, onde achar um item, o que falta em uma peça, o que vender, próximos passos (`web/saber.js` entende a pergunta, `web/dados-ia.js` monta a resposta). Também explica as partes do jogo ("o que é o Fosso?", "como faço têmpera?") com `web/guia-jogo.js`, escrito a partir dos tutoriais do jogo (d4data). Preço de troca ele não sabe, e mostra onde ver. O que ninguém sabe responder não vai para a IA. Qualquer mudança no personagem pede confirmação.
- **IA, só quando a pessoa pede** (botão "Perguntar isso à IA", ou a pergunta começando com "IA"): um botão baixa o motor ([llama.cpp](https://github.com/ggml-org/llama.cpp), versão oficial fixa) e o modelo Qwen3.5 4B em `%AppData%\GerenciadorBuildsD4\ia`, conferidos por SHA-256. Roda só no PC, em `127.0.0.1`, com chave sorteada a cada vez, prioridade baixa e metade dos núcleos. Liga na primeira pergunta para ela, desliga depois de 5 minutos parada e fecha junto com o programa. Recebe só os dados que a pergunta pede. Pode errar: em teste, o modelo não soube dizer quando os dados não respondiam à pergunta, por isso não responde sozinho.
- **Perguntar dentro do jogo:** com o Diablo IV na frente, **F9** abre uma caixa por cima dele (`pergunta_windows.go`). Enter envia, Esc fecha, e a resposta aparece no aviso. Vale com Acompanhar o jogo ligado ou com a IA instalada. O jogo não pausa. Em **Opções** dá para trocar a tecla, ouvir as respostas e usar a placa de vídeo.
- **Ollama:** se já houver um modelo no Ollama do PC e nenhum instalado pelo programa, a conversa usa o dele (`127.0.0.1:11434`).
- **Comércio:** listas de compra e venda, anúncio pronto em inglês, avaliação de anúncio por print e histórico. O diablo.trade só é aberto no navegador; o programa não baixa nada dele.
- **Excelência:** lida da tela pela forma dos tabuleiros (web/tabuleiro.js) ou de um print da tela inteira. Só mexe nos pontos visíveis e descobertos. Dá para corrigir à mão.
- **Nível:** sai do número no losango à esquerda da barra de experiência, reconhecido pelo formato dos algarismos do jogo. Precisa de duas imagens iguais, nunca baixa sozinho e para quando já há pontos de excelência. Corrigir à mão ensina a troca.
- **Habilidades:** o grau vem da descrição ("Grau 5/15"), com duas leituras iguais. Os graus que vêm de itens ("Contribuição de itens: 2") ficam à parte e não contam como pontos. Se o número está azul e a linha dos itens não foi lida, o programa não anota. A habilidade fica pronta quando chega aos pontos da build.

## Eventos, avisos e backup

- **Eventos** (menu da esquerda): Maré Infernal, chefe mundial e Legião, com contagem, hora local, região e nome do chefe, e o mapa do jogo com os pontos exatos. É tudo calculado no computador, sem internet, pelo relógio do Windows.
  - Certo: os horários. Previsão: a região da Maré e o nome do chefe. O jogo só revela a arena do chefe 1 hora antes, no mapa; o que você marcar em "No mapa do jogo" vale mais que a previsão e acerta as próximas.
  - Com **Acompanhar o jogo** ligado, basta abrir o mapa no jogo: o programa encaixa a tela no mapa dele (`web/olho-mapa.js`), acha o ícone do chefe, as áreas vermelhas da Maré, a caveira do altar e os dois lugares da Legião (o comum e o da expansão), e marca sozinho. Print antigo com uma Legião que já começou não muda a próxima. Também lê um print colado com Ctrl+V. Na dúvida não marca. O nome do chefe ainda é marcado à mão.
  - As regras são da temporada 16. Se uma atualização mudar os horários, mudam em `web/eventos.js`.
- **Avisos por cima do jogo**: canto da tela, sem receber cliques e sem mexer no jogo. O Diablo IV precisa estar em janela ou em tela cheia sem borda. Em **Avisos** você escolhe o canto, o som, quantos minutos antes e testa.
  - Cada item lido que não está em uso ganha um conselho: guardar, guardar para outra etapa, olhar antes de vender ou pode vender. "Pode vender" só sai quando duas leituras dão o mesmo item, e nunca para únicos ou itens com afixo maior.
- **Metas da sessão** (no Assistente): até 3 coisas que mais aproximam da build. Só contam como feitas quando a leitura do jogo mostra.
- **Limpar inventário** (na aba Inventário): tira vários itens da lista de uma vez, com Desfazer. Não muda nada no jogo.
- **Backup** (no menu "…" do personagem): salva tudo em `Documentos\Backups Diablo 4`. O programa também guarda uma cópia por dia, em `%AppData%\GerenciadorBuildsD4\copias`, e fica com as 10 últimas.

## Mapa, Únicos por chefe e Curiosidades

- **Mapa:** o mapa do jogo, com ícones desenhados como os do jogo (`web/icones-mapa.js`) e 643 pontos fixos (altares, masmorras, adegas, fortalezas, pontos de teleporte, covis, Provedores de Curiosidades) e os locais dos eventos. Mostra e esconde cada tipo, busca por nome em português ou inglês, conta por região o que falta e aceita marcar como feito. As marcas ficam em `%AppData%\GerenciadorBuildsD4\mapa` e entram no backup.
  - Com **Acompanhar o jogo** ligado, abrir o mapa no jogo também guarda quais teletransportes estão liberados ou fechados e marca as fortalezas conquistadas (`places` em `web/olho-mapa.js`, regras em `web/rota.js`). Uma fortaleza só é marcada com prova: o teletransporte dela já aparece, ou a caveira que estava ali sumiu com outras ainda na tela. Se a caveira voltar, desfaz só o que o programa marcou. Os ícones foram conferidos em três prints, no zoom mais usado; em outro zoom, na dúvida não marca.
  - **Rota dos altares:** escolha a região e o mapa mostra um caminho curto pelos altares e fortalezas que faltam, com o teletransporte de onde sair. As distâncias são em linha reta, sem contar montanha e rio.
- **Únicos por chefe:** a lista de cada chefe por classe e por peça, a chave que abre o prêmio, o troféu e o covil no mapa. "Faltam na sua build" diz em qual chefe ir primeiro. As listas são da temporada 16, do [OP.GG](https://op.gg/diablo4/boss-loot-tables) e do [D4Guides](https://d4guides.gg/en/bosses), cruzadas; o que só um lista vem marcado. Nenhum publica a chance de cada item.
- **Meu diário** (aba de Únicos por chefe): cada prêmio aberto, o que caiu e as chaves. Mostra a sua taxa por chefe; a porcentagem só aparece a partir de 20 prêmios.
- **Escolhas da classe** (uma aba com o nome delas: Encantamentos, Bênçãos Espirituais, Técnica de armas, Especialização, Livro dos Mortos, Salão Espiritual, Juramento, Estilhaços de Alma): o que a etapa da build pede, o que você usa e o que falta, com o nível em que cada espaço abre. No Mago, com o programa acompanhando, os dois círculos são lidos sozinhos quando você abre as Habilidades no jogo; um print dessa tela também serve. Nas outras classes, clique no que você usa.
- **Mercenários:** o mesmo desenho do Maxroll, por etapa: contratado, reforço, a habilidade dele e a sua que o chama, e o caminho em vermelho. ✓ verde é o que você marcou que já tem.
- **O que fazer agora:** junta eventos próximos, chaves, próximo ponto e o que falta na build em uma lista curta, com o motivo e o botão de cada coisa.
- **Curiosidades:** escolha os aspectos e veja em qual peça gastar os óbolos. A chance é calculada com os arquivos do jogo 3.3.1 (quais aspectos cada peça pode trazer e o preço de cada peça). Quantos itens do Provedor vêm lendários a Blizzard não publica; a conta supõe que isso é igual em todas as peças.
- Os dados ficam em `web/pontos-dados.js`, `web/unicos-dados.js` e `web/curiosidades-dados.js`. Uma temporada nova pede dados novos.

## Desenvolver
- Compilar: `GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui -X 'main.version=25/12 10:20' -X main.stamp=202612251020" -o dist/GerenciadorBuildsD4.exe .`
- Publicar uma versão: escreva o que mudou em `novidades.txt` e rode `sh tools/publicar.sh`. Ele compila, assina com `chave-da-versao.key` e envia os arquivos para o ramo `versoes`. Essa chave fica fora do repositório e não pode ser publicada nem perdida: sem ela, os programas já instalados recusam a versão nova e cada pessoa precisa baixar o zip à mão.
- Ícone e manifesto: `go-winres make --arch amd64 --in winres/winres.json` (gera o `.syso`)
- Fora do Windows, `go run .` abre a tela no navegador, para desenvolver.
- Testar: `go test ./...` e `node --test test/importar.test.js` (com `MAXROLL=1`, testa também com guias reais)
- Atualizar os nomes do jogo após um patch: baixe o Diablo4Companion e rode `python tools/gerar_catalogo.py <pasta>/D4Companion/Data`, depois compile.
  Depois rode `python tools/acrescentar_jogo.py <pasta com data.json, ptbr.json e enus.json>` (tabuleiros, habilidades e imagens) e `python tools/engastes.py <a mesma pasta>` (gemas e imagem das runas) e, por último, `python tools/nomes.py <a mesma pasta>` (palavras dos nomes de itens). Para os números dos aspectos: `python tools/numeros_aspectos.py <pasta>/D4Companion/Data <pasta para baixar os arquivos>`.

Nomes de itens e afixos: [Diablo4Companion](https://github.com/josdemmers/Diablo4Companion), licença MIT. Projeto de fã, sem ligação com Blizzard, Maxroll ou Mobalytics.

Leitura de imagens: [Tesseract.js](https://github.com/naptha/tesseract.js), licença Apache 2.0. Amostras de teste: [d4lf](https://github.com/d4lfteam/d4lf), licença MIT.

Fonte dos títulos: [Grenze](https://github.com/Omnibus-Type/Grenze), licença SIL OFL 1.1.

Os horários dos eventos vêm do projeto [d4-tracker](https://github.com/RadMageIRL/d4-tracker), de RadMageIRL, licença MIT (`LICENSE-d4-tracker.txt`).

O mapa e os pontos exatos dos eventos vêm do projeto [d4data](https://github.com/DiabloTools/d4data), de blizzhackers, licença MIT (`LICENSE-d4data.txt`), dados da versão 3.3.1.74542 do jogo. A arte do mapa e os nomes do jogo são da Blizzard Entertainment.
