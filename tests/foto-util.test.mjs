// Testes dos utilitários da câmera da festa:  node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  recorteCobrir, limparInstagram, nomeArquivo, caminhoFoto, caminhoMini,
  qualidades, LIMITE_BYTES, esperaAntes, deveTentarDeNovo, textoAntes,
} from "../js/foto-util.js";
import { estadoMoldura } from "../js/foto-util.js";

// a mesma regra de public.foto_permitida (supabase/migrations/20261211000000_camera.sql)
const NOME_NO_BANCO = /^([a-z0-9-]+)\/([0-9a-f-]{36})\/(mini\/)?[0-9]{13}-[a-z0-9]{6}(--[a-z0-9._]{1,30})?\.jpg$/;

test("câmera deitada (1920x1080) vira recorte central em pé", () => {
  assert.deepEqual(recorteCobrir(1920, 1080, 1080, 1920), { sx: 656.25, sy: 0, sw: 607.5, sh: 1080 });
});

test("câmera já em 9:16 usa a imagem inteira", () => {
  assert.deepEqual(recorteCobrir(1080, 1920, 1080, 1920), { sx: 0, sy: 0, sw: 1080, sh: 1920 });
  assert.deepEqual(recorteCobrir(720, 1280, 1080, 1920), { sx: 0, sy: 0, sw: 720, sh: 1280 });
});

test("câmera mais alta que 9:16 corta em cima e embaixo", () => {
  const r = recorteCobrir(1000, 2000, 1080, 1920);
  assert.equal(r.sx, 0);
  assert.equal(r.sw, 1000);
  assert.ok(Math.abs(r.sh - 1777.7778) < 0.001, `sh ${r.sh}`);
  assert.ok(Math.abs(r.sy - 111.1111) < 0.001, `sy ${r.sy}`);
});

test("@ do Instagram é limpo", () => {
  assert.equal(limparInstagram(" @Fulano.Da_Silva "), "fulano.da_silva");
  assert.equal(limparInstagram("joão"), "joao");
  assert.equal(limparInstagram("fulano/"), "fulano");
  assert.equal(limparInstagram("instagram.com/@fulano"), "fulano");
  assert.equal(limparInstagram("https://www.instagram.com/fulano/?hl=pt-br"), "fulano");
});

test("@ vazio ou comprido demais some", () => {
  assert.equal(limparInstagram("@"), null);
  assert.equal(limparInstagram(""), null);
  assert.equal(limparInstagram(null), null);
  assert.equal(limparInstagram("a".repeat(31)), null);
  assert.equal(limparInstagram("a".repeat(30)), "a".repeat(30));
});

test("nome do arquivo", () => {
  assert.equal(nomeArquivo(1765500000000, "abc123", null), "1765500000000-abc123.jpg");
  assert.equal(nomeArquivo(1765500000000, "abc123", "fulano"), "1765500000000-abc123--fulano.jpg");
});

test("caminhos casam com a regra do banco", () => {
  const festa = "6f1c2a8e-0b1d-4c4e-9a3b-2d7f8e9a0b1c";
  for (const insta of [null, "fulano.da_silva", limparInstagram("@Joãozinho_99")]) {
    const nome = nomeArquivo(1765500000000, "x9y8z7", insta);
    assert.match(caminhoFoto("cooler", festa, nome), NOME_NO_BANCO);
    assert.match(caminhoMini("cooler", festa, nome), NOME_NO_BANCO);
  }
  assert.equal(caminhoMini("cooler", festa, "a.jpg"), `cooler/${festa}/mini/a.jpg`);
});

test("qualidade do JPEG desce em degraus a partir de 0,86", () => {
  const q = qualidades();
  assert.equal(q[0], 0.86);
  assert.ok(q.every((v, i) => i === 0 || v < q[i - 1]));
  assert.ok(LIMITE_BYTES < 1048576);
});

test("espera entre tentativas", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(esperaAntes), [2000, 5000, 10000, 20000, 30000, 30000]);
});

test("só tenta de novo quando é rede ou o servidor", () => {
  for (const s of [null, 500, 503, 429, 408]) assert.equal(deveTentarDeNovo(s), true, String(s));
  for (const s of [400, 403, 413]) assert.equal(deveTentarDeNovo(s), false, String(s));
});

test("texto de antes de abrir, no fuso de Brasília", () => {
  assert.equal(textoAntes("2026-12-13T00:00:00Z"), "A câmera abre às 21h de 12/12");
  assert.equal(textoAntes("2026-12-13T00:30:00Z"), "A câmera abre às 21h30 de 12/12");
});

/* ---------- correções da revisão final ---------- */
import { umDeCadaVez, passarFila, carregarImagem, tempoLimite } from "../js/foto-util.js";

const adiado = () => { let ok; const p = new Promise((r) => (ok = r)); return { p, ok }; };

