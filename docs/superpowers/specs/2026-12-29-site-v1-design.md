# Planejei, primeira versão: desenho

Situação: direção aprovada em 29/12/2026 (site sem conta, no GitHub Pages, com escolha do período). Itens marcados como "proposta" são escolhas minhas.

## Objetivo

O estudante vê as matérias do curso, simula os próximos semestres e recebe sugestões para até duas áreas, sem criar conta.

**Fica para depois:** login, sincronização entre aparelhos, API, banco, MCP e o convite para conectar uma IA. "Entrar" e "Conectar minha IA" só aparecem quando funcionarem.
**Seria um fracasso se:** o plano salvo sumisse, ou se um dado desconhecido parecesse certo.

## Abordagens

| Opção | Troca | Decisão |
|---|---|---|
| Site estático, plano no navegador | Não sincroniza aparelhos | **Escolhida** |
| Login, API e banco desde já | O GitHub Pages não roda servidor; atrasa o teste da ideia | Segunda versão |
| Só consulta | Sai sem a recomendação | Descartada |

## Telas

1. **Início:** chamada, um botão "Montar meu plano" (ou "Abrir meu plano", se já houver um) e o mascote. Mais nada: a fachada de janelas saiu a pedido do usuário em 29/12/2026, e curso e áreas são escolhidos nas perguntas.
2. **Meu plano:** perguntas, conferência e quadro, como descrito em "Fluxo do plano".
3. **Consulta** (antes "Matérias"), pedida pelo usuário em 29/12/2026: a pessoa escolhe o curso e vê todas as matérias dele numa lista simples, com busca por nome ou código e filtro por setor (DCC, ICEx etc.). O setor vem das letras do código. O nome por extenso só aparece com fonte oficial. Currículo e percurso ficam em "Mais opções". Tocar numa matéria abre o card dela, o mesmo de "Meu plano". Por enquanto, só os cursos ligados ao DCC.

## Fluxo do plano

Pedido pelo usuário em 29/12/2026, no lugar da página única com configuração, cursadas, semestres e sugestões empilhados. Referência clicável: `docs/design/fluxo.html`. Onde ela e este documento diferirem, vale este documento.

**1. Perguntas**, uma por tela, com "Voltar" e o passo atual desenhado no grafo do visto:

- Curso. Em "Computação", mais uma: "Já sabe qual curso quer seguir?", com Ciência da Computação, Sistemas de Informação e "Ainda não sei".
- Período: 1º a 7º ou "Outro", que abre um campo para um número inteiro de 1 a 30.
- Áreas: até duas, ou "Ainda não sei minha área", que sugere primeiro as matérias básicas e gerais.

**2. Conferência,** "Foi assim que você cursou?", para quem está do 2º período em diante:

- Os períodos passados vêm preenchidos com a grade regular. O botão é "Cursei assim", e vira "Confirmar" quando algo muda.
- Dá para tirar e acrescentar matérias e períodos, sem mínimo nem máximo.
- A tela diz o currículo usado. Quem segue outro currículo ou percurso troca ali; a troca refaz os períodos e pede confirmação se algo já tiver mudado.
- O plano só é criado e salvo ao confirmar.

**3. Quadro,** "Meu plano": uma coluna por período, do 1º ao último, com o atual marcado "agora". O campo "Período atual", no resumo do plano, é onde a pessoa escolhe em que período está; a coluna só mostra (pedido do usuário).

