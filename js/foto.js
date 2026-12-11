/* Câmera da festa: foto/?f=<código>.
   O convidado tira a foto com a moldura da festa (ou sem, se desligar); ela vai para o balde "fotos"
   (só a organização vê) e fica com ele para salvar/postar. Quem decide se a câmera
   está aberta é o banco (camera_festa), nunca o relógio do celular. */
import {
  recorteCobrir, limparInstagram, nomeArquivo, caminhoFoto, caminhoMini,
  qualidades, LIMITE_BYTES, esperaAntes, textoAntes,
  umDeCadaVez, passarFila, carregarImagem, tempoLimite, estadoMoldura,
} from "./foto-util.js?v=2026121202";

const B = window.COOLER_BANCO;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const LARG = 1080, ALT = 1920;

const TEXTOS = {
  fechada: "A câmera dessa festa já fechou. Valeu!",
  lotada: "A câmera dessa festa lotou. Valeu!",
  inexistente: "Esse QR não é de nenhuma festa.",
  rede: "Não deu para falar com a câmera da festa. Confere a internet e tenta de novo.",
};

const codigo = new URLSearchParams(location.search).get("f") || "";
let festa = null;          // linha de camera_festa
let moldura = null;        // Image carregada (null enquanto carrega ou se a festa não tem)
let molduraPronta = Promise.resolve(null);
let molduraLigada = true;  // o convidado pode desligar a moldura (vale até fechar a página)
let cameraPronta = false;  // câmera ao vivo ligada e mostrando imagem
let stream = null;
let frente = true;
let capturada = null;      // canvas da última foto (prévia)
let ultima = null;         // { caminho, blob }
const enviadas = new Set();
const recusadas = new Set();

/* ---------- telas ---------- */
function mostrar(id) {
  $$(".tela").forEach((t) => (t.hidden = t.id !== id));
  if (id !== "tela-camera") pararCamera();
}
function aviso(texto) {
  $("#aviso-texto").textContent = texto;
  mostrar("tela-aviso");
}
function preencherFesta() {
  $$("[data-festa-titulo]").forEach((n) => (n.textContent = festa.titulo || ""));
  $$("[data-festa-selo]").forEach((n) => (n.textContent = festa.selo || ""));
  if (festa.moldura) $$("[data-moldura]").forEach((n) => (n.src = `../${festa.moldura}`));
}

async function consultar() {
  const linhas = await B.rpc("camera_festa", { p_codigo: codigo });
  return linhas?.[0] || null;
}

function textoDaSituacao(f) {
  if (!f) return TEXTOS.inexistente;
  if (f.situacao === "antes") return textoAntes(f.camera_abre);
  return TEXTOS[f.situacao] || null;
}

async function iniciar() {
  if (!B?.ligado) return aviso(TEXTOS.rede);
  if (!/^[a-z2-9]{10}$/.test(codigo)) return aviso(TEXTOS.inexistente);
  try {
    festa = await consultar();
  } catch {
    return aviso(TEXTOS.rede);
  }
  if (festa) preencherFesta();
  if (!festa || festa.situacao !== "aberta") return aviso(textoDaSituacao(festa));
  // com a moldura ligada, nada de foto antes de ela carregar
  if (festa.moldura) {
    molduraPronta = carregarImagem(`../${festa.moldura}`).then((img) => {
      moldura = img;
      acertarDisparo();
      return img;
    });
  }
  mostrarEscolhaMoldura();
  mostrar("tela-abertura");
}

/* ---------- câmera ---------- */
const video = $("#video");

function pararCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

async function ligarCamera() {
  pararCamera();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("sem getUserMedia");
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: frente ? "user" : "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
  video.srcObject = stream;
  video.classList.toggle("espelho", frente);
  await video.play().catch(() => {});
  if (!video.videoWidth) await new Promise((ok) => video.addEventListener("loadedmetadata", ok, { once: true }));
}

const agoraMoldura = () =>
  estadoMoldura({ temMoldura: Boolean(festa?.moldura), ligada: molduraLigada, carregada: Boolean(moldura) });
const faltaMoldura = () => agoraMoldura() === "esperar";

// Um lugar só acerta o disparador e o aviso da moldura: ao ligar a câmera, ao ligar ou
// desligar a moldura e quando a moldura termina de carregar.
function acertarDisparo() {
  const esperando = faltaMoldura();
  $("#espera-moldura").hidden = !esperando;
  $("#disparar").disabled = !cameraPronta || esperando;
}

// para a câmera do celular: segue quando a moldura carrega ou quando o convidado a desliga
const esperarMoldura = () => new Promise((ok) => {
  const ver = () => (faltaMoldura() ? setTimeout(ver, 200) : ok());
  ver();
});

const TEXTO_RESERVA = "Não deu para abrir a câmera aqui dentro. Tira a foto com a câmera do celular";

