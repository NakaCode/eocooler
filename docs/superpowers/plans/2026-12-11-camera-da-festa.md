# Câmera da festa: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** QR no telão → página com câmera ao vivo e moldura da festa → foto com moldura no banco da organização e no celular do convidado; galeria no painel; limpeza em 15 dias.

**Architecture:** Página estática nova (`foto/`) no GitHub Pages, falando com o Supabase de produção só por `fetch` (RPC + Storage), sem login. Regras de quem pode enviar ficam no banco (política do Storage chamando uma função). Painel ganha uma aba em módulo próprio. Limpeza roda no workflow diário que já existe.

**Tech Stack:** HTML/CSS/JS puro (como o resto do site), `getUserMedia` + `<canvas>`, IndexedDB para a fila de envio, Web Share API; Supabase (Postgres, Storage, RLS); `qrcode-generator` e `fflate` por CDN (jsdelivr, como o supabase-js do painel); Node 24 `node:test` para os utilitários; Edge headless para renderizar a moldura.

**Spec:** `docs/superpowers/specs/2026-12-10-camera-da-festa-design.md`

## Global Constraints

- Prioridade (decisão do usuário): Tarefas 1–6 são o essencial para sábado 12/12; Tarefa 7 (painel) e Tarefa 8 (limpeza) vêm depois, na ordem. Cada uma só começa com a anterior publicada e testada.
- Foto guardada = foto **com moldura**, JPEG **1080×1920**, alvo 300–500 KB, nunca acima de **1 MiB** (limite do balde). Miniatura 270×480 na subpasta `mini/`.
- Caminho no balde `fotos`: `<site>/<festa_id>/<arquivo>` e `<site>/<festa_id>/mini/<arquivo>`; `<arquivo>` = `<Date.now()>-<6 letras a-z0-9>[--<instagram>].jpg`.
- Câmera padrão: abre 1 h antes de `festas.hora` (sem hora: 21h), fecha às 14h do dia seguinte, no fuso do site. Colônia de Férias: **12/12 21:00 → 13/12 14:00 (-03)**.
- Teto: `sites.fotos_teto` padrão **1000** fotos por festa (miniaturas não contam). Limpeza: `sites.fotos_dias` padrão **15** dias após `festas.dia`.
- Endereço do convidado: `https://nakacode.github.io/eocooler/foto/?f=<camera_codigo>`; código de 10 letras do mesmo alfabeto de `interno.novo_codigo()`.
- Nada de chave secreta no site; só a publishable (`js/banco.js`). `SUPABASE_SECRET_KEY` só no segredo do GitHub (Tarefa 8).
- Visual das telas: o do site (fundo `#0a0c16`, Bricolage Grotesque / Instrument Sans, botões retos). Sem pílula com degradê, sem vidro fosco. A moldura segue o flyer, não o site.
- Textos fixos (exatos):
  - aviso: "As fotos que você enviar vão para o É o Cooler e podem aparecer nas nossas redes. Só a organização vê o que chega."
  - antes: "A câmera abre às {HH}h de {dd/mm}" (com minutos se houver: "21h30")
  - fechada: "A câmera dessa festa já fechou. Valeu!" · lotada: "A câmera dessa festa lotou. Valeu!" · inexistente: "Esse QR não é de nenhuma festa."
  - botões: "Abrir câmera", "Refazer", "Usar essa", "Salvar / Postar", "Tirar outra", reserva "Tirar foto"; campo "Seu @ no Instagram"; estado "enviando…" / "enviada ✓"
  - painel: "Essas fotos se apagam em {dd/mm}. Baixe antes." · "Já baixei, apagar as fotos desta festa"
- Cache: subir o `?v=` dos arquivos tocados no HTML antes de cada push.
- Banco local precisa do Docker Desktop aberto; `npx supabase start` na pasta do site.

## Review Focus