- Os períodos futuros começam com a grade regular (decisão do usuário).
- Setas vão do pré-requisito para a matéria que ele libera. Seta fora de ordem fica tracejada, e a matéria diz o que falta. Em repouso elas são bem apagadas. Passar o mouse, focar ou tocar numa matéria destaca todo o caminho até ela. Pré-requisito que falta no plano aparece flutuando e tracejado no período em que caberia, com a seta dele, e a cadeia inteira vem junto: Cálculo III sozinho mostra os Cálculos I e II (pedido do usuário). Entra e sai suavemente, não muda o plano e não empurra nada. Se só outro currículo informa o pré-requisito, o cartão diz isso.
- Cada coluna tem "Adicionar". O X para excluir só existe nos períodos acima do mínimo do curso, e no celular ele sai do cabeçalho, porque não cabe ao lado do nome: lá, excluir fica no menu da alça. O botão "+" vermelho oferece "Matéria" e "Período". O período novo entra vazio no fim, e dá para arrastar qualquer período para outra posição (decisão do usuário).
- Tirar matéria ou período não pede confirmação: a mensagem traz "Desfazer".
- No quadro de colunas, a matéria pode ser arrastada com mouse. Por toque e teclado, a troca é pelo card.
- No computador (a partir de 900 px), o quadro usa a largura toda da janela, com colunas de 17,5rem e vão de 56 px: cabem quatro períodos inteiros em 1366 px e cinco em 1920 px (pedido do usuário). Título e resumo do plano alinham com o quadro. O topo do site vai de borda a borda em todas as telas, para não mudar de lugar na troca. As outras telas seguem com até 1160 px.
- **No celular (até 600 px), duas visões no lugar das colunas** (pedido do usuário), trocadas por "Lista" e "Mapa". Referência: `docs/design/celular.html`. A escolha fica guardada no aparelho; a primeira vez abre na lista.
  - **Lista:** períodos um embaixo do outro, que abrem e fecham. O atual e o próximo começam abertos. Matéria e período são arrastados pela alça, com o dedo ou o mouse; fora da alça, o dedo rola a página. Perto da borda, a página rola sozinha. Parar sobre um período fechado o abre, e soltar nele também vale. Tocar na alça do período abre o menu de sempre. Tocar na matéria abre o card, de onde quem não arrasta troca o período.
  - **Mapa:** uma linha por período, com o código de cada matéria e as setas. Mais de cinco matérias continuam na linha de baixo do mesmo período. Tocar numa matéria acende o caminho dela e mostra, embaixo, nome, carga, período, do que precisa, o que libera e "Ver matéria". Pré-requisito que falta no plano é dito em texto. O mapa não muda o plano sozinho.
  - Avisos, "Desfazer", "+", "Verificar plano" e "Exportar e importar" valem nas duas.
- Não há botão para rever os períodos cursados: eles já estão no quadro (decisão do usuário).
- "Recomeçar" fica no fim da página e pede confirmação.

**4. Card da matéria:** um só, usado em "Meu plano" e na Consulta (pedido do usuário). Abre numa janela, com dois níveis.
- **Primeiro nível:** nome, código, carga e papel no percurso; "Bloqueios", com os pré-requisitos e o que ela desbloqueia; ofertas encontradas; ementa com link para o documento de origem. Dado que falta aparece como não publicado.
- **Só em "Meu plano":** "Já cursei", aviso do que falta cursar, troca de período e "Tirar do plano". A Consulta não lê nem muda o plano.
- **Segundo nível:** o botão "Notas e cursos" troca o conteúdo da mesma janela, com "Voltar". Traz a nota de 0 a 10 em cada área e o papel da matéria em cada curso: obrigatória de qual período, optativa ou fora do currículo. A nota é por área; não existe nota por curso. Matéria de Tópicos mostra a nota de cada tema do semestre mais recente. Atividade sem assunto próprio diz que não recebe nota. Enquanto não houver conferência de uma pessoa do curso, um aviso diz isso.

**5. Adicionar matéria:** busca por nome ou código e, sem busca, esta ordem: base do curso, outras obrigatórias liberadas, sugestões das áreas com a nota e o motivo, tópicos com tema recente das áreas, outras optativas e as que têm pré-requisito faltando. As sugestões passam a morar aqui.

## Regras do plano

