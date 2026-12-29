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
- Trocar curso, versão ou percurso, ou recomeçar, pede confirmação antes de apagar o plano.
- Plano salvo ilegível ou de versão desconhecida: o site guarda uma cópia, avisa e começa outro.

## Visual

Brandbook v1.3 e `brand/tokens.css`. Sem a logo da UFMG: o topo diz "para cursos da UFMG" em texto. Um botão vermelho por tela, uma cena do mascote por tela, toque mínimo de 44 px, estado com cor, ícone e palavra. Tema segue o sistema e pode ser trocado no topo.

## Antes de publicar

- Alguém do curso revisar a classificação das optativas por área.
