# Planejei: macroplano da primeira versão

**Objetivo:** site sem conta em que o estudante consulta as matérias, simula semestres e recebe sugestões para até duas áreas.
**Desenho:** `docs/superpowers/specs/2026-12-29-site-v1-design.md`

## Ondas

| Onda | Issue | Card | Agente | Depende de |
|---|---|---|---|---|
| 1 | #1 | S1-FND-01: limites, tipos, perfis e exemplo | Hector | nada |
| 1 | #2 | S1-FND-02: base do site | Chaimo | nada |
| 2 | #3 | S1-FND-03: checagens automáticas e publicação manual | Ed | #1, #2 |
| 2 | #4 | S2-PLN-01: regras do plano e salvamento | Hector | #1, #2 |
| 2 | #5 | S2-REC-01: classificação por área | Linus | #1 |
| 2 | #6 | S3-UI-01: tela inicial | Chaimo | #1, #2 |
| 2 | #7 | S3-UI-02: tela de matérias | Zabe | #1, #2 |
| 3 | #8 | S2-REC-02: função de recomendação | Hector | #1 |
| 3 | #9 | S3-UI-03: configuração do plano | Chaimo | #4, #6 |
| 4 | #10 | S2-REC-03: recomendação com os dados reais | Linus | #5, #8 |
| 4 | #11 | S3-UI-04: semestres e cursadas | Chaimo | #9 |
| 4 | #12 | S3-UI-05: sugestões por semestre | Zabe | #9, #10 |
| 4 | #29 | S1-DAT-03: tronco comum em Computação na base e no plano | Hector | #10, #23, #27 |
| 4 | #30 | S3-UI-06: curso pretendido | Chaimo | #11, #29 |
| 4 | #34 | S3-UI-07: base de movimento | Chaimo | #11 |
| 4 | #35 | S3-UI-08: movimento na tela inicial e na fachada | Chaimo | #34 |
| 4 | #36 | S3-UI-09: movimento no plano e nos semestres | Chaimo | #34 |
| 4 | #37 | S3-UI-10: movimento nas matérias e sugestões | Zabe | #12, #34 |
| 5 | #13 | S4-QA-01: percurso completo, celular e acessibilidade | Zabe | #3, #7, #11, #12, #30, #35, #36, #37 |
| 5 | #14 | S4-REL-01: publicação no GitHub Pages | Ed | #13, #15, #53 |
| 6 | #47 | S5-PLN-01: períodos passados e grade regular | Hector | nada |
| 6 | #48 | S5-UI-01: abertura e trocas de tela | Chaimo | nada |
| 6 | #49 | S5-UI-02: setas de pré-requisito | Linus | nada |
| 6 | #50 | S5-UI-03: perguntas e conferência | Chaimo | #47, #48 |
| 6 | #51 | S5-UI-04: card da matéria e adicionar | Linus | #47 |
| 6 | #52 | S5-UI-05: quadro dos períodos | Chaimo | #47, #49, #50, #51 |
| 6 | #59 | S5-UI-06: Consulta com filtro por setor | Zabe | nada |
| 6 | #61 | S5-UI-07: grafo das perguntas não some e para no nó certo | Chaimo | #50 |
| 6 | #53 | S5-QA-01: percurso completo do novo fluxo | Hector | #48, #50, #51, #52, #59, #61 |
| | #15 | Revisar a classificação das optativas | pessoa do curso | #5 |

Uma issue começa quando as dela fecham, sem esperar a onda.

## Contratos que permitem o paralelo

- **#1 publica todos os tipos** em `shared/types.ts`: os dos dois planos, incluindo `Plan`, `Setup`, `Issue`, `Level`, `Suggestion` e `Result`. Publica também `data/examples/recommendation.json`, um `Result` de exemplo com matérias reais, para a tela de sugestões não esperar o cálculo.
- **#2 cria telas provisórias** com estas assinaturas, já ligadas às rotas. Os donos trocam só o conteúdo:

```ts
// client/src/home/Home.tsx, client/src/plan/PlanPage.tsx, client/src/subjects/Subjects.tsx
export function Home(): JSX.Element;
export function PlanPage(): JSX.Element;
export function Subjects(): JSX.Element;
```

- **#6 acrescenta** o rascunho `draft: { course: string; profiles: string[] }` ao `App` e o passa por props.
- **#9 cria** `client/src/plan/Suggestions.tsx` devolvendo `null`, já dentro de `PlanPage`. A partir daí o arquivo é da Zabe:

```ts
export function Suggestions(props: {
  catalog: Catalog; profiles: Profile[]; plan: Plan;
  onAdd(code: string, semester: number): void;
}): JSX.Element | null;
```

- **Onda 6 (novo fluxo):** #47 publica as funções do plano, e #49 e #51 publicam as assinaturas de `Arrows`, `SubjectSheet` e `AddSheet`, descritas nas issues. #50 cuida do lado sem plano de `PlanPage.tsx`; #52, do lado com plano. As telas antigas só saem quando a nova entra.

## Diferenças em relação aos planos detalhados

- A tarefa 3 do site foi dividida: projeto, tema, rotas, topo e rodapé em #2; `storage.ts` e seus testes em #4; ligação com o `App` e avisos de salvamento em #9.
- Os testes da classificação ficam em `shared/areas.test.ts`, e não em `shared/data.test.ts`.
- O uso da recomendação é documentado em `shared/README.md`.
- #4 e #8 têm uma segunda conferência antes do merge, além da revisão do Doug.
