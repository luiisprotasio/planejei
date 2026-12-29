# Recomendação de matérias: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> A divisão em issues e os donos de cada arquivo estão em `2026-12-29-macroplano.md`. Onde houver diferença, vale o macroplano.

**Goal:** dado curso, versão, percurso, um ou dois perfis e histórico, devolver as matérias ordenadas, com motivos e avisos.

**Architecture:** dois arquivos JSON curados (áreas e perfis) e uma função pura em TypeScript sobre o `data/catalog.json` existente. O site e o MCP usarão essa mesma função.

**Tech Stack:** TypeScript executado direto pelo Node 24, `node:test`. Nenhuma dependência.

**Spec:** `docs/superpowers/specs/2026-12-29-recomendacao-design.md`

## Global Constraints

- Código em inglês; textos exibidos ao estudante em pt-BR.
- Função pura: sem rede, banco, relógio ou aleatoriedade.
- Dado desconhecido vira aviso, nunca bloqueio nem valor inventado.
- Só sintaxe de TypeScript que o Node remove sozinho (sem `enum` nem `namespace`).
- Cada tarefa termina com os testes passando e um commit em Conventional Commits, sem linha de atribuição.

## Review Focus

- Curso, versão, percurso ou perfil inexistente: erro que diz qual campo falhou (tarefa 3).
- Nenhum perfil, mais de dois ou o mesmo repetido: erro que cita `profiles` (tarefa 3).
- Código no histórico que não está no catálogo: ignorado na conta e devolvido em `unknownCodes` (tarefa 3).
- Matéria de tópicos já cursada: continua candidata, pois o tema muda (tarefa 3).
- Matéria sem carga conhecida: não soma no grupo e gera aviso (tarefa 3).
- Matéria já planejada: não aparece de novo e não cumpre pré-requisito, pois ainda não foi concluída (tarefa 3).

## Tarefa 1: perfis e tipos

**Files:** Create `shared/types.ts`, `data/profiles.json`, `shared/data.test.ts`

**Produces** (`shared/types.ts`):

```ts
export type Area = "software" | "data_ai" | "systems_networks" | "security" | "theory" | "algebra_analysis" | "statistics"
  | "optimization" | "hardware" | "graphics_games" | "hci" | "management" | "information_science" | "physics";
export type Classification = { primary: Area; secondary: Area[]; reviewed: boolean };
export type Areas = { subjects: Record<string, Classification | null>; topics: Record<string, Classification | null> }; // null = atividade, sem área
export type Profile = { id: string; name: string; weights: Partial<Record<Area, 1 | 2 | 3>> };
export type Student = { course: string; version: string; pathway: string; profiles: string[]; completed: string[]; planned: string[] };
```

Incluir também `Catalog`, `Subject`, `Pathway`, `Group` e `Entry`, espelhando os campos de `data/catalog.json` descritos no `data/README.md`.

- [ ] Escrever o teste `profiles match the spec`: sete perfis com ids `software`, `data-ai`, `systems`, `theory`, `math`, `product`, `hardware`; `math.weights` igual a `{algebra_analysis:3, statistics:2, optimization:2, theory:2, physics:1, data_ai:1}`.
- [ ] Rodar `node --test shared/data.test.ts`; deve falhar por falta do arquivo.
- [ ] Criar tipos e perfis com os pesos da tabela "Perfis" do desenho.
- [ ] Rodar de novo; deve passar.

## Tarefa 2: classificação por área

**Files:** Create `data/areas.json`; Modify `shared/data.test.ts`

**Consumes:** `Areas`. **Produces:** `data/areas.json` no formato `Areas`. Chave de `topics`: título como aparece em `topicTitles`.

- [ ] Escrever os testes:
  - toda optativa das versões atuais e de 2019 tem chave em `subjects`, exceto as com `isTopic`;
  - todo título de `topicTitles` tem chave em `topics`;
  - `secondary` tem no máximo dois itens e não repete `primary`;
  - âncoras: `DCC057` = `data_ai`, `DCC080` = `security`, `DCC199` = `theory`, `MAT243` = `algebra_analysis`, `DCC035` = `optimization`, `ICE167` = `null`.
- [ ] Rodar; deve falhar por falta do arquivo.
- [ ] Classificar pela ementa, quando houver, ou pelo nome. Todas com `reviewed: false`. Título que não diga o tema recebe `null`.
- [ ] Rodar; deve passar.