- A pessoa informa curso, versão, percurso, até duas áreas e o período em que está.
- O plano guarda em que período cada matéria foi cursada (`past`). O período atual é a quantidade de períodos passados mais um.
- Matéria posta num período passado entra como cursada. "Já cursei" pode ser desmarcado sem tirá-la do lugar: é o caso de quem cursou e não passou. Ela deixa de liberar as outras.
- A grade regular recomeça no menor valor entre o período informado e o período atual depois da conferência. Assim, um período passado a mais só empurra o resto. Obrigatória que ficou para trás não é encaixada sozinha: o quadro conta quantas faltam planejar e ela aparece primeiro em "Adicionar".
- **Período atual:** é um número, escolhido no campo. As colunas antes dele são passado; ele e as seguintes, futuro. Ao avançar, os períodos que viram passado entram como cursados; ao voltar, as matérias dos que viram futuro deixam de contar como cursadas. O que já era passado não muda, nem o "Já cursei" desmarcado. O campo oferece os períodos que existem no quadro. A mensagem conta o que mudou e traz "Desfazer".
- **Mínimo de períodos:** cada currículo tem um, tirado do documento oficial do curso. O quadro sempre mostra do 1º até ele, com colunas vazias se faltarem, e só os períodos depois dele podem ser excluídos: em Ciência da Computação, com mínimo 10, do 11º em diante. Para excluir um do meio, a pessoa o arrasta para o fim. Currículo sem mínimo publicado, como o tronco comum de Computação, não completa colunas e deixa excluir qualquer período, menos o último que restar.
- **Segurar para arrastar:** o período só se solta depois de 1,5 s com a alça pressionada, para ninguém arrastar sem querer (pedido do usuário). Uma barra no cabeçalho enche como líquido enquanto o tempo passa. Mover ou soltar antes desiste, e o toque curto continua abrindo o menu. As matérias não têm essa espera.
- **Mover um período:** só troca a ordem; o período atual continua o mesmo número. A coluna que cruza o "agora" segue a regra acima. Mover nunca cria período. Soltar fora do quadro cancela. Os períodos são renumerados, a mensagem conta o que mudou e traz "Desfazer".
- **Tirar um período passado:** o período atual diminui um, para nenhuma matéria virar cursada por causa disso. A mensagem diz o novo período atual.
- Quem não arrasta usa a alça do período: por toque ou teclado, ela oferece "Mover para antes", "Mover para depois", "Esvaziar período" e, só nos períodos acima do mínimo do curso, "Excluir período", em qualquer tamanho de tela (pedido do usuário). Esvaziar tira as matérias e deixa a coluna; não aparece em período vazio. Nenhum dos dois pede confirmação: a mensagem traz "Desfazer".
- Períodos passados não têm limite na conferência. No quadro, períodos podem ser acrescentados até o máximo do curso. Quem já passou dele vê um aviso e não perde nada.
- Plano salvo antes deste fluxo continua valendo: as cursadas vão para o período delas na grade, e as que não têm período vão para o último período passado.
- Limites encontrados nos textos oficiais: Computação 17, Sistemas 15, Ciência de Dados 15, Matemática Computacional 14, Engenharia de Computação 17. Se um curso futuro não tiver limite publicado, o site permite acrescentar e avisa.
- Pré-requisito vale se foi cursado ou está em semestre anterior. Faltando, gera aviso e não impede.
- Pré-requisito desconhecido gera aviso próprio, diferente de "não tem".
- Carga do semestre: soma das horas conhecidas, com aviso se alguma for desconhecida.
- Sugestões para um semestre consideram os anteriores como cumpridos (proposta).
- Os semestres são identificados pelo período ("5º período"), sem data (proposta).
- Trocar curso, versão ou percurso, ou recomeçar, pede confirmação antes de apagar o plano. A exceção é o curso pretendido de quem está no tronco comum.
- Plano salvo ilegível ou de versão desconhecida: o site guarda uma cópia, avisa e começa outro.

## Verificar plano

