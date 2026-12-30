<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/planejei-logo-dark.svg">
  <img src="brand/planejei-logo-light.svg" alt="Planejei" width="380">
</picture>

<br>

Consulte as matérias do seu curso na UFMG, monte os próximos semestres<br>e veja o que combina com a área que você quer seguir.

[![Checagens](https://github.com/luiisprotasio/planejei/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/luiisprotasio/planejei/actions/workflows/check.yml)
![TypeScript 7](https://img.shields.io/badge/TypeScript-7-141414)
![React 19](https://img.shields.io/badge/React-19-141414)
![Python 3](https://img.shields.io/badge/Python-3-141414)

### [Abrir o Planejei](https://luiisprotasio.github.io/planejei/)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/mascote/no-boas-vindas-dark.svg">
  <img src="brand/mascote/no-boas-vindas-light.svg" alt="Nó, o mascote do Planejei, acena enquanto caminha por uma trilha de pontos" width="260">
</picture>

</div>

## O que é

O Planejei é um site gratuito para estudantes da UFMG organizarem o próprio percurso. Ele reúne grade, pré-requisitos, ementas e ofertas que hoje estão espalhados em vários documentos. Funciona no computador e no celular, sem cadastro, e começa pelos cursos ligados ao Departamento de Ciência da Computação (DCC).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/plano-dark.webp">
  <img src="docs/imagens/plano-light.webp" alt="Meu plano no computador: períodos lado a lado e, em destaque, o caminho de pré-requisitos até Algoritmos I">
</picture>

<p align="center"><sub>Passe o mouse sobre uma matéria e veja todo o caminho de pré-requisitos até ela.</sub></p>

## O que dá para fazer

- **Montar o plano** arrastando matérias e períodos. O que você já cursou começa preenchido pela grade regular.
- **Consultar as matérias** do curso por nome, código ou setor, com a ementa e o link para o documento, quando publicados.
- **Receber sugestões** para até duas áreas de interesse, entre sete, com o motivo de cada uma.
- **Verificar o plano** e achar pré-requisito fora de ordem, obrigatória faltando ou carga acima do limite.
- **Incluir matérias do Núcleo Geral**, como Inglês Instrumental e disciplinas de outras escolas.
- **Levar o plano com você** em CSV, para outro aparelho, ou em PDF, para imprimir e mostrar.

<table>
  <tr>
    <td width="33%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/materia-dark.webp">
        <img src="docs/imagens/materia-light.webp" alt="Cartão de Estrutura de Dados com pré-requisitos, matérias que ela libera, última oferta e ementa">
      </picture>
    </td>
    <td width="33%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/sugestoes-dark.webp">
        <img src="docs/imagens/sugestoes-light.webp" alt="Janela Adicionar matéria com obrigatórias liberadas e sugestões das áreas escolhidas">
      </picture>
    </td>
    <td width="33%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/verificar-dark.webp">
        <img src="docs/imagens/verificar-light.webp" alt="Janela Verificar plano com pontos para resolver e pontos para conferir">
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center"><b>Matéria em detalhe</b><br>O que ela exige e o que ela libera</td>
    <td align="center"><b>Sugestões</b><br>Pelas áreas que você escolheu</td>
    <td align="center"><b>Verificar plano</b><br>O que resolver e o que conferir</td>
  </tr>
</table>

### No celular

O plano tem duas visões: **Lista**, para arrastar e editar, e **Mapa**, para ver o curso inteiro de uma vez.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/celular-dark.webp">
    <img src="docs/imagens/celular-light.webp" alt="Meu plano no celular, nas visões Lista e Mapa" width="620">
  </picture>
</p>

### Em PDF

<p align="center">
  <img src="docs/imagens/pdf.webp" alt="Plano de Estudos em PDF, com dez períodos, matérias cursadas e horas" width="820">
</p>

<sub>O plano das imagens é um exemplo, não uma recomendação.</sub>

## Cursos disponíveis

| Curso | Currículos |
|---|---|
| Ciência da Computação | 2024 e 2019 |
| Sistemas de Informação | 2024 e 2019 |
| Ciência de Dados | 2026 |
| Matemática Computacional | 2025 |
| Engenharia de Computação | 2025 |
| Computação (tronco comum) | 2024 |

A base tem 516 matérias, 71 delas na lista do Núcleo Geral. Falta alguma? [Sugira uma disciplina](https://github.com/luiisprotasio/planejei/issues/new?template=general_subject.yml).

## De onde vêm os dados

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/mascote/no-conferir-dark.svg">
  <img src="brand/mascote/no-conferir-light.svg" alt="Nó examina um ponto de atenção com a lupa" width="130" align="right">
</picture>

Grades, cargas, pré-requisitos e ofertas saem de documentos publicados pela UFMG, e cada fonte fica registrada na base.

Quando um dado não foi encontrado, o site avisa em vez de adivinhar. As notas por área são do projeto e ainda não foram conferidas por alguém do curso.

O Planejei ajuda a planejar, mas não substitui o SIGA nem o colegiado. Confira sempre antes da matrícula. Os limites conhecidos estão em [data/README.md](data/README.md).

<br clear="right">

## Privacidade

O plano fica no seu navegador. O site não tem conta, não usa cookies de rastreamento nem ferramentas de análise e não envia seu plano a nenhum servidor.

## Como funciona

É um site estático: não há API nem banco de dados.

1. Os textos e as transcrições dos documentos da UFMG ficam em `sources/`.
2. O `build.py` lê esses textos e gera a base, em `data/catalog.json`.
3. As regras em `shared/` usam a base para montar, conferir e sugerir.
4. O site em `client/` junta tudo no build, e o GitHub Pages serve os arquivos.

| Pasta | Conteúdo |
|---|---|
| `client/` | Site em React, TypeScript e Vite |
| `shared/` | Regras do plano e da recomendação, em funções puras e sem dependências |
| `data/` | Base de matérias, áreas e notas |
| `sources/` | Textos e transcrições dos documentos oficiais |
| `brand/` | Logo, cores, grafismos, mascote e brandbook |
| `docs/` | Decisões, planos, desenhos das telas e imagens |

## Rodar no seu computador

Você precisa do Node.js 24 ou mais recente e, para gerar a base, do Python 3.

```bash
git clone https://github.com/luiisprotasio/planejei.git
cd planejei/client
npm ci
npm run dev
```

Abra o endereço que aparece no terminal, com `/planejei/` no fim.

<details>
<summary><b>Testes e build</b></summary>

<br>

Na raiz do repositório:

```bash
python3 test_build.py
python3 build.py
git diff --exit-code data/catalog.json
node --test "shared/*.test.ts"
```

Em `client/`:

```bash
npm test
npm run build
npm run preview
```

O build sai em `client/dist/`. O brandbook é gerado por `python3 brand/build_brandbook.py` e impresso em PDF pelo Chromium. As checagens da base, das regras e do site rodam em toda PR e na `main`.

</details>

<details>
<summary><b>Publicação</b></summary>

<br>

Juntar na `main` não publica o site. Para publicar, abra **Actions**, escolha **Deploy GitHub Pages** e clique em **Run workflow** na branch `main`.

</details>

## Como ajudar

- [Relatar um problema](https://github.com/luiisprotasio/planejei/issues/new?template=bug_report.yml), como algo que não funciona ou um dado errado.
- [Sugerir uma melhoria](https://github.com/luiisprotasio/planejei/issues/new?template=feature_request.yml) para o site.
- [Sugerir uma disciplina](https://github.com/luiisprotasio/planejei/issues/new?template=general_subject.yml) do Núcleo Geral ou da Formação Livre.

As issues são públicas: não inclua matrícula, senha nem notas. Para mexer no código, leia antes o [AGENTS.md](AGENTS.md), com as convenções do projeto.

## Conheça o Nó

Em um grafo, cada ponto se chama nó. O nosso tem rosto, capelo e já se enrolou com pré-requisito. Foi desenhado para os momentos em que dá para travar e, claro, para comemorar o plano pronto.

<table align="center">
  <tr>
    <td align="center" width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="brand/mascote/no-comeco-dark.svg">
        <img src="brand/mascote/no-comeco-light.svg" alt="Nó olha para o primeiro ponto da trilha" width="200">
      </picture>
      <br>Por onde começo?
    </td>
    <td align="center" width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="brand/mascote/no-pre-requisito-dark.svg">
        <img src="brand/mascote/no-pre-requisito-light.svg" alt="Nó coça a cabeça diante de um cadeado" width="200">
      </picture>
      <br>Falta pré-requisito
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="brand/mascote/no-espera-dark.svg">
        <img src="brand/mascote/no-espera-light.svg" alt="Nó descansa sentado na trilha" width="200">
      </picture>
      <br>Só um instante
    </td>
    <td align="center" width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="brand/mascote/no-concluido-dark.svg">
        <img src="brand/mascote/no-concluido-light.svg" alt="Nó pula sobre a trilha completa, com o capelo no ar" width="200">
      </picture>
      <br>Plano concluído
    </td>
  </tr>
</table>

Logo, cores e regras de uso estão no [brandbook](brand/Planejei_Brandbook_2026_v1.4.pdf) e no [guia do mascote](brand/mascote-guia.md).

---

<div align="center">

Projeto independente, sem vínculo oficial com a UFMG.

developed by [luiisprotasio](https://github.com/luiisprotasio)

</div>