1. **Relógio do celular errado** → quem decide se a câmera está aberta é o servidor (`camera_festa.situacao`), nunca o `Date` do aparelho. Teste na Tarefa 1.
2. **Câmera do computador/Android vem deitada (1920×1080)** → recorte central em 9:16 sem esticar. Teste `recorteCobrir` na Tarefa 2.
3. **Foto escura e granulada passa de 1 MiB** → a qualidade do JPEG desce em degraus até caber; se nem assim, reduz a escala. Teste `qualidades` na Tarefa 2 + envio de 1,2 MB recusado na Tarefa 1.
4. **Envio recusado (4xx) não é falta de internet** → não tenta de novo para sempre: consulta `camera_festa` e mostra "fechada"/"lotada". Teste `deveTentarDeNovo` na Tarefa 2.
5. **@ digitado de qualquer jeito** ("@Fulano ", "fulano/", com acento) → vira minúsculo `[a-z0-9._]{1,30}` ou some, sem quebrar o nome do arquivo. Teste `limparInstagram` na Tarefa 2.

---

### Tarefa 1: Banco da câmera (essencial)

**Files:**
- Create: `supabase/migrations/20261211000000_camera.sql`
- Create: `supabase/tests/camera.sql`
- Modify: `supabase/seed-local.sql` (festa de teste: `camera_codigo = 'testecam23'`, `moldura = 'assets/molduras/teste.png'`, `camera_abre = now() - interval '1 hour'`, `camera_fecha = now() + interval '30 days'`)
- Modify: `supabase/LEIA-ME.md` (linha da migração nova + como ligar a câmera de uma festa)

**Interfaces:**
- Produces:
  - colunas `festas.camera_abre timestamptz`, `festas.camera_fecha timestamptz`, `festas.camera_codigo text unique` (check `^[a-z2-9]{10}$`, as letras do alfabeto de `novo_codigo`), `festas.moldura text` (check `^assets/molduras/[a-z0-9-]+\.png$`); check: abre/fecha ambos nulos ou `fecha > abre`.
  - colunas `sites.fotos_teto int not null default 1000 check (between 1 and 10000)`, `sites.fotos_dias int not null default 15 check (between 1 and 90)`.
  - balde privado `fotos`, `file_size_limit 1048576`, `allowed_mime_types {image/jpeg}`.
  - `public.camera_festa(p_codigo text) returns table (festa_id uuid, site_id text, titulo text, selo text, dia date, hora time, moldura text, camera_abre timestamptz, camera_fecha timestamptz, situacao text)` — security definer, anon+authenticated; `situacao in ('antes','aberta','fechada','lotada')`; zero linhas se o código não existe ou a câmera está desligada.
  - `public.foto_permitida(p_nome text) returns boolean` — security definer, execute só anon+authenticated (precisa estar em `public`: anon não tem `usage` em `interno`).
  - política `"convidado envia foto"` em `storage.objects` for insert to anon, authenticated, `with check (bucket_id = 'fotos' and public.foto_permitida(name))`; políticas de select/delete para membro do site da pasta (igual às de `parceiros`). Nenhuma de update.

