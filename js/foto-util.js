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
