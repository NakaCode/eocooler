# Moldura opcional: desenho curto

Data: 11/12/2026. Para a Colônia de Férias (12/12; a câmera abre às 21h).
Complementa `2026-12-10-camera-da-festa-design.md`.

## Por quê

O convidado pode querer a foto no sistema (para a organização postar) sem a moldura, ou
simplesmente não gostar da moldura. Isso muda uma decisão de 10/12: a foto guardada deixa de ser
sempre com moldura e passa a ser **do jeito que o convidado escolheu**.

## Metas, fora e anti-metas

- **Meta:** na tela da câmera, um botão liga e desliga a moldura. A câmera ao vivo, a prévia, a
  foto guardada no balde e a foto que ele salva ou posta seguem a escolha.
- Começa **ligada**. A escolha vale enquanto a página estiver aberta, inclusive em "Tirar outra".
- Festa sem moldura: o botão não aparece.
- Moldura ainda carregando: com ela desligada, o botão de foto libera na hora; ligar de novo volta
  a esperar ("Carregando a moldura…").
- Câmera do celular (modo reserva): o botão continua à mão; a foto segue a escolha.
- **Fora:** escolher depois de tirar (na prévia); a dona desligar essa opção por festa; o painel
  separar fotos com e sem moldura; mudar banco, painel ou telão.
- **Anti-meta:** sair foto sem moldura sem o convidado ter desligado. Com a moldura ligada, continua
  valendo a regra da revisão: sem moldura carregada, não sai foto.

## Caminhos

Um só faz sentido para amanhã: o botão na fileira de controles da câmera, no lugar vazio à esquerda
do disparador (do outro lado do "trocar câmera"). Os outros não servem agora:

- **Escolher na prévia:** precisaria guardar a foto crua e recompor; mais trabalho do que cabe até
  a festa, e o usuário aprovou o botão na câmera.
- **Perguntar antes de abrir a câmera:** um passo a mais para todo mundo, só para atender quem não
  quer a moldura.

## Como (decidido)

- Botão redondo igual ao de trocar câmera, com ícone de moldura; desligado, o ícone aparece riscado.
  `aria-pressed` acompanha; rótulo "Tirar a moldura" (ligada) / "Pôr a moldura" (desligada).
- A moldura por cima do vídeo some quando desligada.
- Modo reserva: o texto diz "…que a moldura entra depois" só com a moldura ligada; desligada, termina
  em "Tira a foto com a câmera do celular."
- A decisão "com / esperar / sem" fica numa função pura em `js/foto-util.js` (testável no Node).
- Banco, painel e telão: sem mudança.

## Para o construtor

O desenho exato do ícone e do estado riscado, dentro do visual do site (sem pílula, sem vidro).