- [ ] **Passo 1: Abrir o Docker Desktop e subir o banco local** — `npx supabase start`; esperado: API em `http://127.0.0.1:55321`.
- [ ] **Passo 2: Escrever `supabase/tests/camera.sql`** no mesmo formato de `agenda.sql` (copiar as utilidades `ok`, `erro_de`, `como_visitante`, `como`, `como_admin`). Cria uma festa com `camera_abre = now() - 1h`, `camera_fecha = now() + 1h`, código `'testecam23'`; outra com câmera no futuro; outra no passado. Testes (nome = mensagem do `ok`):
  - `'código inexistente não devolve nada'`: `(select count(*) from camera_festa('naoexiste2')) = 0`
  - `'câmera aberta'`, `'câmera antes de abrir'`, `'câmera fechada'`: `situacao` de cada uma
  - `'lotada quando chega no teto'`: com `fotos_teto = 2` e duas linhas em `storage.objects` na pasta (inseridas como admin), `situacao = 'lotada'`
  - `'miniatura não conta no teto'`: uma foto + duas `mini/` com teto 2 → `'aberta'`
  - `'visitante envia foto na festa aberta'`: como visitante, `insert into storage.objects (bucket_id, name) values ('fotos', 'cooler/<id>/1765500000000-abc123.jpg')` sem erro
  - `'visitante envia miniatura'`: mesmo, em `.../mini/1765500000000-abc123.jpg`
  - `'nome com @ aceito'`: `.../1765500000000-abc123--fulano.da_silva.jpg`
  - `'recusa festa fechada'`, `'recusa festa antes de abrir'`, `'recusa festa lotada'`, `'recusa site errado na pasta'` (`outro/<id>/...`), `'recusa nome fora do padrão'` (`../x.jpg`, `a.png`, `cooler/<id>/mini/mini/x.jpg`): `erro_de(...) is not null`
  - `'visitante não lê fotos'`: como visitante, `(select count(*) from storage.objects where bucket_id = 'fotos') = 0`
  - `'membro lê e apaga'`: como a conta de teste do `seed-local.sql`, select vê as linhas e delete apaga
  - `'camera_festa não expõe endereço'`: o tipo de retorno não tem `endereco`/`mapa` (checar `pg_get_function_result`)
- [ ] **Passo 3: Rodar e ver falhar** — `docker exec -i supabase_db_cooler psql -U postgres -v ON_ERROR_STOP=1 -f - < supabase/tests/camera.sql`; esperado: erro de coluna/função inexistente.
- [ ] **Passo 4: Escrever a migração.** `situacao` calcula com `now()`; teto conta `storage.objects` com `name like site||'/'||festa||'/%' and name not like site||'/'||festa||'/mini/%'`. `foto_permitida` valida o nome com `^([a-z0-9-]+)/([0-9a-f-]{36})/(mini/)?[0-9]{13}-[a-z0-9]{6}(--[a-z0-9._]{1,30})?\.jpg$`, depois festa do site, janela aberta e teto (a miniatura só exige janela aberta). Comentários em português, no tom das migrações existentes.
- [ ] **Passo 5: Rodar os testes novos e os antigos** — `npx supabase db reset`, depois `camera.sql` e `agenda.sql`; esperado: `TODOS OS TESTES PASSARAM` nos dois.
- [ ] **Passo 6: Conferir o limite de tamanho pela API** — com `curl` e a chave publishable local, enviar um JPEG de 1,2 MB para `/storage/v1/object/fotos/cooler/<id>/<nome válido>`; esperado: recusado (413/400). Um de 300 KB: aceito (200).
- [ ] **Passo 7: Commit** — `git add supabase/ && git commit -m "Banco da câmera da festa"`.

### Tarefa 2: Utilitários da câmera (essencial)

**Files:**
- Create: `js/foto-util.js` (módulo ES, sem DOM)
- Create: `tests/foto-util.test.mjs`

**Interfaces:**
- Produces (todas exportadas):
  - `recorteCobrir(largOrigem: number, altOrigem: number, largDestino: number, altDestino: number) → {sx, sy, sw, sh}` — recorte central que cobre o destino sem esticar.
  - `limparInstagram(texto: string) → string | null` — tira `@`, espaços e acentos, minúsculo, só `[a-z0-9._]`, 1–30; senão `null`.
  - `nomeArquivo(agora: number, aleatorio: string, instagram: string | null) → string` — `<agora>-<aleatorio>[--<instagram>].jpg`.
  - `caminhoFoto(site, festaId, nome)` / `caminhoMini(site, festaId, nome)` → string.
  - `qualidades() → number[]` — `[0.86, 0.78, 0.7, 0.62, 0.54]`.
  - `LIMITE_BYTES = 1000000` (margem abaixo de 1 MiB).
  - `esperaAntes(tentativa: number) → ms` — 2000, 5000, 10000, 20000, depois 30000 fixo.
  - `deveTentarDeNovo(status: number | null) → boolean` — `null` (rede) e `>= 500` e `408`/`429` sim; outros 4xx não.
  - `textoAntes(abreISO: string, fuso = "America/Sao_Paulo") → string` — "A câmera abre às 21h de 12/12" / "…às 21h30 de 12/12".