function mostrarEscolhaMoldura() {
  const b = $("#moldura-alterna");
  b.hidden = !festa?.moldura;
  b.setAttribute("aria-pressed", String(molduraLigada));
  b.setAttribute("aria-label", molduraLigada ? "Tirar a moldura" : "Pôr a moldura");
  $("#tela-camera .moldura").hidden = !molduraLigada;
  $("#reserva p").textContent = molduraLigada ? `${TEXTO_RESERVA} que a moldura entra depois.` : `${TEXTO_RESERVA}.`;
}

function alternarMoldura() {
  molduraLigada = !molduraLigada;
  mostrarEscolhaMoldura();
  acertarDisparo();
}

async function abrirCamera() {
  mostrar("tela-camera");
  $("#reserva").hidden = true;
  $("#disparar").hidden = false;
  $("#trocar").hidden = false;
  cameraPronta = false;
  acertarDisparo();
  try {
    await ligarCamera();
  } catch {
    return usarReserva();
  }
  cameraPronta = true;
  acertarDisparo();
}

function usarReserva() {
  pararCamera();
  cameraPronta = false;
  acertarDisparo();
  $("#reserva").hidden = false;
  $("#disparar").hidden = true;
  $("#trocar").hidden = true;
}

// Desenha a fonte (vídeo ou foto) em 1080x1920 e a moldura por cima (se ligada), nunca espelhada.
function desenhar(fonte, larg, alt, espelhar) {
  const c = document.createElement("canvas");
  c.width = LARG;
  c.height = ALT;
  const g = c.getContext("2d");
  const r = recorteCobrir(larg, alt, LARG, ALT);
  g.save();
  if (espelhar) { g.translate(LARG, 0); g.scale(-1, 1); }
  g.drawImage(fonte, r.sx, r.sy, r.sw, r.sh, 0, 0, LARG, ALT);
  g.restore();
  if (agoraMoldura() === "com") g.drawImage(moldura, 0, 0, LARG, ALT);
  return c;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function disparar() {
  if (!video.videoWidth || faltaMoldura()) return;
  const botao = $("#disparar");
  botao.disabled = true;
  const flash = $("#flash");
  if (frente) { flash.classList.add("ativo"); await espera(180); }
  // religaram a moldura durante o clarão e ela ainda não carregou: não sai foto sem ela
  if (faltaMoldura()) {
    flash.classList.remove("ativo");
    return acertarDisparo();
  }
  capturada = desenhar(video, video.videoWidth, video.videoHeight, frente);
  flash.classList.remove("ativo");
  acertarDisparo();
  irParaPrevia();
}

async function deArquivo(arquivo) {
  // <img> já respeita a rotação gravada pelo celular (EXIF)
  await esperarMoldura();
  const url = URL.createObjectURL(arquivo);
  try {
    // onload em vez de decode(): decode() pode ficar parado sem nunca responder
    const img = await new Promise((ok, erro) => {
      const i = new Image();
      i.onload = () => (i.naturalWidth ? ok(i) : erro(new Error("sem tamanho")));
      i.onerror = erro;
      i.src = url;
    });
    await esperarMoldura(); // podem ter religado a moldura enquanto a foto abria
    capturada = desenhar(img, img.naturalWidth, img.naturalHeight, false);
    irParaPrevia();
  } catch {
    $("#reserva p").textContent = "Não deu para abrir essa foto. Tenta tirar de novo.";
  } finally {
    URL.revokeObjectURL(url);
  }
}

function irParaPrevia() {
  $("#previa").src = capturada.toDataURL("image/jpeg", 0.8);
  $("#previa").alt = $("#pronta").alt = agoraMoldura() === "com" ? "Sua foto com a moldura" : "Sua foto";
  mostrar("tela-previa");
}

/* ---------- arquivo final ---------- */
const comoBlob = (canvas, q) => new Promise((ok) => canvas.toBlob(ok, "image/jpeg", q));

function reduzir(canvas, fator) {
  const c = document.createElement("canvas");
  c.width = Math.round(canvas.width * fator);
  c.height = Math.round(canvas.height * fator);
  c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
  return c;
}

async function jpegQueCabe(canvas) {
  let atual = canvas;
  for (let rodada = 0; rodada < 4; rodada++) {
    for (const q of qualidades()) {
      const b = await comoBlob(atual, q);
      if (b && b.size <= LIMITE_BYTES) return b;
    }
    atual = reduzir(atual, 0.85);
  }
  return comoBlob(atual, 0.5);
}

const aleatorio = () => {
  const letras = "abcdefghijklmnopqrstuvwxyz0123456789";
  const v = crypto.getRandomValues(new Uint8Array(6));
  return [...v].map((n) => letras[n % letras.length]).join("");
};

async function usar() {
  const botao = $("#usar");
  botao.disabled = true;
  try {
    const nome = nomeArquivo(Date.now(), aleatorio(), limparInstagram($("#insta").value));
    const blob = await jpegQueCabe(capturada);
    const mini = await comoBlob(reduzir(capturada, 0.25), 0.7);
    ultima = { caminho: caminhoFoto(festa.site_id, festa.festa_id, nome), blob };
    $("#pronta").src = URL.createObjectURL(blob);
    mostrar("tela-pronta");
    estadoEnvio();
    await fila.guardar({ caminho: ultima.caminho, blob, caminhoMini: caminhoMini(festa.site_id, festa.festa_id, nome), mini, fotoOk: false });
    processarFila();
  } finally {
    botao.disabled = false;
  }
}

/* ---------- salvar / postar ---------- */
async function postar() {
  if (!ultima) return;
  const nomeLocal = `cooler-${(festa.titulo || "festa").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.jpg`;
  const arquivo = new File([ultima.blob], nomeLocal, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(arquivo);
  a.download = nomeLocal;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

/* ---------- fila de envio (sobrevive a fechar a página) ---------- */
const fila = (() => {
  const memoria = new Map();
  const abrir = new Promise((ok) => {
    try {
      const r = indexedDB.open("cooler-fotos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("fila", { keyPath: "caminho" });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
  const loja = async (modo) => (await abrir)?.transaction("fila", modo).objectStore("fila");
  const pedido = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
  return {
    async guardar(item) {
      const s = await loja("readwrite");
      if (s) await pedido(s.put(item)).catch(() => memoria.set(item.caminho, item));
      else memoria.set(item.caminho, item);
    },
    async tirar(caminho) {
      memoria.delete(caminho);
      const s = await loja("readwrite");
      if (s) await pedido(s.delete(caminho)).catch(() => {});
    },
    async todos() {
      const s = await loja("readonly");
      const doBanco = s ? await pedido(s.getAll()).catch(() => []) : [];
      return [...doBanco, ...memoria.values()];
    },
  };
})();

async function subir(caminho, blob) {
  const headers = { apikey: B.chave, "Content-Type": "image/jpeg", "x-upsert": "false", "cache-control": "max-age=31536000" };
  if (B.chave.startsWith("eyJ")) headers.Authorization = `Bearer ${B.chave}`;
  try {
    const r = await fetch(`${B.url}/storage/v1/object/fotos/${caminho}`, {
      method: "POST", headers, body: blob, signal: tempoLimite(60000),
    });
    if (r.ok) return { ok: true };
    const corpo = await r.text().catch(() => "");
    // já tinha chegado numa tentativa anterior: conta como enviada
    if (r.status === 409 || /"409"|Duplicate|already exists/i.test(corpo)) return { ok: true };
    return { ok: false, status: r.status };
  } catch {
    return { ok: false, status: null };
  }
}

let tentativa = 0;
let proxima = 0;

// Uma passada de cada vez; foto tirada durante um envio entra na passada seguinte.
const processarFila = umDeCadaVez(async () => {
  clearTimeout(proxima);
  const parou = await passarFila(await fila.todos(), {
    subir,
    guardar: fila.guardar,
    tirar: fila.tirar,
    aoEnviar: (item) => { enviadas.add(item.caminho); tentativa = 0; estadoEnvio(); },
    aoRecusar: recusou,
  });
  if (parou) {
    proxima = setTimeout(processarFila, esperaAntes(tentativa++));
    estadoEnvio(parou.status == null ? "sem-rede" : "tentando");
  }
});

// o banco recusou (câmera fechou, lotou…): não adianta insistir
async function recusou(item) {
  recusadas.add(item.caminho);
  let texto = "A foto não foi enviada.";
  try {
    const f = await consultar();
    const s = textoDaSituacao(f);
    if (s) texto = `A foto não foi enviada. ${s}`;
  } catch {}
  if (ultima?.caminho === item.caminho) estadoEnvio("recusada", texto);
}

function estadoEnvio(motivo, texto) {
  const el = $("#estado-envio");
  if (!ultima) return;
  el.className = "estado-envio";
  if (enviadas.has(ultima.caminho)) { el.textContent = "enviada ✓"; el.classList.add("ok"); return; }
  if (recusadas.has(ultima.caminho) || motivo === "recusada") { el.textContent = texto || "A foto não foi enviada."; el.classList.add("erro"); return; }
  if (motivo === "sem-rede") { el.textContent = "Sem internet agora. A foto sai sozinha quando voltar."; return; }
  el.textContent = "enviando…";
}

/* ---------- eventos ---------- */
$("#abrir").addEventListener("click", abrirCamera);
$("#disparar").addEventListener("click", disparar);
$("#moldura-alterna").addEventListener("click", alternarMoldura);
$("#trocar").addEventListener("click", async () => {
  frente = !frente;
  try {
    await ligarCamera();
  } catch {
    frente = !frente;
    try { await ligarCamera(); } catch { usarReserva(); }
  }
});
$("#arquivo").addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  e.target.value = "";
  if (f) deArquivo(f);
});
$("#refazer").addEventListener("click", () => (stream || !$("#reserva").hidden ? mostrar("tela-camera") : abrirCamera()));
$("#usar").addEventListener("click", usar);
$("#postar").addEventListener("click", postar);
$("#outra").addEventListener("click", abrirCamera);
addEventListener("online", processarFila);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return pararCamera();
  processarFila();
  if (!$("#tela-camera").hidden && $("#reserva").hidden) abrirCamera();
});

processarFila();
iniciar();
