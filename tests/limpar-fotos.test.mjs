import { test } from "node:test";
import assert from "node:assert/strict";
import { limpar } from "../scripts/limpar-fotos.mjs";

// Storage + RPC de mentira, em memória: o suficiente para o script.
function falso(arquivos, vencidas, { statusRpc = 200 } = {}) {
  const guardados = new Set(arquivos);
  const pedidos = [];
  const fetch = async (endereco, { method, headers, body }) => {
    const caminho = new URL(endereco).pathname;
    const corpo = body ? JSON.parse(body) : {};
    pedidos.push({ caminho, method, headers, corpo });
    const resp = (status, dados) => ({ ok: status < 300, status, text: async () => JSON.stringify(dados) });
    if (caminho === "/rest/v1/rpc/fotos_vencidas") return statusRpc === 200 ? resp(200, vencidas.map((pasta) => ({ pasta }))) : resp(statusRpc, { message: "não" });
    if (caminho === "/storage/v1/object/list/fotos") {
      const pre = `${corpo.prefix}/`;
      const nomes = new Set();
      const itens = [];
      for (const a of [...guardados].sort()) {
        if (!a.startsWith(pre)) continue;
        const resto = a.slice(pre.length);
        const pasta = resto.includes("/") ? resto.split("/")[0] : null;
        if (pasta && !nomes.has(pasta)) { nomes.add(pasta); itens.push({ name: pasta, id: null }); }
        if (!pasta) itens.push({ name: resto, id: `id-${resto}` });
      }
      return resp(200, itens.slice(corpo.offset, corpo.offset + corpo.limit));
    }
    if (caminho === "/storage/v1/object/fotos" && method === "DELETE") {
      assert.ok(corpo.prefixes.length <= 1000, "lote de no máximo 1000");
      corpo.prefixes.forEach((p) => guardados.delete(p));
      return resp(200, corpo.prefixes.map((name) => ({ name })));
    }
    return resp(404, {});
  };
  return { fetch, guardados, pedidos };
}
const URL_ = "https://exemplo.supabase.co";
const calado = () => {};

test("apaga fotos e miniaturas das pastas vencidas e deixa as outras", async () => {
  const f = falso(["cooler/A/1-a.jpg", "cooler/A/mini/1-a.jpg", "cooler/B/2-b.jpg", "cooler/B/mini/2-b.jpg"], ["cooler/A"]);
  const r = await limpar({ url: URL_, chave: "sb_secret_x", fetch: f.fetch, log: calado });
  assert.deepEqual([...f.guardados].sort(), ["cooler/B/2-b.jpg", "cooler/B/mini/2-b.jpg"]);
  assert.deepEqual(r, { pastas: 1, arquivos: 2 });
});

test("lista de 1000 em 1000 e apaga em lotes de 1000", async () => {
  const muitos = Array.from({ length: 2500 }, (_, i) => `cooler/A/${String(i).padStart(13, "0")}-x.jpg`);
  const f = falso(muitos, ["cooler/A"]);
  const r = await limpar({ url: URL_, chave: "sb_secret_x", fetch: f.fetch, log: calado });
  assert.equal(f.guardados.size, 0);
  assert.equal(r.arquivos, 2500);
  assert.equal(f.pedidos.filter((p) => p.method === "DELETE").length, 3);
});

test("sem pasta vencida avisa que não há nada a apagar", async () => {
  const f = falso(["cooler/B/2-b.jpg"], []);
  const linhas = [];
  await limpar({ url: URL_, chave: "sb_secret_x", fetch: f.fetch, log: (l) => linhas.push(l) });
  assert.equal(f.guardados.size, 1);
  assert.match(linhas.at(-1), /Nada a apagar/);
});

test("erro do banco interrompe sem apagar nada", async () => {
  const f = falso(["cooler/A/1-a.jpg"], ["cooler/A"], { statusRpc: 401 });
  await assert.rejects(limpar({ url: URL_, chave: "sb_secret_x", fetch: f.fetch, log: calado }), /401/);
  assert.equal(f.guardados.size, 1);
});

test("chave nova vai só no apikey; chave antiga (JWT) vai também no Authorization", async () => {
  const nova = falso([], []);
  await limpar({ url: URL_, chave: "sb_secret_x", fetch: nova.fetch, log: calado });
  assert.equal(nova.pedidos[0].headers.apikey, "sb_secret_x");
  assert.equal(nova.pedidos[0].headers.Authorization, undefined);
  const velha = falso([], []);
  await limpar({ url: URL_, chave: "eyJabc", fetch: velha.fetch, log: calado });
  assert.equal(velha.pedidos[0].headers.Authorization, "Bearer eyJabc");
});
