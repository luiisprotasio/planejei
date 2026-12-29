# Recomendação de matérias por perfil: desenho

Situação: recomendação e os sete perfis aprovados em 29/12/2026. A etapa final (MCP e pop-up) foi pedida na mesma data; os detalhes dela são proposta.

## Objetivo

Ajudar estudantes dos cursos do DCC a escolher matérias ao montar o plano de estudos.
O estudante informa curso, versão, percurso e um ou dois perfis; o sistema ordena as opções e explica cada uma.

**Não faz:** montar o plano sozinho, garantir oferta ou vaga, substituir o colegiado.
**Seria um fracasso se:** sugerisse sem dizer o motivo, ou escondesse que um dado é desconhecido.

## Abordagens

| Opção | Troca | Decisão |
|---|---|---|
| Áreas curadas | Previsível; exige revisão humana | **Escolhida** |
| Semelhança entre ementa e perfil | Pouco trabalho; só 204 de 453 matérias têm ementa | Descartada |
| IA na consulta | Texto livre; custo e justificativa inventada | Descartada como motor da ordenação; a IA do estudante entra pelo MCP e usa as mesmas regras |

## Notas por área

Decidido em 29/12/2026, no lugar dos pesos e dos três níveis de afinidade. Com três níveis, dezenas de matérias empatavam e "Tópicos" passava na frente por ser ofertada todo semestre.

Cada optativa tem uma nota inteira de 0 a 10 em cada uma das sete áreas que o estudante escolhe: Engenharia de Software; Dados e IA; Sistemas, Redes e Segurança; Pesquisa e Teoria da Computação; Matemática; Produto, Gestão e Empreendedorismo; Hardware e Embarcados.

| Nota | Quer dizer | Exemplo |
|---|---|---|
| 10 | É a própria área: quem segue a área cursa | Mineração de Dados em Dados e IA |
| 9 | Assunto central da área | Recuperação de Informação em Dados e IA |
| 7 e 8 | Parte da área ou ferramenta muito usada nela | Análise de Regressão em Dados e IA |
| 4 a 6 | Ajuda de verdade: é base da área ou é usada nela, mas o foco é outro | Cálculo III em Pesquisa e Teoria; Pesquisa Operacional em Dados e IA |
| 2 e 3 | Relação distante: um conceito, método ou ferramenta em comum | Aprendizado de Máquina em Engenharia de Software |
| 1 | Ajuda pouco, como formação geral: é o piso de quase toda matéria | Cálculo I em Produto |
| 0 | Exceção rara: não ajuda em nada, com motivo escrito na PR | Libras em Hardware e Embarcados |

A nota sai do nome e da ementa, quando há ementa. Ela mede quanto a matéria ajuda quem segue a área, como assunto ou como base (correção do usuário em 29/12/2026: é muito difícil uma matéria não ajudar em nada). Frequência de oferta e dificuldade não entram.

- **A generosidade fica embaixo:** vale de 0 a 6. Nota 7 ou mais continua exigindo que a matéria seja parte da área, senão as sugestões voltam a empatar.
- **"Pesquisa e Teoria" são duas coisas:** teoria da computação (algoritmos, lógica, prova) e fazer pesquisa (base matemática, estatística, experimento, método científico, escrita). Ajudar em uma já conta.
- **Matérias da mesma família têm notas parecidas:** Cálculos entre si, Probabilidades entre si, Físicas entre si. Diferença maior que 1 na mesma área precisa de motivo na ementa.
Atividades como estágio, monitoria e iniciação científica não recebem nota.

## Uma ou duas áreas

O estudante escolhe uma ou duas áreas, com o mesmo peso (decidido em 29/12/2026). Com três ou mais, quase tudo seria recomendado.

| Faixa | Uma área | Duas áreas |
|---|---|---|
| Destaque | 9 ou 10 | 9 ou 10 em alguma, ou soma acima de 16 |
| Boa opção | 7 ou 8 | 7 ou 8 em alguma, ou soma de 12 ou mais |
| Relacionada | 4 a 6 | 4 a 6 em alguma |
| Fora das sugestões | até 3 | até 3 nas duas |

## Base do curso