## Tarefa 3: função `recommend`

**Files:** Create `shared/recommend.ts`, `shared/recommend.test.ts`

**Produces:**

```ts
export type Level = "high" | "medium" | "low";
export type Suggestion = {
  code: string; name: string; hours: number | null; group: string;
  level: Level; matches: string[]; unlocks: string[];
  offer: { rate: number; pattern: "odd" | "even" | "both" } | null; // null = sem histórico
  missing: string[]; groupFull: boolean; topics: string[]; reasons: string[]; warnings: string[];
}; // matches = ids dos perfis escolhidos com afinidade média ou alta
export type Result = {
  required: { code: string; name: string; period: number; missing: string[] }[];
  available: Suggestion[]; blocked: Suggestion[]; unknownCodes: string[];
};
export function affinity(c: Classification | null, p: Profile): Level | null;
export function recommend(catalog: Catalog, areas: Areas, profiles: Profile[], student: Student): Result;
```

- [ ] Escrever os testes de `affinity` com `math`: principal peso 3 = `high`; principal 2 = `medium`; principal 0 com secundária 3 (1,5) = `medium`; principal 1 = `low`; sem peso ou `null` = `null`.
- [ ] Escrever os testes de `recommend` com um catálogo mínimo no próprio teste:
  - pré-requisito cumprido vai para `available`; faltando vai para `blocked` com `missing: ["AAA001"]`;
  - pré-requisito `null` vai para `available` com aviso `Pré-requisito não publicado; confira com o colegiado.`;
  - ordem: nível, serve para os dois perfis (`matches` com dois itens), quantidade em `unlocks`, `offer.rate`, código; grupo cheio sempre no fim;
  - sem histórico: `offer: null`, aviso `Sem histórico de oferta.`; no desempate vale a mediana das taxas conhecidas entre as candidatas;
  - obrigatória aparece só em `required`, por período, igual para dois perfis diferentes;
  - dois perfis: vale a maior afinidade; `matches` traz os dois só quando ambos são `medium` ou `high`; inverter a ordem dos perfis não muda o resultado;
  - matéria sem afinidade em nenhum perfil escolhido não aparece em `available` nem em `blocked`;
  - matéria de tópicos usa o tema de maior afinidade e lista em `topics` os temas nesse nível;
  - os casos de "Review Focus".
- [ ] Rodar `node --test shared/recommend.test.ts`; deve falhar.
- [ ] Implementar. `unlocks` conta candidatas `high` ou `medium` que têm a matéria em `prerequisites`. Grupo cheio: carga concluída mais planejada no grupo igual ou maior que `maxHours`. `pattern` é `odd` se só houve oferta em `/1`, `even` se só em `/2`. Cada motivo vem de uma regra aplicada, por exemplo `Combina com Matemática (álgebra e análise).` Com dois perfis em `matches`, há também `Serve para as duas áreas que você escolheu.`
- [ ] Rodar; deve passar.

## Tarefa 4: conferência com os dados reais

**Files:** Create `shared/coverage.test.ts`, `shared/demo.ts`; Modify `data/README.md`

**Consumes:** `recommend` e os três JSON.

- [ ] Escrever o teste `every profile has options`: em todo percurso de versão atual e todo perfil, com histórico vazio, `available` mais `blocked` tem ao menos cinco itens `high` ou `medium`. Exceções ficam numa lista explícita no teste, e o teste falha se uma exceção deixar de ser necessária.
- [ ] Rodar. Falha real por classificação errada: corrigir `data/areas.json`. Falta real de matérias: registrar a exceção.
- [ ] Criar `shared/demo.ts`, que recebe `curso versão percurso perfil[,perfil] [códigos concluídos]` e imprime as dez primeiras com motivos e avisos.
- [ ] Rodar `node shared/demo.ts bcc 2024 01 math DCC203,DCC219,DCC221,DCC638,DCC216,MAT038,MAT001,MAT039`; deve listar matérias MAT ou EST entre as dez primeiras.
- [ ] Documentar no `data/README.md` o uso, o significado de `reviewed` e as exceções.
- [ ] Rodar `node --test "shared/*.test.ts"` e `python3 test_build.py`; tudo deve passar.