- [ ] **Passo 1: Escrever os testes** (`node:test` + `assert/strict`):
  - `recorteCobrir(1920,1080,1080,1920)` → `{sx: 656.25, sy: 0, sw: 607.5, sh: 1080}`; `recorteCobrir(1080,1920,1080,1920)` → origem inteira; `recorteCobrir(720,1280,1080,1920)` → origem inteira.
  - `limparInstagram(" @Fulano.Da_Silva ") === "fulano.da_silva"`; `limparInstagram("joão") === "joao"`; `limparInstagram("fulano/")=== "fulano"`; `limparInstagram("@") === null`; `limparInstagram("a".repeat(31)) === null`.
  - `nomeArquivo(1765500000000, "abc123", null) === "1765500000000-abc123.jpg"`; com `"fulano"` → `"1765500000000-abc123--fulano.jpg"`; o resultado sempre casa com a regex do Passo 4 da Tarefa 1.
  - `qualidades()` decrescente, primeiro 0.86.
  - `esperaAntes(0..5)` = `[2000,5000,10000,20000,30000,30000]`.
  - `deveTentarDeNovo(null)`, `(500)`, `(503)`, `(429)`, `(408)` true; `(400)`, `(403)`, `(413)` false.
  - `textoAntes("2026-12-13T00:00:00Z") === "A câmera abre às 21h de 12/12"`; `textoAntes("2026-12-13T00:30:00Z") === "A câmera abre às 21h30 de 12/12"`.
- [ ] **Passo 2: Rodar e ver falhar** — `node --test tests/`; esperado: falha de import.
- [ ] **Passo 3: Implementar `js/foto-util.js`.** `textoAntes` com `Intl.DateTimeFormat("pt-BR", { timeZone })`.
- [ ] **Passo 4: Rodar e ver passar** — `node --test tests/`; esperado: todos `ok`.
- [ ] **Passo 5: Commit** — `git add js/foto-util.js tests/ && git commit -m "Utilitários da câmera"`.

### Tarefa 3: Página da câmera (essencial)

**Files:**
- Create: `foto/index.html` (`<html lang="pt-BR" data-sem-previa>`, `noindex`, carrega `../js/banco.js` e `../js/foto.js` como módulo)
- Create: `js/foto.js` (módulo; importa `./foto-util.js`)
- Create: `css/foto.css`

**Interfaces:**
- Consumes: `window.COOLER_BANCO.{url, chave, rpc}` (`js/banco.js`); `camera_festa`, balde `fotos` (Tarefa 1); tudo da Tarefa 2.
- Produces: nada que outras tarefas chamem; a moldura entra por `festas.moldura` (Tarefa 4).

Telas, nesta ordem (uma `<section>` por estado, só uma visível):
1. **Carregando** → `rpc("camera_festa", { p_codigo })` com `?f=`. Zero linhas → texto "inexistente". `antes`/`fechada`/`lotada` → texto da Global Constraints (sem botão de câmera).
2. **Abertura** (`aberta`) → título/selo da festa, moldura em miniatura, aviso, botão "Abrir câmera".
3. **Câmera** → `<video>` em tela cheia recortado em 9:16 (CSS `object-fit: cover`), moldura `<img>` por cima, disparador e trocar frente/trás. Pedido: `getUserMedia({ video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })`. Frente: vídeo com `scaleX(-1)` e, no clique, tela branca por ~250 ms com a captura no meio.
4. **Prévia** → canvas 1080×1920: vídeo (espelhado se frente) via `recorteCobrir`, depois a moldura **sem espelhar**. Botões "Refazer" / "Usar essa"; campo "Seu @ no Instagram".
5. **Pronta** → gera o JPEG (primeira qualidade de `qualidades()` que fique ≤ `LIMITE_BYTES`; se nenhuma, redesenha a 0,85 de escala e repete) e a miniatura; põe os dois na fila; mostra "Salvar / Postar" (`navigator.canShare({ files })` → `navigator.share`; senão `<a download="cooler-<festa>.jpg">`), "Tirar outra" e o indicador "enviando…" / "enviada ✓".
- **Reserva:** se `getUserMedia` não existir ou rejeitar, a tela 3 vira um botão "Tirar foto" com `<input type="file" accept="image/*" capture="user">`; a imagem entra no mesmo canvas da tela 4 (`createImageBitmap`).
- **Fila (IndexedDB `cooler-fotos`, store `fila`):** `{ caminho, blob, caminhoMini, mini }`. Envio: `POST {url}/storage/v1/object/fotos/{caminho}` com `apikey`, `Content-Type: image/jpeg`, `x-upsert: false` (e `Authorization: Bearer` só se a chave começar com `eyJ`, como em `banco.js`); primeiro a miniatura, depois a foto; ao dar certo, apaga da fila. Falha: `deveTentarDeNovo` → espera `esperaAntes(n)`; também tenta no evento `online` e ao abrir a página. 409 (já existe) conta como enviada. 4xx sem nova tentativa → consulta `camera_festa` e mostra o texto de `fechada`/`lotada`, mantendo "Salvar / Postar".

