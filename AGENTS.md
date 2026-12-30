# Planejei

Site estático para estudantes da UFMG verem as matérias do curso, simularem semestres e receberem sugestões. Primeira versão sem conta, sem API e sem banco, no GitHub Pages.

- **Desenho:** `docs/superpowers/specs/2026-12-29-site-v1-design.md` e `docs/superpowers/specs/2026-12-29-recomendacao-design.md`
- **Divisão e contratos:** `docs/superpowers/plans/2026-12-29-macroplano.md`
- **Tarefas em detalhe:** os outros dois planos da mesma pasta
- **Visual:** `docs/design/inicio.dc.html`, `docs/design/fluxo.html` (novo fluxo do plano), `docs/design/celular.html` (lista e mapa), `docs/design/avisos.md` (toasts), `brand/tokens.css`, `brand/mascote-guia.md`

## Stack

TypeScript 7, React 19 e Vite 8 em `client/`, com Vitest, Testing Library e jsdom. `shared/` tem funções puras testadas com `node:test` (Node 24), sem dependências. A base é gerada por Python 3, só com a biblioteca padrão. Dependência nova precisa de motivo na PR.

## Convenções

- Código em inglês; textos da tela em pt-BR, frases curtas, sem travessão, com maiúscula só no início.
- Teste primeiro. Menor mudança que resolve. Nada de `TODO`.
- Dado desconhecido vira aviso na tela. Nunca inventar pré-requisito, carga, limite ou oferta. `null` é "desconhecido"; `[]` é "não tem".
- Cores só pelas variáveis de `brand/tokens.css`. Um botão vermelho e uma cena do mascote por tela.
- Controles com ao menos 44 px, tudo por teclado, estado com cor, ícone e palavra, `prefers-reduced-motion` respeitado.
- Sem logo nem brasão da UFMG: o topo diz `para cursos da UFMG`. Rodapé: `Projeto independente, sem vínculo oficial com a UFMG.` e o crédito `developed by luiisprotasio`, com link para o GitHub.
- Sem "Entrar" e sem "Conectar minha IA" nesta versão.

## Segurança

- O repositório é público: nada de segredo, dado pessoal ou caminho da sua máquina em código, issue ou PR.
- O site não chama serviço externo: sem analytics, sem fonte remota.
- Texto vindo da busca, do endereço ou do plano salvo é dado não confiável. Nada de `dangerouslySetInnerHTML`.

## Trabalho em paralelo

- **Uma issue, uma cópia de trabalho:** `git worktree add ../planejei-<número> -b <branch> origin/main`. Nunca trabalhe na pasta principal nem na cópia de outro agente.
- **Portas:** servidor em `5200 + número da issue`; pré-visualização em `5300 + número`.
- **Só mexa na sua frente:**

| Agente | Pastas e arquivos |
|---|---|
| Hector | `build.py`, `test_build.py`, `sources/`, `data/` menos `fit.json`, `shared/` menos os arquivos do Linus, `client/src/storage.ts` e seu teste |
| Linus | `shared/coverage.test.ts`, `shared/demo.ts`, `shared/README.md` |
| Chaimo | `client/` menos os arquivos do Hector e da Zabe; na #52, também a limpeza de `shared/plan.ts`; na de mover períodos, `movePeriod` em `shared/plan.ts` |
| Zabe | `client/src/subjects/`; `client/src/board/map/`; `data/fit.json` e `shared/fit.test.ts` |
| Ed | `.github/`, `README.md` da raiz |
| Doug | revisa todas as PRs; não corrige |

`brand/`, `docs/`, `AGENTS.md` e `CLAUDE.md` são de quem orquestra. Exceção: a primeira versão dos arquivos provisórios da Zabe é criada pelo Chaimo, como diz o macroplano.

- **Precisa de algo fora da sua frente?** Peça na issue de quem cuida.
- **Contrato publicado em `shared/types.ts` não muda sozinho:** avise nas issues afetadas.
- **Conflito no `package-lock.json`:** atualize com a `main` e reinstale; nunca à mão.

## Como trabalhar numa issue

1. Leia a issue inteira e confirme que as de "Depende de" estão fechadas.
2. Escreva primeiro o teste que falha, depois o código mínimo.
3. Rode o que existir: `python3 test_build.py`; `node --test "shared/*.test.ts"`; em `client/`, `npm test && npm run build`.
4. Conventional Commits, sem atribuição a IA nem link de sessão.
5. Abra uma PR com `Closes #<número>`, o que foi testado e o que ficou de fora. Não faça merge.
