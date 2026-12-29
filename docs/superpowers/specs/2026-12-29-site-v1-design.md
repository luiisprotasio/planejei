# Planejei, primeira versão: desenho

Situação: direção aprovada em 29/12/2026 (site sem conta, no GitHub Pages, com escolha do período). Itens marcados como "proposta" são escolhas minhas.

## Objetivo

O estudante vê as matérias do curso, simula os próximos semestres e recebe sugestões para até duas áreas, sem criar conta.

**Fica para depois:** login, sincronização entre aparelhos, API, banco, MCP e o convite para conectar uma IA. "Entrar" e "Conectar minha IA" só aparecem quando funcionarem.
**Seria um fracasso se:** o plano salvo sumisse, ou se um dado desconhecido parecesse certo.

## Abordagens

| Opção | Troca | Decisão |
|---|---|---|
| Site estático, plano no navegador | Não sincroniza aparelhos | **Escolhida** |
| Login, API e banco desde já | O GitHub Pages não roda servidor; atrasa o teste da ideia | Segunda versão |
| Só consulta | Sai sem a recomendação | Descartada |

## Telas

1. **Início:** a tela aprovada em `docs/design/inicio.dc.html`, sem a seção da IA. A fachada acompanha o curso escolhido.
2. **Meu plano:** configuração, matérias cursadas, semestres e sugestões.
3. **Matérias** (proposta): lista do curso com busca por nome ou código, ementa, pré-requisitos e o que a matéria abre.

## Regras do plano

- A pessoa informa curso, versão, percurso, até duas áreas e o período em que está.
- As obrigatórias dos períodos anteriores entram como cursadas. Ela corrige matéria por matéria.
- O primeiro semestre do plano é o período atual. Ela acrescenta quantos quiser, até o máximo do curso: `máximo - período atual + 1`, contando o atual.
- Limites encontrados nos textos oficiais: Computação 17, Sistemas 15, Ciência de Dados 15, Matemática Computacional 14, Engenharia de Computação 17. Se um curso futuro não tiver limite publicado, o site permite acrescentar e avisa.
- Pré-requisito vale se foi cursado ou está em semestre anterior. Faltando, gera aviso e não impede.
- Pré-requisito desconhecido gera aviso próprio, diferente de "não tem".
- Carga do semestre: soma das horas conhecidas, com aviso se alguma for desconhecida.
- Sugestões para um semestre consideram os anteriores como cumpridos (proposta).
- Os semestres são identificados pelo período ("5º período"), sem data (proposta).
- Trocar curso, versão ou percurso, ou recomeçar, pede confirmação antes de apagar o plano A exceção é o curso pretendido de quem está no tronco comum.
- Plano salvo ilegível ou de versão desconhecida: o site guarda uma cópia, avisa e começa outro.

## Tronco comum em Computação

Decidido em 29/12/2026. Desde o SiSU 2025, Ciência da Computação e Sistemas de Informação têm entrada única. O tronco comum dura três períodos, com 900 h obrigatórias, e a escolha entre os dois cursos é livre ([regulamento](https://www.ufmg.br/prograd/arquivos/cursos/projeto/RegTroncoCom_SI_CC.pdf), arts. 3º, 19 e 20). Na base, os três primeiros períodos dos currículos 2024 são idênticos: 15 matérias, 900 h e os mesmos pré-requisitos.

- A lista de cursos ganha "Computação". Só nela aparece o seletor "Curso pretendido": "Nenhum ainda" (padrão), "Ciência da Computação" e "Sistemas de Informação".
- "Nenhum ainda": o plano cobre só as 15 matérias do tronco. No lugar das sugestões, a tela convida a escolher um curso pretendido para simular o resto.
- Com um curso pretendido, o plano usa o currículo 2024 dele, com percurso e sugestões.
- Trocar o curso pretendido não pede confirmação nem apaga nada: matérias cursadas, semestres, período e áreas continuam. Matéria que não faz parte do novo currículo fica no plano, com aviso.
- Se o plano tiver mais semestres que o limite do novo curso, nenhum é apagado; a tela avisa e não deixa acrescentar outros.
- Quem escolhe direto Ciência da Computação ou Sistemas de Informação segue como antes, sem o seletor.
- O site não recomenda um dos cursos e não explica o pedido oficial de opção: indica o colegiado.

## Visual

Brandbook v1.3 e `brand/tokens.css`. Sem a logo da UFMG: o topo diz "para cursos da UFMG" em texto. Um botão vermelho por tela, uma cena do mascote por tela, toque mínimo de 44 px, estado com cor, ícone e palavra. Tema segue o sistema e pode ser trocado no topo.

## Movimento

O site deve parecer vivo sem atrasar ninguém. Cada animação tem um destes motivos: responder ao toque, mostrar de onde algo veio e para onde foi, suavizar uma troca brusca, explicar o pré-requisito ou comemorar.

- Só CSS e recursos do navegador, sem biblioteca.
- Duração: 150 ms no toque e no hover, 220 ms nas trocas, até 350 ms na fachada e ao mover matéria. Só a abertura da tela inicial e a comemoração chegam a 600 ms, uma vez.
- O que se move usa `transform`, `opacity` ou `clip-path`. Cor pode mudar com transição. Altura, só ao abrir e fechar detalhes.
- O plano é salvo e o foco muda na hora; a animação vem depois e pode ser interrompida.
- Hover só em aparelho com mouse. Nada importante aparece só no hover.
- Com `prefers-reduced-motion`, nada anda, cresce ou gira.
- Ficam sem animação: resultados durante a digitação, navegação por teclado entre itens, efeitos ligados à rolagem e movimento em repetição, inclusive do Nó.

## Antes de publicar

- Alguém do curso revisar a classificação das optativas por área.
