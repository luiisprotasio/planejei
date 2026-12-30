# Planejei: site, contas e MCP (desenho em construção)

Situação: rascunho. "Decidido" veio do usuário; "Proposta" ainda pode mudar.

A primeira versão, sem conta nem MCP, está em `2026-12-29-site-v1-design.md`. Contas e MCP daqui valem para as versões seguintes.

## Contas

**Decidido**
- Login social com Google e GitHub.
- O login só é pedido de forma explícita quando a pessoa quer usar a IA. Um botão no header permite entrar a qualquer momento.

**Proposta**
- Sem conta: site completo, com o plano salvo no navegador. Ao entrar, esse plano vai para a conta; se já houver outro lá, a pessoa escolhe qual manter.
- Mesmo e-mail verificado no Google e no GitHub: a pessoa confirma antes de unir as contas.
- Guardar só identificador, e-mail, matérias e planos. Oferecer exportar e apagar tudo.

## Hospedagem

**Decidido (29/12/2026):** depois que a primeira versão estiver no ar, o site continua no GitHub Pages e a Neon cuida do login (Neon Auth), da API em Hono e do MCP (Neon Functions) e do Postgres. O navegador nunca acessa o banco direto.

**A verificar antes de construir, nesta ordem**
1. Login com Google e GitHub a partir do Pages, no Safari e no celular: site e login ficam em domínios diferentes, e cookies de terceiros podem ser bloqueados. Se falhar, testar domínio próprio ou outra hospedagem para o site.
2. Prisma 7 nas Functions; os exemplos da Neon usam Drizzle.
3. Limites do plano gratuito e atraso, já que as Functions não rodam em São Paulo.
4. Aviso de privacidade e exclusão da conta.

## MCP

**Decidido:** a IA do estudante pode alterar o plano no site; há um pop-up que recomenda esse uso.

**Proposta**
- Autorização por OAuth, limitada ao plano de quem autorizou e revogável.
- Leitura: `list_courses`, `search_subjects`, `recommend_subjects`, `get_plan`, `check_plan`. Escrita: `update_plan`.
- Cada escrita gera uma versão que pode ser desfeita. Pré-requisito faltando e carga estourada são apontados pelo servidor.
- O pop-up aparece uma vez, depois da escolha do curso e de um ou dois perfis. "Conectar minha IA" leva ao login.

## Visual

**Decidido:** simples, temas claro e escuro, cores da UFMG, hero simples com arte temática da UFMG. No topo, "para cursos da UFMG" em texto. A logo da universidade não é usada (decidido em 29/12/2026).

**Proposta**
- Vermelho `#C8102E` (Pantone 186) e preto, do [manual da marca](https://www.ufmg.br/marca/). Neutros no resto; vermelho só em ação principal e destaque.
- Contraste do vermelho: 5,88 com branco, bom para texto; 3,13 sobre `#141414`, insuficiente. No escuro, texto e links usam um tom mais claro, como `#FF6B7A` (6,7).
- Marca: `brand/Planejei_Brandbook_2026_v1.4.pdf` (gerado por `brand/build_brandbook.py`), cores em `brand/tokens.css` e grafismos em `brand/grafismos/`. Mascote: um nó de grafo, em `brand/mascote/`, com regras em `brand/mascote-guia.md`; o nome "Nó" aguarda aprovação. Janelas descartadas pelo usuário; o progresso usa a Trilha. Fonte Ubuntu Sans, assinatura e regras de voz são propostas do brandbook, ainda sem aprovação.
- Erro e bloqueio não dependem só de cor, para não se confundirem com o vermelho da marca.
- O tema segue o sistema e pode ser trocado no header.
- Logo do Planejei (decidida): visto formado por três matérias ligadas, com a última em vermelho, e "n" cursivo vermelho com barra. Arquivos em `brand/planejei-*.svg` e `brand/favicon.svg`.
- Arte original em SVG, sem o brasão. Rodapé: "Projeto independente, sem vínculo oficial com a UFMG".