Pedido do usuário em 29/12/2026. Segue a função "Verificar consistência" do SIGA, descrita no [manual do Plano de Estudos](https://www.ufmg.br/prograd/arquivos/docs/PlanodeEstudoGrad.pdf) (itens 2.13 e 2.14), a [Resolução CEPE 01/2018](https://www.ufmg.br/prograd/wp-content/uploads/2024/07/ResCepe012018.pdf) (arts. 3º e 4º) e o art. 49 das [Normas Gerais de Graduação](https://www.ufmg.br/prograd/wp-content/uploads/2024/07/ResCepeComp0118.pdf).

Um botão "Verificar plano" no quadro abre a lista do que foi encontrado. Só o período atual e os futuros são verificados; o que já passou é histórico. Dois níveis: **para resolver** (a regra não é cumprida) e **para conferir** (depende de algo que o site não sabe). O site nunca diz "aprovado", "válido" ou "recusado": quem avalia é o colegiado.

| Regra | Nível | Fonte |
|---|---|---|
| Horas do período acima do máximo do curso | resolver | manual, I |
| Horas do período abaixo do mínimo. Não vale para o último período com matérias, em que a pessoa pode pedir só o que falta (art. 4º, parágrafo único) | conferir, porque o Núcleo Geral e outras matérias livres não entram no quadro | manual, II |
| Períodos além do tempo máximo | resolver | manual, III |
| Pré-requisito faltando; não publicado é "conferir" | resolver | manual, IV |
| Obrigatórias de um mesmo período do plano espalhadas por mais de três períodos consecutivos da grade | resolver | manual, V |
| Matéria de um período da grade sem pedir junto a obrigatória atrasada, de período anterior, que já poderia ser cursada | conferir, porque depende da oferta | Resolução 01/2018, art. 3º, § 2º |
| Obrigatória fora do plano | resolver | manual, 2.1 e 2.10 |
| Carga por grupo que a base não consegue confirmar, inclusive Núcleo Geral e Complementar | conferir | manual, 2.14 |

Horas por período (1 crédito = 15 h). O máximo é definido no regulamento do curso (art. 49, § 3º).

| Curso | Mínimo | Máximo | Fonte |
|---|---|---|---|
| Ciência da Computação | 210 | 480 | [regulamento](https://www.ufmg.br/drca/wp-content/uploads/2026/04/CIENCIA-DA-COMPUTACAO.pdf), art. 20, "em todos os percursos" |
| Sistemas de Informação | 210 | 480 | [regulamento](https://www.ufmg.br/drca/wp-content/uploads/2026/04/SISTEMAS-DE-INFORMACAO.pdf), art. 20 |
| Matemática Computacional | 180 | 420 | [regulamento](https://www.icex.ufmg.br/icex_novo/wp-content/uploads/2025/01/Regulamento-MATCOMP-2024.pdf), art. 11; atividades complementares não contam |
| Engenharia de Computação | 225 | 450 | [regulamento](https://www.ufmg.br/prograd/arquivos/cursos/projeto/RegEngenhariaComp), art. 34; 480 no período com o estágio obrigatório |
| Ciência de Dados | 210 | 360 | relatório da versão curricular 2026; regulamento não encontrado |
| Tronco comum | 180 | 480 | [regulamento](https://www.ufmg.br/prograd/wp-content/uploads/2026/11/Regulamento_EFTCC.pdf), art. 7º |

O relatório do currículo 2019 de Ciência da Computação, de 2024, traz 195 e 360. Vale o regulamento, que é mais novo e cobre todos os percursos.

## Exportar e importar

Pedido do usuário em 29/12/2026; entra nesta versão por decisão de 30/12/2026. Tudo acontece no navegador, sem enviar nada a servidor.

**Onde fica.** Botão secundário "Exportar e importar" ao lado de "Verificar plano". Abre uma janela com "Baixar em CSV", "Salvar em PDF" e "Importar CSV". Quem ainda não tem plano encontra "Já tenho um plano salvo: importar CSV" na primeira pergunta.

**CSV.** UTF-8 com BOM, separador `;`, uma tabela só depois do cabeçalho de identificação:

| Parte | Conteúdo |
|---|---|
| Identificação | `Planejei;formato 1`, `Curso`, `Currículo`, `Percurso`, `Entrada` (só do tronco comum), `Áreas` e `Período atual`, uma por linha, com o identificador e, ao lado, o nome por extenso |
| Tabela | `Período;Código;Matéria;Carga;Situação`, uma linha por matéria, na ordem do quadro |

- Planilhas mudam `01` para `1` e `01-02` para data. Por isso todo identificador leva uma palavra junto: `currículo 2024`, `percurso 01-02`, `período 4`.
- Período vazio tem uma linha sem código. Cursada fora do quadro tem o período `fora do quadro`.
- A importação usa os identificadores e os códigos. Nome e carga são só para leitura.
- O arquivo é dado não confiável: até 200 KB, mesma validação do plano salvo, e curso, currículo, percurso e áreas precisam existir na base. Matéria fora da base entra e aparece com o aviso de sempre.
- Texto que uma planilha leria como fórmula (`=`, `+`, `-`, `@`, tabulação) sai neutralizado.
- Antes de trocar, a janela mostra curso, currículo, período atual e quantas matérias vêm. Havendo plano, avisa que ele será substituído. Depois da troca, "Desfazer".

**PDF.** Só exporta. Segue `docs/design/plano-pdf.html`: A4 deitado, cinco períodos por linha, sempre no tema claro, com o título "Plano de Estudos". Sai pela impressão do navegador, sem biblioteca nova; a pessoa escolhe "Salvar como PDF". Plano comprido continua em outra página, sem cortar matéria ao meio.

## Tronco comum em Computação

Decidido em 29/12/2026. Desde o SiSU 2025, Ciência da Computação e Sistemas de Informação têm entrada única. O tronco comum dura três períodos, com 900 h obrigatórias, e a escolha entre os dois cursos é livre ([regulamento](https://www.ufmg.br/prograd/arquivos/cursos/projeto/RegTroncoCom_SI_CC.pdf), arts. 3º, 19 e 20). Na base, os três primeiros períodos dos currículos 2024 são idênticos: 15 matérias, 900 h e os mesmos pré-requisitos.

- A lista de cursos ganha "Computação". Só nela aparece o seletor "Curso pretendido": "Nenhum ainda" (padrão), "Ciência da Computação" e "Sistemas de Informação".
- "Nenhum ainda": o plano cobre só as 15 matérias do tronco. Depois da última coluna, a tela convida a escolher um curso pretendido para simular o resto.
- Com um curso pretendido, o plano usa o currículo 2024 dele, com percurso e sugestões.
- Ao sair de "Nenhum ainda", os períodos seguintes ganham as obrigatórias do curso escolhido que ainda não estão no plano. A grade continua do 4º período do plano ou do atual, o que vier depois, um período por coluna. Entre os dois cursos, nada é preenchido sozinho.
- Trocar o curso pretendido não pede confirmação nem apaga nada: matérias cursadas, semestres, período e áreas continuam. Matéria que não faz parte do novo currículo fica no plano, com aviso.
- Se o plano tiver mais semestres que o limite do novo curso, nenhum é apagado; a tela avisa e não deixa acrescentar outros.
- Quem escolhe direto Ciência da Computação ou Sistemas de Informação segue como antes, sem o seletor.
- O site não recomenda um dos cursos e não explica o pedido oficial de opção: indica o colegiado.

## Visual

Brandbook v1.4 e `brand/tokens.css`. Sem a logo da UFMG: o topo diz "para cursos da UFMG" em texto. Um botão vermelho por tela, até uma cena do mascote por tela (o quadro só tem a do plano concluído), toque mínimo de 44 px, estado com cor, ícone e palavra. Tema segue o sistema e pode ser trocado no topo.

## Movimento

O site deve parecer vivo sem atrasar ninguém. Cada animação tem um destes motivos: responder ao toque, mostrar de onde algo veio e para onde foi, suavizar uma troca brusca, explicar o pré-requisito ou comemorar.

- Só CSS e recursos do navegador, sem biblioteca.
- **Abertura:** o grafo do visto se forma, o nome aparece e a logo vai para o topo, em cerca de 3 s. Aprovada pelo usuário em 29/12/2026. Toca uma vez por visita, na tela inicial; toque, clique ou tecla pula. Não toca com movimento reduzido.
- **Troca de tela:** a atual sai em 220 ms e a nova entra em 480 ms, com `cubic-bezier(.32, .72, 0, 1)`. Antes, a troca era brusca.
- **Botões que surgem depois de uma ação** (menu do "+", menu da alça, "Desfazer" e outros) entram com um "pop" suave, pedido pelo usuário: crescem de 0,9 a 1 com opacidade, a partir do botão que os abriu, em 200 ms com `cubic-bezier(.34, 1.3, .64, 1)`, e 35 ms entre um e outro. Saem em 120 ms, sem passar do ponto. Já aceitam toque durante a animação.
- Outras durações: 150 ms no toque e no hover, 220 ms nas trocas pequenas, até 480 ms ao mover matéria no quadro. A comemoração chega a 600 ms, uma vez.
- O que se move usa `transform`, `opacity` ou `clip-path`. Cor pode mudar com transição. Altura, só ao abrir e fechar detalhes.
- O plano é salvo e o foco muda na hora; a animação vem depois e pode ser interrompida.
- Hover só em aparelho com mouse. Nada importante aparece só no hover.
- Com `prefers-reduced-motion`, nada anda, cresce ou gira.
- Ficam sem animação: resultados durante a digitação, navegação por teclado entre itens, efeitos ligados à rolagem e movimento em repetição, inclusive do Nó.

## Antes de publicar

- Alguém do curso revisar a classificação das optativas por área.