- [ ] **Passo 1: Escrever as três telas e o CSS**; abrir com o servidor local (`preview_start {name: "cooler"}`) em `http://localhost:5173/foto/?f=testecam23`; esperado: tela de abertura com o título da festa de teste.
- [ ] **Passo 2: Conferir os estados sem câmera** — `?f=naoexiste2` → texto "inexistente"; mudar a festa de teste para câmera fechada (SQL local) → texto "fechada".
- [ ] **Passo 3: Câmera e prévia** — no navegador do painel, abrir a câmera (ou cair na reserva se não houver câmera) e tirar uma foto; esperado: prévia 1080×1920 com a moldura legível (não espelhada). Usar a moldura provisória `assets/molduras/teste.png` (retângulo vazado simples, apagada na Tarefa 4).
- [ ] **Passo 4: Envio** — "Usar essa"; esperado: "enviada ✓" e dois objetos novos em `storage.objects` (foto + `mini/`) no banco local, foto ≤ 1 MB.
- [ ] **Passo 5: Fila sem internet** — derrubar o banco local (`npx supabase stop`), tirar foto, fechar a aba, subir o banco, reabrir o link; esperado: a foto pendente sai sozinha.
- [ ] **Passo 6: Commit** — `git add foto/ js/foto.js css/foto.css assets/molduras/teste.png && git commit -m "Página da câmera da festa"`.

### Tarefa 4: Moldura da Colônia de Férias (essencial)

**Files:**
- Create: `divulgacao/molduras/colonia-de-ferias.html` (fonte da arte; pasta já fora do git)
- Create: `assets/molduras/colonia-de-ferias.png` (1080×1920, centro transparente)
- Delete: `assets/molduras/teste.png`

**Interfaces:**
- Produces: `assets/molduras/colonia-de-ferias.png`, usado em `festas.moldura`.

Arte (do flyer em `divulgacao/flyer-colonia-de-ferias/flyer.jpg`): faixa de cima com a placa de madeira "É o Cooler" e folhas de palmeira; faixa de baixo com "Colônia de Férias" refeito em fonte de pincel gratuita (branco + rosa neon com brilho), "22ª edição · 12/12 · @coolermost" e o flamingo de boia recortado do flyer; borda fina rosa neon. Miolo de ~1080×1300 livre.

- [ ] **Passo 1: Montar o HTML da moldura** (recortes do flyer com `clip-path`/máscara, letreiros em texto + `text-shadow`).
- [ ] **Passo 2: Renderizar com fundo transparente** — `msedge --headless --disable-gpu --hide-scrollbars --default-background-color=00000000 --window-size=1080,1920 --screenshot=<saída> <arquivo html>`; esperado: PNG 1080×1920 com o miolo transparente (conferir com PIL: alfa = 0 no ponto central).
- [ ] **Passo 3: Prévia para o usuário** — a moldura sobre uma foto de festa de `assets/galeria/`, mostrada a ele; ajustar até ele aprovar.
- [ ] **Passo 4: Commit** — `git add assets/molduras/ && git commit -m "Moldura da Colônia de Férias"`.

