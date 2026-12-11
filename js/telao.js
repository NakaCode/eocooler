/* Slide 1920x1080 com o QR da câmera da festa, para o loop do telão (foto/telao.html?f=<código>). */
import qrcode from "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm";

const B = window.COOLER_BANCO;
const $ = (s) => document.querySelector(s);
const codigo = new URLSearchParams(location.search).get("f") || "";
const endereco = new URL(`./?f=${encodeURIComponent(codigo)}`, location.href).href;
const ROSA = "#ff2f9e";

const carregar = (src) => new Promise((ok, erro) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = erro;
  i.src = src;
});

// QR como matriz; desenha com módulos pretos sobre branco e margem de 4 módulos
function desenharQR(g, x, y, tamanho) {
  const qr = qrcode(0, "M");
  qr.addData(endereco);
  qr.make();
  const n = qr.getModuleCount();
  const total = n + 8;
  const m = tamanho / total;
  g.fillStyle = "#fff";
  g.fillRect(x, y, tamanho, tamanho);
  g.fillStyle = "#000";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) g.fillRect(Math.floor(x + (c + 4) * m), Math.floor(y + (r + 4) * m), Math.ceil(m), Math.ceil(m));
    }
  }
}

// quebra o texto em linhas que caibam na largura
function linhas(g, texto, largura) {
  const palavras = texto.split(" ");
  const saida = [];
  let atual = "";
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (g.measureText(teste).width > largura && atual) { saida.push(atual); atual = p; } else atual = teste;
  }
  if (atual) saida.push(atual);
  return saida;
}

async function montar(festa) {
  await Promise.all([
    document.fonts.load('800 96px "Bricolage Grotesque"'),
    document.fonts.load('600 44px "Instrument Sans"'),
  ]).catch(() => {});
  const [logo, moldura] = await Promise.all([
    carregar("../assets/logo.png").catch(() => null),
    festa.moldura ? carregar(`../${festa.moldura}`).catch(() => null) : null,
  ]);

  const c = $("#slide");
  const g = c.getContext("2d");
  // fundo noite com brilho rosa e azul
  g.fillStyle = "#0a0c16";
  g.fillRect(0, 0, 1920, 1080);
  const brilho = (x, y, r, cor) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, cor);
    gr.addColorStop(1, "rgba(10,12,22,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 1920, 1080);
  };
  brilho(1500, 1080, 900, "rgba(255,47,158,0.35)");
  brilho(250, 0, 800, "rgba(42,59,255,0.30)");

  // QR grande à esquerda
  desenharQR(g, 120, 150, 780);

  // texto no meio
  const x = 980, largura = 520;
  if (logo) g.drawImage(logo, x, 150, 220, 220 * logo.height / logo.width);
  g.fillStyle = ROSA;
  g.font = '700 30px "Instrument Sans", sans-serif';
  g.fillText("CÂMERA DA FESTA", x, 360);
  g.fillStyle = "#fff";
  g.font = '800 92px "Bricolage Grotesque", sans-serif';
  let y = 450;
  for (const l of linhas(g, festa.titulo, largura)) { g.fillText(l, x, y); y += 92; }
  g.font = '600 42px "Instrument Sans", sans-serif';
  g.fillStyle = "#eef1f7";
  y += 30;
  for (const l of linhas(g, "Aponta a câmera e tira tua foto com a moldura da festa", largura)) { g.fillText(l, x, y); y += 54; }
  g.font = '500 30px "Instrument Sans", sans-serif';
  g.fillStyle = "#98a1b6";
  g.fillText("Sem app, sem cadastro.", x, Math.max(y + 30, 900));

  // prévia da moldura num "celular" à direita
  if (moldura) {
    const px = 1530, py = 150, pl = 290, pa = pl * 16 / 9;
    const fundo = g.createLinearGradient(px, py, px, py + pa);
    fundo.addColorStop(0, "#2b2f4a");
    fundo.addColorStop(1, "#12152a");
    g.fillStyle = fundo;
    g.fillRect(px, py, pl, pa);
    g.drawImage(moldura, px, py, pl, pa);
    g.strokeStyle = "rgba(255,255,255,0.25)";
    g.lineWidth = 3;
    g.strokeRect(px - 1.5, py - 1.5, pl + 3, pa + 3);
  }

  for (const b of ["#baixar-slide", "#baixar-qr"]) $(b).disabled = false;
}

function baixar(canvas, nome) {
  canvas.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }, "image/png");
}

export function canvasDoQR(tamanho = 1200) {
  const c = document.createElement("canvas");
  c.width = c.height = tamanho;
  desenharQR(c.getContext("2d"), 0, 0, tamanho);
  return c;
}

async function iniciar() {
  let festa = null;
  try {
    festa = (await B.rpc("camera_festa", { p_codigo: codigo }))?.[0] || null;
  } catch {}
  if (!festa) {
    $("#titulo").textContent = "Esse código não é de nenhuma festa com câmera.";
    $("#explica").hidden = true;
    $("#slide").hidden = true;
    return;
  }
  $("#titulo").textContent = festa.titulo;
  await montar(festa);
  const base = `qr-${codigo}`;
  $("#baixar-slide").addEventListener("click", () => baixar($("#slide"), `${base}-telao.png`));
  $("#baixar-qr").addEventListener("click", () => baixar(canvasDoQR(), `${base}.png`));
}

window.canvasDoQR = canvasDoQR; // para conferir o QR na verificação
iniciar();
