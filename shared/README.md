# Recomendação de matérias

`recommend(catalog, areas, profiles, student)`, em `recommend.ts`, devolve as obrigatórias que faltam e as optativas com afinidade, separadas em disponíveis e bloqueadas. O formato está em `types.ts`.

## Demonstração

```sh
node shared/demo.ts curso versão percurso perfil[,perfil] [códigos,concluídos]
node shared/demo.ts bcc 2024 01 software,data-ai
node shared/demo.ts bcc 2024 01 math DCC203,DCC219,DCC221,DCC638,DCC216,MAT038,MAT001,MAT039
```

Imprime as dez primeiras disponíveis, com motivos e avisos. Os perfis são os ids de `data/profiles.json`; cursos, versões e percursos são os ids de `data/catalog.json`.

## Campo `reviewed`

Em `data/areas.json`, `reviewed: false` quer dizer que a classificação foi proposta pela ementa ou pelo nome e ainda não foi conferida por uma pessoa. Passa a `true` só depois da conferência. A função não muda a ordem por causa desse campo.

## Cobertura

`coverage.test.ts` exige ao menos cinco matérias de afinidade alta ou média, sem histórico concluído, em todo percurso de versão atual, para cada perfil e cada par de perfis.

Exceções atuais: nenhuma.

Se faltarem matérias de verdade no catálogo, registre o caso em `EXCEPTIONS` como `"curso versão percurso perfil[,perfil]"`. Não force uma classificação para passar. O teste falha quando uma exceção deixa de ser necessária ou não corresponde a nenhum caso.