### Tarefa 5: Tela do QR para o telão (essencial)

**Files:**
- Create: `foto/telao.html` + `js/telao.js` (módulo; `qrcode-generator` de `https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm`)

**Interfaces:**
- Consumes: `camera_festa` (Tarefa 1) para o título.
- Produces: `foto/telao.html?f=<codigo>` — usado pelo painel na Tarefa 7.

Desenha num canvas 1920×1080: QR grande (correção M) apontando para `https://nakacode.github.io/eocooler/foto/?f=<codigo>`, título da festa, chamada "Aponta a câmera e tira tua foto com a moldura da festa", logo. Botões "Baixar slide (1920×1080)" e "Baixar só o QR".

- [ ] **Passo 1: Implementar e abrir** `http://localhost:5173/foto/telao.html?f=testecam23`; esperado: slide visível.
- [ ] **Passo 2: Conferir o QR** — ler o QR do PNG baixado com a câmera de um celular (ou decodificar no navegador do painel); esperado: abre o endereço da Global Constraints.
- [ ] **Passo 3: Commit** — `git add foto/telao.html js/telao.js && git commit -m "Slide do QR para o telão"`.

### Tarefa 6: Colocar no ar e testar no celular (essencial)

**Files:**
- Modify: `foto/index.html`, `foto/telao.html` (`?v=`)
- Create: `supabase/ligar-camera-colonia.sql` (não é migração: dado de produção)

- [ ] **Passo 1: Push** — `git push` na main; esperado: `https://nakacode.github.io/eocooler/foto/` responde em ~1 min.
- [ ] **Passo 2: Usuário cola no SQL Editor** o conteúdo de `20261211000000_camera.sql`.
- [ ] **Passo 3: Usuário cola `ligar-camera-colonia.sql`**, que faz `update festas set camera_codigo = interno.novo_codigo(), moldura = 'assets/molduras/colonia-de-ferias.png', camera_abre = now(), camera_fecha = now() + interval '3 hours' where site_id = 'cooler' and dia = '2026-12-12' returning camera_codigo` (janela de teste) e manda o código de volta.
- [ ] **Passo 4: Teste no celular de verdade** (iPhone e, se der, Android) — usuário aponta para o QR gerado em `foto/telao.html?f=<codigo>`, tira foto com a câmera da frente e de trás, salva/posta; esperado: fotos chegam (conferir com `select name from storage.objects where bucket_id = 'fotos'`).
- [ ] **Passo 5: Corrigir o que o teste mostrar** (cada correção = commit + push).
- [ ] **Passo 6: Janela de verdade e limpeza do teste** — usuário roda `update festas set camera_abre = '2026-12-12 21:00-03', camera_fecha = '2026-12-13 14:00-03' where site_id = 'cooler' and dia = '2026-12-12'` e apaga as fotos de teste no Storage (pela aba Storage do Supabase). Entregar o PNG do slide para o loop do telão.

### Tarefa 7: Aba Fotos no painel

**Files:**
- Create: `supabase/migrations/20261211010000_camera_painel.sql`, acrescentar testes em `supabase/tests/camera.sql`
- Create: `js/painel-fotos.js` (módulo; `fflate` de `https://cdn.jsdelivr.net/npm/fflate@0.8.2/+esm`)
- Modify: `admin/index.html` (botão `data-aba="fotos"`), `js/painel.js:340` (mapa de abas importa `verFotos`), `css/painel.css`

**Interfaces:**
- Produces (SQL, só `authenticated`, exigem membro):
  - `public.painel_fotos(p_site text) returns table (festa_id uuid, titulo text, dia date, hora time, camera_abre timestamptz, camera_fecha timestamptz, camera_codigo text, fotos int, apaga_em date)` — festas com câmera ligada ou com fotos, `dia desc`.
  - `public.ligar_camera(p_festa uuid, p_abre timestamptz default null, p_fecha timestamptz default null) returns text` (o código; padrões da Global Constraints; gera código se não houver).
  - `public.desligar_camera(p_festa uuid) returns void` (zera abre/fecha; mantém código e fotos).
