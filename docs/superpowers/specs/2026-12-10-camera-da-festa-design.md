# Câmera da festa: desenho

Data: 10/12/2026 (quinta). Precisa estar funcionando na **Colônia de Férias, 22ª edição do Cooler**,
sábado **12/12/2026, 22h, Boteco Brahma, Mostardas** (festa só para convidados).

## A ideia e o porquê

No telão da festa (o mesmo que passa os patrocinadores) aparece um QR Code. O convidado aponta o
celular, abre uma página do site, sem instalar nada e sem criar conta, com a câmera ao vivo e a
moldura temática da festa por cima. Ele tira a foto, a foto vai para o banco da organização e, na
mesma hora, ele pode salvar ou postar a foto com a moldura.

Por quê:
- **Para a organização:** no pós-festa, ter as fotos tiradas pelas pessoas para usar na divulgação.
- **Para o convidado:** ficar com uma foto bonita da festa. Cada Story postado com a moldura
  (que leva o @coolermost) é propaganda da próxima festa.
- A **dona** do Cooler não tem acesso ao Supabase (quem tem é o dono do projeto, Garatu Labz).
  Por isso ela vê, baixa e apaga as fotos pelo **painel** (`/admin/`), onde já faz login.

## Metas

1. O convidado vai do QR até a foto enviada em poucos toques, com a moldura visível enquanto enquadra.
2. Toda foto que a pessoa escolhe usar chega à organização, mesmo com o 4G ruim de um boteco cheio.
3. Depois de enviar, o convidado salva a foto ou posta (Stories, WhatsApp…) pelo menu de
   compartilhar do próprio celular.
4. A dona vê a galeria de cada festa no painel, baixa tudo de uma vez e apaga quando quiser.
5. As fotos se apagam sozinhas depois de um prazo, para liberar o espaço do plano grátis.
6. Dar tempo para sábado, com um teste em celular de verdade na sexta.

## Fora desta versão (para sábado)

- Galeria pública no site (fotos dos convidados não aparecem em lugar nenhum público).
- Moderação/aprovação antes de guardar; filtros, figurinhas, vídeo, boomerang.
- Escolher entre várias molduras; a dona trocar a moldura pelo painel (nesta versão quem sobe
  a moldura é o Garatu Labz; fica como próximo passo).
- Limite de fotos por pessoa (o limite é por festa, ver abaixo).

## O que não pode acontecer (mesmo se "funcionar")

- O convidado ter que instalar app, criar conta ou fazer login.
- Foto de convidado aparecer em público sem a dona escolher.
- A tela travar esperando a internet: a pessoa tem que poder salvar/postar mesmo com o envio pendente.
- A moldura cobrir o rosto: o centro da imagem fica livre.
- Usar a imagem das pessoas sem aviso (direito de imagem/LGPD): o aviso aparece antes da câmera abrir.
- Perder fotos que a dona ainda não baixou sem que ela saiba quando vão sumir.

## Restrições

- Site estático no GitHub Pages (HTTPS, exigido pela câmera do navegador) + Supabase **na conta do
  Garatu Labz**, plano grátis: **1 GB** de arquivos e **5 GB** de tráfego por mês.
  O projeto de produção já está ligado (`js/banco.js`).
- Nada que exija conta ou credencial da cliente (regra do projeto).
- Câmera no navegador: Safari no iPhone e Chrome no Android funcionam. Navegadores embutidos (abrir o
  QR pelo app do Instagram, alguns leitores de QR) podem bloquear a câmera, e aí entra a reserva.
- Prazo: sábado 12/12, 22h.

## Caminhos considerados

1. **Câmera ao vivo no site com a moldura por cima (escolhido pelo usuário).** A página abre a
   câmera dentro do navegador e a pessoa vê a moldura enquanto enquadra. Se o navegador bloquear a
   câmera, a página cai sozinha no caminho 2. Contra: em lugar escuro a foto sai um pouco pior que a
   da câmera nativa, e exige mais teste.
2. **Câmera nativa do celular, moldura aplicada depois.** Foto melhor no escuro (flash, modo noturno)
   e funciona em qualquer celular; mas a pessoa não vê a moldura ao enquadrar. Fica só como reserva
   do caminho 1.