Pedido do usuário em 29/12/2026: nos primeiros períodos, as matérias de base vêm em primeiro. A lista é uma proposta nossa, fica em `data/base.json` e só tem obrigatórias do 1º ao 3º período do currículo atual.

| Curso | Base |
|---|---|
| Todos | PDS I (DCC203), PDS II (DCC219), Introdução à Lógica Computacional (DCC638), Matemática Discreta (DCC216), Estrutura de Dados (DCC221) |
| Matemática Computacional, também | Cálculo I, II e III (MAT001, MAT039, MAT002), Geometria Analítica e Álgebra Linear (MAT038), Álgebra Linear I (MAT048) |
| Ciência de Dados, também | Fundamentos de Ciência de Dados (ICE071), Cálculo I e II (MAT001, MAT039), Geometria Analítica e Álgebra Linear (MAT038), Estatística Básica (EST229), Probabilidade (EST241) |
| Engenharia de Computação, também | Cálculo I (MAT001), Cálculo de Várias Variáveis (MAT042), Geometria Analítica e Álgebra Linear (MAT038), Análise de Circuitos Elétricos I (ELE064), Sistemas Digitais (ELT124) |

A base não depende das áreas escolhidas. Matéria de base que falta no plano continua em primeiro em qualquer período: quem deixou Cálculo I para trás também a vê no topo.

## Regras

1. **Candidatas:** matérias do percurso ainda não cursadas nem já planejadas.
2. **Obrigatórias:** lista própria, por período sugerido. O perfil não as altera.
3. **Pré-requisitos:** não cumprido = "ainda bloqueada", mostrando o que falta. Desconhecido = aviso, sem bloquear.
4. **Faixa:** pela tabela acima.
5. **Ordem:** faixa; dentro dela, primeiro as que têm oferta recente ou histórico desconhecido; depois a maior nota somada à metade da outra; depois quantas matérias das duas primeiras faixas ela destrava; depois frequência de oferta; por fim, código.
6. **Oferta:** proporção dos semestres registrados e padrão par/ímpar. Matéria DCC que não aparece em nenhum semestre registrado fica no fim da sua faixa, com aviso. Matéria de outro departamento = "sem histórico", sem perder posição por isso.
7. **Grupos:** se a carga máxima do grupo já foi atingida, a matéria vai para o fim com aviso.
8. **Tópicos:** ficam em lista própria, depois das outras sugestões, porque o tema muda a cada semestre. Contam só os temas do semestre mais recente em que a matéria foi ofertada, e vale o melhor tema sozinho: com duas áreas, as notas somadas são do mesmo tema.
9. **Explicação:** cada item diz a nota em cada área escolhida, os motivos e os avisos gerados pelas próprias regras.

## Partes

- `data/fit.json`: notas das matérias e dos temas, com marca `reviewed`.
- `data/profiles.json`: as sete áreas.
- Função pura `recommend(catalog, areas, profiles, student)` em TypeScript, sem rede nem banco.
- Testes: um e dois perfis; pré-requisito cumprido, faltando e desconhecido; ordem; grupo cheio; matéria sem histórico;
  todo perfil com ao menos cinco opções nas duas primeiras faixas em cada curso, ou uma exceção registrada.

## Limites

- As obrigatórias também recebem nota, só para aparecer no card da matéria: nota não muda a ordem nem a lista de obrigatórias.
- Há 364 optativas distintas nas versões atuais. As primeiras notas são dadas por IA, conferidas por outra, e ficam como não revisadas até uma pessoa do curso conferir.
- O perfil Matemática varia por curso: disciplinas MAT optativas são 15 em Computação, 16 em Sistemas, 4 em Dados,
  de 18 a 23 em Matemática Computacional e 3 em Engenharia de Computação. Em Dados, o perfil se apoia mais em estatística (26 EST).
- O histórico cobre só a lista do DCC, então quase nada de Matemática e Estatística tem frequência.
- As telas do site ficam para um desenho próprio.

## Etapas

1. Recomendação: áreas, perfis e função `recommend` (este desenho).
2. Site: telas e plano por semestre (desenho próprio).
3. MCP e pop-up, por último, porque dependem das duas anteriores.

## Etapa final: servidor MCP e pop-up

Substituído pelo desenho em `2026-12-29-site-e-mcp-design.md`, que inclui login e edição do plano pela IA.
