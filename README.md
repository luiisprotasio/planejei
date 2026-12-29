# Planejei

Site para estudantes da UFMG verem as matérias do curso, simularem os próximos semestres e receberem recomendações. Começa pelos cursos do DCC. O site ainda não foi construído: por enquanto o repositório tem os dados, as decisões e a marca.

Projeto independente, sem vínculo oficial com a UFMG.

| Pasta | Conteúdo |
|---|---|
| `data/`, `sources/` | Base de matérias e os textos oficiais de onde ela sai |
| `docs/superpowers/` | Decisões sobre recomendação, site, contas e MCP |
| `brand/` | Brandbook, logo, cores, grafismos e mascote |

O brandbook é gerado por `python3 brand/build_brandbook.py` e impresso em PDF pelo Chromium.

## Base de disciplinas do DCC

`data/catalog.json` é gerado por `python3 build.py` a partir dos textos em `sources/`
(PDFs oficiais convertidos com `pdftotext -layout`; URLs no campo `sources` do JSON).
Conferência: `python3 test_build.py`.

- `courses[].versions[].pathways[]`: curso, versão curricular e percurso, com `groups` e `subjects`.
- `groups[].kind`: `list` (tem disciplinas), `free` (livre escolha) ou `container` (soma outros grupos; não contar duas vezes).
- `period`: preenchido só nas obrigatórias.
- `prerequisites: null` significa **desconhecido**; `[]` significa que não há. `prerequisitesHint` traz o pré-requisito em outro curso ou versão, só como referência.
- `offers`: semestres em que o DCC listou a disciplina, de 2021/2 a 2026/1. Vazio não quer dizer que não é ofertada: outros departamentos não estão na lista.
- `topicTitles`: temas já ofertados nas disciplinas de tópicos.

### Limites conhecidos

- Computação e Sistemas 2024: as obrigatórias foram transcritas da grade em imagem (`sources/manual-grades.json`). Falta a carga de parte das optativas e o pré-requisito oficial de todas elas.
- Nessas duas versões, os subgrupos das optativas foram deduzidos do nome, conforme a descrição do projeto pedagógico. A faixa de optativas de Sistemas foi calculada a partir da carga total.
- Ofertas de 2026/2 e 2027/1 não foram encontradas no site do DCC.
