# Planejei

Site para estudantes da UFMG verem as matérias do curso, simularem os próximos semestres e receberem recomendações. Começa pelos cursos do DCC. O site ainda não foi construído: por enquanto o repositório tem os dados, as decisões e a marca.

Projeto independente, sem vínculo oficial com a UFMG.

| Pasta | Conteúdo |
|---|---|
| `data/`, `sources/` | Base de matérias e os textos oficiais de onde ela sai |
| `docs/superpowers/` | Decisões e planos do site, da recomendação, das contas e do MCP |
| `docs/design/` | Desenho aprovado da tela inicial |
| `brand/` | Brandbook, logo, cores, grafismos e mascote |

O brandbook é gerado por `python3 brand/build_brandbook.py` e impresso em PDF pelo Chromium.

A base e seus limites estão em [data/README.md](data/README.md). O trabalho está dividido em [issues](https://github.com/luiisprotasio/planejei/issues); as regras ficam em [AGENTS.md](AGENTS.md).
