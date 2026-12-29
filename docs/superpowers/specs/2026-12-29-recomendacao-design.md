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

## Áreas

`software`, `data_ai`, `systems_networks`, `security`, `theory`, `algebra_analysis`, `statistics`,
`optimization`, `hardware`, `graphics_games`, `hci`, `management`, `information_science`, `physics`.

Cada matéria tem uma área principal e até duas secundárias. Matérias de tópicos são classificadas pelo tema.
Atividades como estágio, monitoria e iniciação científica não recebem área: aparecem à parte.

## Perfis (peso de 0 a 3 por área; omitida = 0)

| Perfil | 3 | 2 | 1 |
|---|---|---|---|
| Engenharia de Software | software | hci, systems_networks | security, management, data_ai, graphics_games |
| Dados e IA | data_ai | statistics, optimization | algebra_analysis, software, graphics_games |
| Sistemas, Redes e Segurança | systems_networks, security | hardware | software, theory |
| Pesquisa e Teoria da Computação | theory | optimization, algebra_analysis | data_ai, security |
| Matemática | algebra_analysis | statistics, optimization, theory | physics, data_ai |
| Produto, Gestão e Empreendedorismo | management | hci, information_science | software, data_ai |
| Hardware e Embarcados | hardware | systems_networks, physics | software |

Hardware e Embarcados existe porque Engenharia de Computação tem 74 optativas ENG, ELT e ELE,
que ficariam quase sem recomendação nos outros perfis.

## Dois perfis

O estudante escolhe um ou dois perfis, com o mesmo peso (decidido em 29/12/2026). Com três ou mais, quase tudo seria recomendado.

- A afinidade é calculada em cada perfil, e vale a maior.
- "Serve para as duas": afinidade média ou alta nos dois perfis. Dentro do mesmo nível, essas vêm primeiro.
- Cada sugestão diz de qual perfil veio, ou que serve para os dois.

## Regras

1. **Candidatas:** matérias do percurso ainda não cursadas nem já planejadas.
2. **Obrigatórias:** lista própria, por período sugerido. O perfil não as altera.
3. **Pré-requisitos:** não cumprido = "ainda bloqueada", mostrando o que falta. Desconhecido = aviso, sem bloquear.
4. **Afinidade:** maior valor entre o peso da área principal e metade do peso das secundárias.
   Alta a partir de 2,5; média a partir de 1,5; baixa acima de 0; sem afinidade = fora da lista, mas encontrável na busca.
5. **Ordem:** nível de afinidade; depois as que servem para os dois perfis; depois quantas matérias de afinidade média ou alta ela destrava; depois frequência de oferta; por fim, código.
6. **Oferta:** proporção dos semestres registrados e padrão par/ímpar. Matéria de outro departamento = "sem histórico", sem perder posição por isso.
7. **Grupos:** se a carga máxima do grupo já foi atingida, a matéria vai para o fim com aviso.
8. **Explicação:** cada item traz os motivos e os avisos gerados pelas próprias regras.

## Partes

- `data/areas.json`: classificação das matérias e dos temas, com marca `reviewed`.
- `data/profiles.json`: perfis e pesos.
- Função pura `recommend(catalog, areas, profiles, student)` em TypeScript, sem rede nem banco.
- Testes: um e dois perfis; pré-requisito cumprido, faltando e desconhecido; ordem; grupo cheio; matéria sem histórico;
  todo perfil com ao menos cinco opções de afinidade média ou alta em cada curso, ou uma exceção registrada.

## Limites

- Há 364 optativas distintas nas versões atuais. A primeira classificação é feita pelo Claude e fica como não revisada até uma pessoa do curso conferir.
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
