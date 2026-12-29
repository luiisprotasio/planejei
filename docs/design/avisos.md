# Avisos na tela (toasts)

Regras para o aviso curto que aparece depois de uma ação, como "Tirei o 4º período" com "Desfazer". Partem de um guia que já usamos em outro projeto, adaptado ao Planejei.

## Regras que vêm do guia

- **Tempo pelo tamanho do texto:** 2 s mais 60 ms por caractere, entre 3 s e 10 s.
- **Barra de tempo:** linha de 3 px no pé do aviso, que encolhe da direita para a esquerda, em ritmo constante, até o aviso sair.
- **Pausa:** com o mouse ou o foco no aviso, o tempo e a barra param. Ao sair, continuam de onde estavam.
- **Fechar:** todo aviso tem um botão ×.
- **Erro não some sozinho:** sem barra, fundo vermelho, ícone "!" e `role="alert"`. Só sai pelo ×.
- **Entrada e saída suaves:** entra em 300 ms, subindo 18 px e crescendo de 97%, com `cubic-bezier(.2, .8, .2, 1)`. Sai em 320 ms, indo 28 px para o lado e sumindo.
- **Lugar:** canto de baixo, com até 380 px de largura, por cima da página. No celular, sobe para não cobrir nem ficar atrás de botão fixo.
- **Leitor de tela:** aviso comum em região `aria-live="polite"`; erro em `role="alert"`.
- **Movimento reduzido:** entra e sai sem deslocar. A barra continua, porque mostra o tempo.

## O que muda no Planejei

- **Com "Desfazer", no mínimo 8 s.** O tempo é o maior entre 8 s e a conta acima.
- **Um aviso por vez, sem pilha.** "Desfazer" só volta a última mudança. Dois avisos com "Desfazer" na tela prometeriam algo que o site não faz. O novo toma o lugar do anterior.
- **Botões com 44 px**, inclusive o ×.
- **Cores de `brand/tokens.css`:** fundo `--text`, letra `--bg` e barra `--brand`. O erro usa as cores de erro do projeto.
- **O tempo não depende da animação.** Se a barra falhar, o aviso ainda sai na hora certa e a mudança já está salva.
- **Com janela aberta, o aviso aparece dentro dela** e não cobre controle com foco.
- **Fechar pelo × mantém a mudança.** Quem fecha não desfaz. O foco vai para um lugar útil da tela.
- **O que fica na tela não é toast.** Plano ilegível, navegador que não salva e limite do curso continuam como avisos fixos na página.

## Textos

Diga o que aconteceu, no passado e em uma frase: "Estrutura de Dados foi para o 4º período." Se a mudança trouxe avisos, diga quantos. No erro, diga também o que fazer.