Descartados: **serviço pronto de fotos para eventos** (pago por festa, com a marca deles e as fotos no
sistema deles) e **filtro próprio no Instagram** (a Meta encerrou as ferramentas de filtro de
terceiros em 2025, e as fotos não chegariam à organização).

Guardar as fotos: no **Supabase que o site já usa** (já guarda as logos dos parceiros e já tem o
login da dona). Não houve alternativa séria: Google Drive via script teria limite de envios simultâneos
justo no pico da festa.

## Como funciona: convidado

Endereço: `https://nakacode.github.io/eocooler/foto/?f=<id da festa>` (o id é o uuid da festa, que
ninguém adivinha; o link só circula pelo QR).

1. **Abertura.** Nome da festa, a moldura em miniatura e o aviso:
   "As fotos que você enviar vão para o É o Cooler e podem aparecer nas nossas redes. Só a
   organização vê o que chega." (texto final ajustável). Botão "Abrir câmera".
   - Se a câmera da festa ainda não abriu: "A câmera abre às 21h de 12/12".
   - Se já fechou: "A câmera dessa festa já fechou. Valeu!".
2. **Câmera.** Tela cheia em 9:16 com a moldura por cima. Botões: disparar e trocar frente/trás.
   Na câmera da frente, a tela pisca branco no clique (faz papel de flash). A prévia da frente é
   espelhada (como num espelho) e a foto salva fica igual ao que a pessoa viu. A moldura nunca
   espelha.
3. **Prévia.** A foto pronta, com a moldura. "Refazer" ou "Usar essa". Campo opcional
   "Seu @ no Instagram" (para a organização marcar a pessoa se repostar).
4. **Usar essa.** O envio começa na hora, em segundo plano, e a tela já mostra "Salvar / Postar"
   (menu de compartilhar do celular com o arquivo; onde não houver, baixa o arquivo) e
   "Tirar outra". Um indicador discreto mostra "enviando…" → "enviada ✓".
   - Se a internet falhar, o envio tenta de novo sozinho. A foto fica guardada no celular e, se a
     pessoa fechar a página, sai na próxima vez que ela abrir o link, desde que a câmera ainda esteja
     aberta.
5. **Reserva.** Se a câmera ao vivo não abrir, o botão vira "Tirar foto" com a câmera nativa, e a
   moldura é aplicada na prévia (passo 3 em diante igual).

A foto final é um JPEG 1080×1920 (tamanho de Story), comprimido para ficar em torno de 300 a 500 KB.
Junto vai uma miniatura pequena para a galeria do painel carregar rápido.

**O que vai para o banco é a foto com moldura** (decisão do usuário: são festas temáticas, a foto faz
sentido com a moldura da festa). É o mesmo arquivo que o convidado salva e posta, guardado uma vez só.
Não existe versão limpa depois.

## Como funciona: banco

- Festa ganha dois horários: **câmera abre** e **câmera fecha** (vazios = câmera desligada).
  Padrão ao ligar: abre 1 h antes do horário da festa e fecha às 14h do dia seguinte (dá tempo de
  sair o que ficou pendente). Para a Colônia de Férias: 12/12 21h até 13/12 14h.
- Balde **privado** `fotos` no Storage, uma pasta por site e por festa.
  - Qualquer pessoa (sem login) só pode **enviar**, e só quando: a festa existe, a câmera dela está
    aberta agora, o arquivo é JPEG dentro do limite de tamanho e a festa não passou do teto de fotos.
    Não pode ler, listar, trocar nem apagar.
  - Quem é membro do site (a dona) pode ver, baixar e apagar as fotos das festas do site.
- **Teto por festa:** 1000 fotos (ajustável), para que um link vazado não encha o 1 GB.
- O @ opcional do convidado é guardado junto da foto.
- Testes das regras no mesmo esquema de `supabase/tests/agenda.sql`.

## Como funciona: painel da dona

Nova aba **Fotos** no painel, com as festas que têm câmera:

- Em cada festa: ligar/desligar a câmera e ver/ajustar os horários; **QR para o telão** (PNG 16:9
  com o QR e uma chamada curta, para entrar no loop dos patrocinadores, e o QR sozinho); contagem
  de fotos; e o aviso **"Essas fotos se apagam em 27/12. Baixe antes."**
