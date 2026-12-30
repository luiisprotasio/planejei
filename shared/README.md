# Recomendação de matérias

`recommend(catalog, fit, profiles, student)`, em `recommend.ts`, devolve as obrigatórias que faltam e as optativas com nota suficiente, separadas em `available`, `blocked` e `topics`. O formato está em `types.ts`.

## Demonstração

```sh
node shared/demo.ts curso versão percurso perfil[,perfil] [códigos,concluídos]
node shared/demo.ts bcc 2024 01 software,data-ai
node shared/demo.ts bcc 2024 01 math DCC203,DCC219,DCC221,DCC638,DCC216,MAT038,MAT001,MAT039
```

Imprime as dez primeiras disponíveis e até cinco matérias de tópicos, com motivos e avisos. Os perfis são os ids de `data/profiles.json`; cursos, versões e percursos são os ids de `data/catalog.json`.

## Campo `reviewed`

Em `data/fit.json`, `reviewed: false` quer dizer que a nota foi proposta a partir da ementa ou do nome e ainda não foi conferida por uma pessoa. Passa a `true` só depois da conferência. A função não muda a ordem por causa desse campo.

## Cobertura

`coverage.test.ts` exige ao menos cinco matérias em destaque (`high`) ou boa opção (`medium`), sem histórico concluído, em todo percurso de versão atual, para cada perfil e cada par de perfis.

Exceções atuais: `bec 2025 01-01 math` e `bec 2025 01-02 math`, porque Engenharia de Computação 2025 só tem quatro optativas de matemática com nota 7 ou mais (MAT034, MAT047, MAT048 e DCC199).

Se faltarem matérias de verdade no catálogo, registre o caso em `EXCEPTIONS` como `"curso versão percurso perfil[,perfil]"`. Não force uma nota para passar. O teste falha quando uma exceção deixa de ser necessária ou não corresponde a nenhum caso.
