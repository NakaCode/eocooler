# Moldura opcional: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o convidado liga e desliga a moldura na tela da câmera; a foto (ao vivo, prévia, guardada, salva/postada) segue a escolha.

**Architecture:** só a página do convidado muda (`foto/`). A decisão "com / esperar / sem" vira uma função pura em `js/foto-util.js`; `js/foto.js` passa a perguntar a ela em vez de olhar só se a moldura carregou. Banco, painel e telão ficam como estão.

**Tech Stack:** HTML/CSS/JS puro; Node 24 `node:test`; navegador do painel contra a imitação do Supabase (`scratchpad/mock/mock.mjs`, porta 55321) e o servidor local `cooler` (porta 5173).

**Spec:** `docs/superpowers/specs/2026-12-11-moldura-opcional-design.md`

## Global Constraints

- Prazo: no ar antes das 21h de 12/12/2026 (a câmera da Colônia abre nessa hora).
- Começa com a moldura **ligada**; a escolha dura enquanto a página estiver aberta.
- Com a moldura ligada, continua valendo: sem moldura carregada, não sai foto.
- Textos exatos: rótulo do botão "Tirar a moldura" (ligada) / "Pôr a moldura" (desligada). Reserva ligada: "Não deu para abrir a câmera aqui dentro. Tira a foto com a câmera do celular que a moldura entra depois." Reserva desligada: "Não deu para abrir a câmera aqui dentro. Tira a foto com a câmera do celular."
- Visual: botão `.redondo` igual ao de trocar câmera, à esquerda do disparador; desligado = ícone riscado. Sem pílula, sem vidro.
- Cache: subir o `?v=` de `foto.js`, `foto.css` e do import de `foto-util.js` antes do push.

## Review Focus

1. **Moldura fora do ar e o convidado desliga** → o botão de foto libera na hora e a foto sai sem moldura; ligando de novo, volta a esperar. Verificação 2b.
2. **Festa sem moldura** → o botão não aparece e a foto funciona. Verificação 2c.
3. **Câmera do celular (reserva) com a moldura desligada** → não espera moldura e a prévia sai sem ela. Verificação 2d.
4. **"Tirar outra" depois de desligar** → continua desligada. Verificação 2e.
5. **Desligar e ligar rápido enquanto a moldura carrega** → nunca fica o botão de foto liberado com a moldura ligada e ainda carregando. Verificação 2b.

---

### Task 1: decisão da moldura (utilitário)

**Files:**
- Modify: `js/foto-util.js`
- Test: `tests/foto-util.test.mjs`

**Interfaces:**
- Produces: `export function estadoMoldura({ temMoldura, ligada, carregada }): "com" | "esperar" | "sem"`

- [ ] **Step 1: testes que falham** (no fim de `tests/foto-util.test.mjs`, importando `estadoMoldura`)

```js
test("moldura opcional: festa sem moldura → sem", () => {
  assert.equal(estadoMoldura({ temMoldura: false, ligada: true, carregada: false }), "sem");
});
test("moldura opcional: desligada pelo convidado → sem, mesmo carregando", () => {
  assert.equal(estadoMoldura({ temMoldura: true, ligada: false, carregada: false }), "sem");
});
test("moldura opcional: ligada e carregada → com", () => {
  assert.equal(estadoMoldura({ temMoldura: true, ligada: true, carregada: true }), "com");
});
test("moldura opcional: ligada e ainda carregando → esperar", () => {
  assert.equal(estadoMoldura({ temMoldura: true, ligada: true, carregada: false }), "esperar");
});
```

- [ ] **Step 2:** `node --test "tests/*.test.mjs"` — Expected: FAIL (o arquivo não importa: `estadoMoldura` não existe).
- [ ] **Step 3:** implementar `estadoMoldura` em `js/foto-util.js`.
- [ ] **Step 4:** `node --test "tests/*.test.mjs"` — Expected: `ℹ pass 28`, `ℹ fail 0`.
- [ ] **Step 5:** commit "Moldura opcional: decisão com/esperar/sem".

### Task 2: botão na câmera

**Files:**
- Modify: `foto/index.html` (o `<span class="vazio">` dos controles vira `<button class="redondo" id="moldura-alterna" aria-pressed="true" aria-label="Tirar a moldura">` com ícone; `?v=`), `js/foto.js`, `css/foto.css`
- Teste: verificações no navegador abaixo (a imitação precisa de uma festa sem moldura: `testesemmd` com `moldura: null`, e a linha 54 do mock passa a respeitar `null`)

**Interfaces:**
- Consumes: `estadoMoldura` (Task 1)

- [ ] **Step 1: verificação que falha.** Em `/foto/?f=testecam23`, com `getUserMedia` trocado por um canvas azul: existe `#moldura-alterna` visível; clicar deixa `aria-pressed="false"`; tirar a foto dá na prévia o pixel (540, 30) azul (sem moldura). Expected agora: FAIL (não há botão).
- [ ] **Step 2: implementar.**
  - estado `molduraLigada = true`; tudo que hoje olha "a moldura carregou?" (`faltaMoldura`, `desenhar`, `disparar`, `deArquivo`) passa a usar `estadoMoldura`.
  - um único ponto acerta o botão de foto e o aviso "Carregando a moldura…" a partir do estado (chamado ao ligar a câmera, ao alternar a moldura e quando a moldura termina de carregar). Desligar durante a espera libera na hora; ligar sem moldura carregada trava de novo.
  - `deArquivo` só espera a moldura se ela estiver ligada; se o convidado desligar durante a espera, segue sem.
  - a `<img class="moldura">` do visor da câmera some com a moldura desligada (a da tela de abertura não muda).
  - botão escondido quando `festa.moldura` é vazio; rótulo, `aria-pressed` e texto da reserva conforme os textos exatos.
  - CSS: `#moldura-alterna` no lugar do `.vazio` (`justify-self: start`), ícone riscado quando `aria-pressed="false"`.
- [ ] **Step 3: verificações no navegador** (todas devem passar):
  - 2a. A verificação do Step 1 passa; clicar de novo volta `aria-pressed="true"` e a próxima foto tem moldura no pixel (540, 30).
  - 2b. `/foto/?f=testesemmo` (moldura 404): disparador travado e "Carregando a moldura…" visível; desligar → libera e o aviso some; foto sai sem moldura; ligar de novo → trava e o aviso volta. Alternar três vezes seguidas termina coerente com o estado final.
  - 2c. `/foto/?f=testesemmd`: botão escondido; foto funciona.
  - 2d. Reserva (`getUserMedia` falha) em `testesemmo` com a moldura desligada: o texto da reserva é o "desligado"; enviar um arquivo dá prévia sem moldura e sem espera.
  - 2e. Desligar, tirar, "Usar essa", "Tirar outra": o botão continua `aria-pressed="false"`.
- [ ] **Step 4:** suíte inteira: `node --test "tests/*.test.mjs"` (28/28), `camera.sql` e `agenda.sql` no PGlite.
- [ ] **Step 5:** subir os `?v=`, commit "Moldura opcional na câmera da festa" e push na main; conferir no site publicado que `foto/` serve a versão nova.
