# Como funcionam as notas por área

No Planejei, quase toda matéria tem uma nota de 0 a 10 em sete áreas. O site usa essas notas para escolher e ordenar as sugestões das áreas que você marcou.

A nota responde a uma pergunta: **quanto esta matéria ajuda quem quer seguir esta área?** Ela não diz se a matéria é boa ou difícil.

> **As notas são um ponto de partida, e sugestões são bem-vindas.** As primeiras foram dadas por IA com os critérios desta página, e outra IA conferiu. Ninguém do curso revisou uma por uma ainda. Achou alguma estranha? [Sugira outra nota](https://github.com/luiisprotasio/planejei/issues/new?template=area_score.yml).

## As áreas

- Engenharia de Software
- Dados e IA
- Sistemas, Redes e Segurança
- Pesquisa e Teoria da Computação
- Matemática
- Produto, Gestão e Empreendedorismo
- Hardware e Embarcados

"Pesquisa e Teoria da Computação" junta duas coisas: a teoria (algoritmos, lógica, provas) e o trabalho de pesquisa (base matemática, estatística, experimentos, escrita). Ajudar em uma delas já conta.

## O que cada nota quer dizer

| Nota | Quer dizer | Exemplo |
|---|---|---|
| 10 | É a própria área | Mineração de Dados (DCC057) em Dados e IA |
| 9 | Assunto central da área | Recuperação de Informação (DCC076) em Dados e IA |
| 7 e 8 | Parte da área, ou ferramenta muito usada nela | Análise de Regressão (EST035) em Dados e IA |
| 4 a 6 | Serve de base ou é usada na área, mas o foco é outro | Pesquisa Operacional (DCC035) em Dados e IA |
| 2 e 3 | Tem um conceito, método ou ferramenta em comum | Mineração de Dados (DCC057) em Engenharia de Software |
| 1 | Ajuda pouco, como formação geral | Cálculo Diferencial e Integral I (MAT001) em Produto, Gestão e Empreendedorismo |
| 0 | Não ajuda na área. É raro | Fundamentos de Libras (LET223) em Hardware e Embarcados |

## De onde sai a nota

A nota vem do nome da matéria e da ementa, quando encontramos uma publicada. Das 317 matérias com nota, 166 têm ementa na base. Nas outras, a nota se apoia só no nome, então desconfie mais delas.

Três regras valem para todas:

- Nota 7 ou mais exige que a matéria faça parte da área, mesmo que como ferramenta dela. Servir de base não basta.
- Matérias da mesma família, como os Cálculos, têm notas parecidas. Uma diferença maior que 1 na mesma área precisa de motivo na ementa.
- Dificuldade, professor, horário e frequência de oferta não entram na nota.

Em Tópicos, cada tema tem a própria nota, porque o assunto muda a cada semestre. São 65 temas. Estágio, monitoria, iniciação científica e outras atividades sem assunto próprio ficam sem nota. As matérias do Núcleo Geral que não estão em nenhum dos currículos também.

## Como a nota vira sugestão

Você escolhe uma ou duas áreas, com o mesmo peso. O site separa as optativas em faixas e mostra primeiro as de cima:

| Faixa | Com uma área | Com duas áreas |
|---|---|---|
| Destaque | 9 ou 10 | 9 ou 10 em alguma, ou soma acima de 16 |
| Boa opção | 7 ou 8 | 7 ou 8 em alguma, ou soma de 12 ou mais |
| Relacionada | 4 a 6 | 4 a 6 em alguma |
| Fora das sugestões | até 3 | até 3 nas duas |

Matéria do DCC que não apareceu nas ofertas registradas fica no fim da faixa. Entre as outras, vem antes a de maior nota. Com duas áreas, a conta é a maior nota mais metade da outra: 7 e 7 (10,5) vêm antes de 8 e 2 (9). Se empatar, conta quantas sugestões ela destrava e, depois, a frequência de oferta. Quando a carga máxima do grupo já foi atingida, a matéria vai para o fim da lista.

Matéria que ainda depende de um pré-requisito aparece separada, em "Falta pré-requisito".

Tópicos também têm uma lista própria. Contam só os temas do semestre mais recente em que a matéria foi ofertada, e vale o melhor tema sozinho. Com duas áreas, as duas notas são do mesmo tema.

A nota não mexe nas obrigatórias nem na base do curso. Quem marca "Ainda não sei minha área" recebe sugestões por outro caminho: optativas que são obrigatórias em outros cursos do site.

## Sugira outra nota

Se você cursou, deu monitoria ou ensina a matéria, sua opinião ajuda muito. [Abra uma sugestão](https://github.com/luiisprotasio/planejei/issues/new?template=area_score.yml) com a matéria, a área, a nota que você daria e o motivo. Um exemplo do que a matéria cobre vale mais do que só o número.

É preciso ter conta no GitHub, e a sugestão fica pública. Não inclua suas notas na matéria, matrícula nem dados de outra pessoa.

Cada sugestão é comparada com os critérios desta página. Se a nota mudar, muda para todo mundo na próxima atualização do site.

As notas ficam em [`data/fit.json`](../data/fit.json), e o cálculo das faixas em [`shared/recommend.ts`](../shared/recommend.ts).
