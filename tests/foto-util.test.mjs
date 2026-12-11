// Testes dos utilitários da câmera da festa:  node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  recorteCobrir, limparInstagram, nomeArquivo, caminhoFoto, caminhoMini,
  qualidades, LIMITE_BYTES, esperaAntes, deveTentarDeNovo, textoAntes,
} from "../js/foto-util.js";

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
