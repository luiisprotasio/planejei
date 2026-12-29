# Planejei

Site estático para estudantes da UFMG verem as matérias do curso, simularem os próximos semestres e receberem recomendações. Começa pelos cursos do DCC.

Projeto independente, sem vínculo oficial com a UFMG.

| Pasta | Conteúdo |
|---|---|
| `client/` | Site em React, TypeScript e Vite (pacote e `package-lock.json` próprios) |
| `shared/` | Tipos e funções puras compartilhados, testados com `node:test` |
| `data/`, `sources/` | Base de matérias e os textos oficiais de onde ela sai |
| `.github/workflows/` | Checagens automáticas e publicação manual no GitHub Pages |
| `docs/superpowers/` | Decisões e planos do site, da recomendação, das contas e do MCP |
| `docs/design/` | Desenho aprovado da tela inicial |
| `brand/` | Brandbook, logo, cores, grafismos e mascote |

## Requisitos

- Node.js 24 ou mais recente (com `npm`)
- Python 3 (usa apenas a biblioteca padrão)

## Como rodar

```bash
git clone https://github.com/luiisprotasio/planejei.git
cd planejei/client
npm ci
npm run dev
```

Abra o endereço exibido no terminal (com o caminho `/planejei/`).

Para pré-visualizar o build de produção localmente, rode `npm run preview` dentro de `client/` depois de `npm run build`.

## Como testar e gerar o build

Na raiz do repositório:

```bash
python3 test_build.py
python3 build.py
git diff --exit-code data/catalog.json
node --test "shared/*.test.ts"
```

Dentro de `client/`:

```bash
npm ci
npm test
npm run build
```

O build sai em `client/dist/` com base `/planejei/` e lê arquivos de `brand/`, `data/` e `shared/`.

O brandbook é gerado por `python3 brand/build_brandbook.py` e impresso em PDF pelo Chromium.

## Publicação

Nenhum push publica o site automaticamente. O workflow `Check` (`.github/workflows/check.yml`) roda as checagens acima em toda PR e em pushes na `main`.

A publicação no GitHub Pages é manual pelo workflow `Deploy GitHub Pages` (`.github/workflows/pages.yml`), que usa `workflow_dispatch` e só roda a partir da `main`, sem precisar de segredos. O GitHub Pages ainda não está ativado neste repositório (previsto na issue #14).

Quando o Pages estiver ativo, publique assim:

1. Abra a aba **Actions** do repositório no GitHub.
2. Selecione **Deploy GitHub Pages**.
3. Clique em **Run workflow**, mantendo a branch `main`.

A base e seus limites estão em [data/README.md](data/README.md). O trabalho está dividido em [issues](https://github.com/luiisprotasio/planejei/issues); as regras ficam em [AGENTS.md](AGENTS.md).
