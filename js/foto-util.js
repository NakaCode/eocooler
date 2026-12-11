/* Utilitários da câmera da festa (sem DOM, testados em tests/foto-util.test.mjs). */

// Recorte central da origem que cobre o destino sem esticar (como object-fit: cover).
export function recorteCobrir(largOrigem, altOrigem, largDestino, altDestino) {
  const proporcao = largDestino / altDestino;
  if (largOrigem / altOrigem > proporcao) {
    const sw = altOrigem * proporcao;
    return { sx: (largOrigem - sw) / 2, sy: 0, sw, sh: altOrigem };
  }
  const sh = largOrigem / proporcao;
  return { sx: 0, sy: (altOrigem - sh) / 2, sw: largOrigem, sh };
}

// "@Fulano", "instagram.com/fulano/?hl=pt" -> "fulano"; o que não servir vira null.
export function limparInstagram(texto) {
  if (texto == null) return null;
  const semConsulta = String(texto).trim().split(/[?#]/)[0];
  const partes = semConsulta.split("/").filter(Boolean);
  const ultimo = partes.length ? partes[partes.length - 1] : "";
  const limpo = ultimo.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9._]/g, "");
  return limpo.length >= 1 && limpo.length <= 30 ? limpo : null;
}

export const nomeArquivo = (agora, aleatorio, instagram) =>
  `${agora}-${aleatorio}${instagram ? `--${instagram}` : ""}.jpg`;

export const caminhoFoto = (site, festaId, nome) => `${site}/${festaId}/${nome}`;
export const caminhoMini = (site, festaId, nome) => `${site}/${festaId}/mini/${nome}`;

// Qualidades do JPEG, da melhor para a menor, até a foto caber no limite.
export const qualidades = () => [0.86, 0.78, 0.7, 0.62, 0.54];
export const LIMITE_BYTES = 1000000; // o balde aceita até 1 MiB

// Espera antes de cada nova tentativa de envio.
export const esperaAntes = (tentativa) => [2000, 5000, 10000, 20000][tentativa] ?? 30000;

// status null = sem resposta (rede). 4xx que não seja tempo/limite = o banco recusou: não adianta insistir.
export const deveTentarDeNovo = (status) => status == null || status >= 500 || status === 408 || status === 429;

export function textoAntes(abreISO, fuso = "America/Sao_Paulo") {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(abreISO)).map((x) => [x.type, x.value]),
  );
  const hora = `${Number(p.hour)}h${p.minute === "00" ? "" : p.minute}`;
  return `A câmera abre às ${hora} de ${p.day}/${p.month}`;
}

// Roda `fn` uma vez de cada vez. Quem chama durante uma passada não se perde:
// a passada roda de novo no fim (várias chamadas viram uma só).
export function umDeCadaVez(fn) {
  let rodando = null;
  let deNovo = false;
  return function rodar() {
    if (rodando) { deNovo = true; return rodando; }
    rodando = (async () => {
      try {
        do { deNovo = false; await fn(); } while (deNovo);
      } finally {
        rodando = null;
      }
    })();
    return rodando;
  };
}

// Uma passada pela fila de envio. A foto vai antes da miniatura (o banco só aceita a
// miniatura de uma foto que já chegou). Recusa do banco (4xx) tira o item e segue para o
// próximo; falta de rede para a passada e devolve { status } para tentar mais tarde.
// Devolve null quando a fila inteira foi resolvida.
export async function passarFila(itens, { subir, guardar, tirar, aoEnviar = () => {}, aoRecusar = () => {} }) {
  for (const item of itens) {
    if (!item.fotoOk) {
      const r = await subir(item.caminho, item.blob);
      if (!r.ok) {
        if (deveTentarDeNovo(r.status)) return { status: r.status };
        await tirar(item.caminho);
        await aoRecusar(item, r.status);
        continue;
      }
      item.fotoOk = true;
      await guardar(item);
      await aoEnviar(item);
    }
    const m = await subir(item.caminhoMini, item.mini);
    if (!m.ok && deveTentarDeNovo(m.status)) return { status: m.status };
    await tirar(item.caminho); // miniatura recusada não segura a foto, que já chegou
  }
  return null;
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Carrega uma imagem e só devolve quando ela carregou de verdade (com tamanho).
// Se falhar, tenta de novo (1 s, 2 s, 4 s… até 10 s entre tentativas), sem desistir.
export async function carregarImagem(src, { criar = () => new Image(), espera = esperar } = {}) {
  for (let t = 0; ; t++) {
    const img = criar();
    const ok = await new Promise((fim) => {
      img.onload = () => fim(img.naturalWidth > 0);
      img.onerror = () => fim(false);
      img.src = src;
    });
    if (ok) return img;
    await espera(Math.min(1000 * 2 ** t, 10000));
  }
}

// AbortSignal.timeout só existe a partir do Safari 16; no iOS 15 faz na mão.
export function tempoLimite(ms) {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

// Moldura opcional: o convidado pode desligar a moldura. "com" = desenha por cima,
// "esperar" = ligada mas ainda carregando (não sai foto), "sem" = foto sem moldura.
export function estadoMoldura({ temMoldura, ligada, carregada }) {
  if (!temMoldura || !ligada) return "sem";
  return carregada ? "com" : "esperar";
}