- Produces (JS): `export async function verFotos(ctx)` em `js/painel-fotos.js`, com `ctx = { sb, SITE, corpo, el, botao, cabeca, vazio, avisar, ocupado, msgErro, carregando, estado }` montado em `painel.js`.

Tela: lista de festas de `painel_fotos` (estado da câmera, nº de fotos, "Essas fotos se apagam em {dd/mm}. Baixe antes."), ligar/desligar e horários (`datetime-local`), link "QR para o telão" (`../foto/telao.html?f=`). Galeria: `storage.list("<site>/<festa>/mini", { limit: 1000, offset })` + `createSignedUrls(..., 3600)`; tocar abre a foto grande com "Baixar" e "Apagar" (remove foto + miniatura); o @ aparece tirado do nome. Baixar todas: no computador, .zip (`zipSync`, nível 0) com progresso; em tela de toque com `navigator.canShare`, botões "Salvar 1–20", "Salvar 21–40"… (um `navigator.share({ files })` por toque). "Já baixei, apagar as fotos desta festa" com confirmação, removendo em lotes de 100.

- [ ] **Passo 1: Testes SQL** — `'visitante não chama painel_fotos'`, `'outro site não vê'`, `'ligar_camera usa 1 h antes e 14h do dia seguinte'`, `'ligar_camera mantém o código'`, `'apaga_em = dia + fotos_dias'`, `'contagem ignora miniaturas'`; rodar e ver falhar.
- [ ] **Passo 2: Migração**; rodar `camera.sql` e `agenda.sql`; esperado: tudo passa.
- [ ] **Passo 3: Aba Fotos**; conferir no painel local (conta de `seed-local.sql`) com as fotos enviadas na Tarefa 3: grade, foto grande, apagar uma, .zip abre com os arquivos, apagar todas.
- [ ] **Passo 4: Commit, push** e usuário cola a migração no SQL Editor.

### Tarefa 8: Limpeza automática

**Files:**
- Create: `supabase/migrations/20261211020000_limpeza_fotos.sql`, testes em `supabase/tests/camera.sql`
- Create: `scripts/limpar-fotos.mjs`
- Modify: `.github/workflows/manter-banco.yml`, `supabase/LEIA-ME.md`

**Interfaces:**
- Produces: `public.fotos_vencidas() returns table (pasta text)` — `"<site>/<festa_id>"` de toda pasta do balde `fotos` cuja festa não existe mais ou cujo `dia + fotos_dias < hoje` (no fuso do site); execute **só** para `service_role`.
- `scripts/limpar-fotos.mjs` — lê `SUPABASE_URL` e `SUPABASE_SECRET_KEY`; para cada pasta, lista `pasta/` e `pasta/mini/` (`POST /storage/v1/object/list/fotos`, 1000 por vez) e apaga (`DELETE /storage/v1/object/fotos` com `{ prefixes }`, lotes de 1000); imprime quantas apagou.

- [ ] **Passo 1: Testes SQL** — `'festa de 16 dias atrás vence'`, `'festa de 14 dias atrás não vence'`, `'pasta de festa apagada vence'`, `'anon e authenticated não chamam fotos_vencidas'`; ver falhar; migração; ver passar.
- [ ] **Passo 2: Script contra o banco local** — com a chave secreta local (`npx supabase status`) e uma festa vencida com fotos; esperado: pasta vazia depois, as outras intactas.
- [ ] **Passo 3: Workflow** — novo passo após o ping: pula com aviso se `SUPABASE_SECRET_KEY` não existir; senão `node scripts/limpar-fotos.mjs`.
- [ ] **Passo 4: Commit, push**; usuário cola a migração e cria o segredo `SUPABASE_SECRET_KEY` no GitHub; rodar o workflow à mão (`workflow_dispatch`) e ver "nada a apagar".
