# Nó, o mascote do Planejei

Guia de uso · versão 1.1 · dezembro de 2026

Complementa a seção 06 do [brandbook](Planejei_Brandbook_2026_v1.4.pdf). Se os dois divergirem, vale o brandbook.

![Nó acena e segura a bola vermelha, a próxima etapa](mascote/no-boas-vindas-light.svg)

## Quem é

Na Trilha, cada matéria é um ponto, e em um grafo cada ponto se chama nó. O mascote é um deles, com rosto e capelo. O pingente repete o vermelho da logo, a cor da próxima etapa.

O Nó é um colega veterano, calmo e acolhedor. Já se enrolou com pré-requisito e hoje ajuda quem está montando o semestre. Comemora junto, aponta caminhos sem mandar e não dá bronca.

Ele acompanha os momentos em que dá para travar: começar o plano, achar um problema, esperar. Também aparece na divulgação.

## Construção

D é o diâmetro do corpo. As medidas crescem juntas.

| Parte | Medida |
|---|---|
| Corpo | Círculo perfeito, diâmetro D |
| Contorno do corpo e do capelo | D ÷ 33 |
| Traço de braços e pernas | D ÷ 19, com pontas redondas |
| Capelo | 1,15 D de largura, com o pingente à esquerda |
| Tamanho mínimo de uma cena | 120 px |
| Tamanho mínimo do rosto | 32 px |

O rosto tem dois olhos ovais e uma boca em curva curta. A boca só abre no plano concluído. As mãos são luvas e os pés, sapatinhos, sempre na cor do corpo. O desenho é chapado, sem sombra, degradê ou textura.

## Cores

| Elemento | Tema claro | Tema escuro |
|---|---|---|
| Traço e rosto | `#141414` | `#F5F5F5` |
| Capelo | `#3D3A3A` | `#5F5A5A` |
| Corpo | `#FFFFFF` | `#201F1F` |
| Pingente e próxima etapa | `#C8102E` | `#C8102E` |
| Trilha e cenário | `#625E5E` | `#ABA6A6` |
| Sinal de "conferir" | `#8A5A00` | `#F2BE3E` |

O vermelho aparece só no pingente e na próxima etapa. Cor de estado fica no ícone da cena, nunca no corpo.

## Cenas

Na trilha, ponto cheio já foi feito, ponto vermelho é o próximo e ponto vazio ainda falta.

| Cena | Quando usar | O que o Nó faz | Arquivo |
|---|---|---|---|
| Boas-vindas | Primeiro acesso e divulgação (pose oficial) | Caminha, acena e segura a bola vermelha | `no-boas-vindas` |
| Por onde começo? | Plano vazio | Olha para o primeiro ponto da trilha | `no-comeco` |
| Recomendação | Ao lado de uma matéria sugerida | Aponta para o cartão | `no-recomendacao` |
| Conferir no SIGA | Falta um dado ou ele pode estar errado | Examina um "!" com a lupa | `no-conferir` |
| Falta pré-requisito | Matéria ainda trancada | Coça a cabeça diante do cadeado | `no-pre-requisito` |
| Plano concluído | Todas as matérias distribuídas | Pula sobre a trilha completa, com o capelo no ar | `no-concluido` |
| Espera | Carregando ou sem conexão | Descansa sentado na trilha | `no-espera` |
| Conversa com a IA | Convite para usar a própria IA | Conversa com um robô pequeno | `no-conversa-ia` |

O rosto sozinho está em `no-rosto`, para espaços pequenos.

## Regras de uso

Pode:

- Usar uma cena por tela, perto da mensagem.
- Esconder a ilustração em telas pequenas, se faltar espaço.
- Animar por até 220 ms. A entrada na tela inicial e o pulo do plano concluído podem chegar a 600 ms, uma vez. Com `prefers-reduced-motion` ativo, a cena fica parada.

Evite:

- Usar no lugar da logo ou encostado nela.
- Vestir o Nó com a marca ou o brasão da UFMG.
- Deixar fixo no canto, como botão de ajuda.
- Mostrar susto, choro ou bronca.
- Tirar o capelo. Só no plano concluído ele voa.

O texto da tela precisa fazer sentido sem a ilustração. Quando o texto já diz tudo, use `alt=""` para o leitor de tela não repetir a mensagem.

## Arquivos

Os SVGs ficam em `mascote/`, um para cada tema: `no-boas-vindas-light.svg` e `no-boas-vindas-dark.svg`. Um SVG carregado por `<img>` não lê as variáveis de cor da página, por isso o site troca o arquivo junto com o tema.

As artes originais estão em `mascote/fonte/`. Para trocar ou criar uma cena, ponha ali um PNG de 1024 × 1024 px com fundo branco, registre a cena em `SCENES`, no `build_mascote.py`, e rode:

```bash
python3 brand/build_mascote.py
```