- **Galeria:** grade com as miniaturas; tocar abre a foto grande, com "Baixar" e "Apagar"
  (para tirar alguma imprópria).
- **Baixar todas (.zip)** e, depois, **"Já baixei, apagar as fotos desta festa"** (com confirmação).

## Limpeza automática

As fotos de cada festa se apagam **15 dias depois da festa** (proposta; ajustável por site). Assim
ela tem dois fins de semana para baixar e, com festas semanais, cabem duas ou três festas de fotos no
1 GB. O botão de apagar depois de baixar libera o espaço antes.

Quem apaga: o workflow diário que já existe (`.github/workflows/manter-banco.yml`) ganha um passo que
apaga pela API do Storage as pastas das festas vencidas. Isso exige uma chave secreta do Supabase
guardada nos segredos do repositório (`SUPABASE_SECRET_KEY`), que o dono do projeto cria uma vez.

## A moldura da Colônia de Férias

Não existe moldura. O Garatu Labz monta uma a partir do flyer do post do Instagram
(`/p/DfzjwFhxzQF`), em PNG 1080×1920 com o centro transparente, no visual do flyer: rosa neon
sobre noite azul, letreiro "É o Cooler" na placa de madeira, "Colônia de Férias" em letra de pincel,
flamingo de boia, folhas de palmeira, e no pé "22ª edição · 12/12 · @coolermost".
Os letreiros são refeitos em alta resolução (o flyer é pequeno para ampliar). Flamingo e folhas
podem vir recortados do flyer. A moldura é da festa e segue o flyer, não o visual do site.

- Fonte do material: a imagem do post do Instagram, baixada com o OK do usuário (é o único arquivo
  que existe do flyer).
- Letra de pincel: uma fonte gratuita parecida com a do flyer *(decisão de quem constrói)*.
- Área livre: o miolo da imagem (por volta de 1080×1300 no meio) não recebe nada da moldura; a arte
  fica nas faixas de cima e de baixo e entra pouco pelas laterais *(decisão de quem constrói)*.
- O usuário aprova o visual da moldura antes de publicar.

## Colocar no ar

O projeto de produção do Supabase não está ligado ao terminal desta máquina (sem `supabase link`).
Por isso, a mudança no banco vai como um arquivo SQL que o usuário cola no SQL Editor do Supabase,
como já está no `supabase/LEIA-ME.md`. O site sobe com push na main (GitHub Pages).

## Baixar no celular ou no computador *(decisão de quem constrói)*

Não se sabe se a dona usa o painel no celular ou no computador. No computador, "Baixar todas" gera
um .zip. No celular (onde um .zip de centenas de MB falha e é ruim de usar), vira "Salvar no celular"
em lotes pelo menu de compartilhar, que manda as fotos direto para a galeria.

## Ordem de prioridade (decisão do usuário)

O usuário quer **tudo para sábado**, feito nesta ordem. O que não ficar pronto até a festa entra depois,
sem problema. Cada bloco só começa quando o anterior está publicado e testado.

1. **Essencial para a festa:** banco (horários da câmera, balde, regras, testes), página da câmera
   com a reserva da câmera nativa, moldura da Colônia de Férias e o QR para o telão (enquanto o
   painel não tiver o QR, o Garatu Labz entrega o PNG pronto). Câmera da festa programada para
   abrir 12/12 às 21h. O usuário cola o SQL no Supabase, aprova a moldura e testa no celular de
   verdade (de preferência um iPhone e um Android) com uma janela de teste aberta; as fotos de teste
   são apagadas depois.
2. **Aba Fotos no painel:** galeria, baixar (.zip ou salvar no celular), apagar
   uma ou todas, ligar a câmera e ajustar os horários, QR para o telão.
3. **Limpeza automática** de 15 dias (precisa do segredo `SUPABASE_SECRET_KEY` no GitHub; a primeira
   limpeza só aconteceria em 27/12).

## Fica com quem constrói

Bibliotecas (QR, .zip), parâmetros de compressão e de novas tentativas, nomes de arquivos e
colunas, layout exato das telas (seguindo o painel e o site atuais), e onde exatamente guardar o @.