test("fila: chamada durante uma passada roda de novo no fim, nunca duas ao mesmo tempo", async () => {
  let vezes = 0, juntas = 0, maximo = 0;
  const portas = [adiado(), adiado()];
  const rodar = umDeCadaVez(async () => {
    juntas++; maximo = Math.max(maximo, juntas);
    await portas[vezes++].p;
    juntas--;
  });
  const primeira = rodar();
  rodar(); rodar(); // chegam enquanto a primeira está subindo
  portas[0].ok();
  await new Promise((r) => setTimeout(r, 0));
  portas[1].ok();
  await primeira;
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(vezes, 2, "as duas chamadas extras viram uma passada só");
  assert.equal(maximo, 1);
});

const itemDe = (n) => ({ caminho: `s/f/${n}.jpg`, blob: `foto${n}`, caminhoMini: `s/f/mini/${n}.jpg`, mini: `mini${n}` });
const registro = (respostas) => {
  const subidas = [], tiradas = [], enviadas = [], recusadas = [];
  return {
    subidas, tiradas, enviadas, recusadas,
    subir: async (caminho) => { subidas.push(caminho); return respostas[caminho] ?? { ok: true }; },
    guardar: async () => {},
    tirar: async (c) => tiradas.push(c),
    aoEnviar: (i) => enviadas.push(i.caminho),
    aoRecusar: (i, s) => recusadas.push([i.caminho, s]),
  };
};

test("fila: envia a foto antes da miniatura (o banco só aceita miniatura de foto que chegou)", async () => {
  const r = registro({});
  const fim = await passarFila([itemDe(1)], r);
  assert.equal(fim, null);
  assert.deepEqual(r.subidas, ["s/f/1.jpg", "s/f/mini/1.jpg"]);
  assert.deepEqual(r.enviadas, ["s/f/1.jpg"]);
  assert.deepEqual(r.tiradas, ["s/f/1.jpg"]);
});

test("fila: foto recusada sai da fila e não trava as outras", async () => {
  const r = registro({ "s/f/1.jpg": { ok: false, status: 400 } });
  const fim = await passarFila([itemDe(1), itemDe(2)], r);
  assert.equal(fim, null);
  assert.deepEqual(r.recusadas, [["s/f/1.jpg", 400]]);
  assert.deepEqual(r.enviadas, ["s/f/2.jpg"]);
  assert.deepEqual(r.tiradas, ["s/f/1.jpg", "s/f/2.jpg"]);
});

test("fila: sem rede para a passada e devolve o status; a foto que já chegou não sobe de novo", async () => {
  const r = registro({ "s/f/mini/1.jpg": { ok: false, status: null } });
  const item = itemDe(1);
  const fim = await passarFila([item, itemDe(2)], r);
  assert.deepEqual(fim, { status: null });
  assert.equal(item.fotoOk, true);
  assert.deepEqual(r.enviadas, ["s/f/1.jpg"]);
  assert.deepEqual(r.tiradas, []);
  const r2 = registro({});
  await passarFila([item], r2);
  assert.deepEqual(r2.subidas, ["s/f/mini/1.jpg"]);
});

test("fila: miniatura recusada não segura a foto que já chegou", async () => {
  const r = registro({ "s/f/mini/1.jpg": { ok: false, status: 400 } });
  assert.equal(await passarFila([itemDe(1)], r), null);
  assert.deepEqual(r.tiradas, ["s/f/1.jpg"]);
  assert.deepEqual(r.recusadas, []);
});

// imagem de mentira: cada tentativa segue o roteiro (true = carrega, false = erro, 0 = carrega sem tamanho)
const imagens = (roteiro) => {
  let n = 0;
  return {
    tentativas: () => n,
    criar: () => {
      const passo = roteiro[n++];
      const img = { naturalWidth: 0 };
      Object.defineProperty(img, "src", { set() { setTimeout(() => { if (passo === false) img.onerror(); else { img.naturalWidth = passo ? 1080 : 0; img.onload(); } }, 1); } });
      return img;
    },
  };
};

test("moldura: só fica pronta depois de carregar de verdade", async () => {
  const f = imagens([true]);
  let pronta = false;
  const p = carregarImagem("m.webp", { criar: f.criar, espera: async () => {} }).then((i) => { pronta = true; return i; });
  assert.equal(pronta, false);
  const img = await p;
  assert.equal(img.naturalWidth, 1080);
});

test("moldura: tenta de novo quando falha ou vem sem tamanho", async () => {
  const f = imagens([false, 0, true]);
  const esperas = [];
  const img = await carregarImagem("m.webp", { criar: f.criar, espera: async (ms) => esperas.push(ms) });
  assert.equal(img.naturalWidth, 1080);
  assert.equal(f.tentativas(), 3);
  assert.deepEqual(esperas, [1000, 2000]);
});

test("tempoLimite funciona sem AbortSignal.timeout (iPhone com iOS 15)", async () => {
  const original = AbortSignal.timeout;
  try {
    AbortSignal.timeout = undefined;
    const s = tempoLimite(20);
    assert.equal(s.aborted, false);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(s.aborted, true);
  } finally {
    AbortSignal.timeout = original;
  }
});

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
