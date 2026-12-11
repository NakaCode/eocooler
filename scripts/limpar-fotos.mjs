/* Apaga do balde "fotos" as pastas das festas vencidas (dia + sites.fotos_dias) ou apagadas.
   Roda uma vez por dia no GitHub Actions (.github/workflows/manter-banco.yml) com a chave
   SECRETA, que só existe nos segredos do GitHub: nunca no site.
     SUPABASE_URL=https://xxx.supabase.co SUPABASE_SECRET_KEY=sb_secret_... node scripts/limpar-fotos.mjs */
import { pathToFileURL } from "node:url";

const POR_VEZ = 1000;

export async function limpar({ url, chave, fetch = globalThis.fetch, log = console.log }) {
  const cabecalho = { apikey: chave, "Content-Type": "application/json" };
  // chave antiga (service_role JWT) também vai no Authorization; a nova (sb_secret_) não
  if (chave.startsWith("eyJ")) cabecalho.Authorization = `Bearer ${chave}`;
  const pedir = async (caminho, metodo, corpo) => {
    const r = await fetch(`${url}${caminho}`, { method: metodo, headers: cabecalho, body: JSON.stringify(corpo ?? {}) });
    const texto = await r.text();
    if (!r.ok) throw new Error(`${metodo} ${caminho} → ${r.status} ${texto.slice(0, 200)}`);
    return texto ? JSON.parse(texto) : null;
  };

  const pastas = (await pedir("/rest/v1/rpc/fotos_vencidas", "POST", {})).map((l) => l.pasta);
  let total = 0;
  for (const pasta of pastas) {
    const arquivos = [];
    for (const sub of [pasta, `${pasta}/mini`]) {
      for (let offset = 0; ; offset += POR_VEZ) {
        const lista = await pedir("/storage/v1/object/list/fotos", "POST", { prefix: sub, limit: POR_VEZ, offset, sortBy: { column: "name", order: "asc" } });
        arquivos.push(...lista.filter((o) => o.id).map((o) => `${sub}/${o.name}`));
        if (lista.length < POR_VEZ) break;
      }
    }
    for (let i = 0; i < arquivos.length; i += POR_VEZ) {
      await pedir("/storage/v1/object/fotos", "DELETE", { prefixes: arquivos.slice(i, i + POR_VEZ) });
    }
    total += arquivos.length;
    log(`${pasta}: ${arquivos.length} arquivo(s) apagado(s)`);
  }
  log(pastas.length ? `Pronto: ${total} arquivo(s) de ${pastas.length} festa(s).` : "Nada a apagar.");
  return { pastas: pastas.length, arquivos: total };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const chave = process.env.SUPABASE_SECRET_KEY || "";
  if (!url || !chave) {
    console.log("SUPABASE_URL ou SUPABASE_SECRET_KEY faltando; nada a fazer.");
  } else {
    limpar({ url, chave }).catch((e) => { console.error(e.message); process.exit(1); });
  }
}
