/* Aba Fotos do painel: festas com câmera, a galeria das fotos dos convidados, baixar e apagar.
   Quem decide é o banco (20261211010000_camera_painel.sql e as regras do balde "fotos");
   aqui só mostra e pede. */
import { zipSync } from "https://cdn.jsdelivr.net/npm/fflate@0.8.2/+esm";

const BALDE = "fotos";
const POR_ZIP = 250;     // fotos por .zip no computador (cada .zip fica na memória até baixar)
const POR_ENVIO = 20;    // fotos por vez no menu de compartilhar do celular
const POR_REMOCAO = 100;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SELOS = { aberta: "Aberta", antes: "Vai abrir", fechada: "Fechada", desligada: "Desligada" };

const dois = (n) => String(n).padStart(2, "0");
const isoLocal = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const dataDe = (s) => new Date(`${s}T12:00:00`);
const ddmm = (s) => { const d = dataDe(s); return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`; };
const quando = (ms) => { const d = new Date(ms); return `${SEMANA[d.getDay()]} ${dois(d.getDate())}/${dois(d.getMonth() + 1)} às ${dois(d.getHours())}h${dois(d.getMinutes())}`; };
// valor de <input type="datetime-local"> no horário do aparelho
const campoLocal = (d) => `${isoLocal(d)}T${dois(d.getHours())}:${dois(d.getMinutes())}`;
const instaDe = (nome) => nome.match(/--([a-z0-9._]{1,30})\.jpg$/)?.[1] || null;
const slug = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "festa";

let vez = 0; // cada tela nova invalida as respostas atrasadas da anterior

export function situacao(f, agora = Date.now()) {
  if (!f.camera_abre) return { chave: "desligada", texto: "Câmera desligada." };
  const abre = Date.parse(f.camera_abre);
  const fecha = Date.parse(f.camera_fecha);
  if (agora < abre) return { chave: "antes", texto: `A câmera abre ${quando(abre)} e fecha ${quando(fecha)}.` };
  if (agora >= fecha) return { chave: "fechada", texto: `A câmera fechou ${quando(fecha)}.` };
  return { chave: "aberta", texto: `Câmera aberta até ${quando(fecha)}.` };
}

// horário padrão (o mesmo do banco): 1 h antes da festa (sem hora: 21h) até 14h do dia seguinte
function padrao(f) {
  const abre = new Date(`${f.dia}T${(f.hora || "22:00").slice(0, 5)}:00`);
  abre.setHours(abre.getHours() - 1);
  const fecha = dataDe(f.dia);
  fecha.setDate(fecha.getDate() + 1);
  fecha.setHours(14, 0, 0, 0);
  return { abre, fecha };
}

async function emParalelo(itens, n, fazer) {
  let i = 0;
  const trabalhador = async () => { while (i < itens.length) { const k = i++; await fazer(itens[k], k); } };
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador));
}

function salvarArquivo(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

async function listar(sb, pasta) {
  const nomes = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(BALDE).list(pasta, { limit: 1000, offset, sortBy: { column: "name", order: "desc" } });
    if (error) throw error;
    nomes.push(...data.filter((o) => o.id && o.name.endsWith(".jpg")).map((o) => o.name));
    if (data.length < 1000) return nomes;
  }
}

async function assinar(sb, caminhos) {
  const mapa = new Map();
  for (let i = 0; i < caminhos.length; i += 200) {
    const { data, error } = await sb.storage.from(BALDE).createSignedUrls(caminhos.slice(i, i + 200), 3600);
    if (error) throw error;
    data.forEach((d) => d.signedUrl && mapa.set(d.path, d.signedUrl));
  }
  return mapa;
}

async function baixarBlob(sb, caminho) {
  const { data, error } = await sb.storage.from(BALDE).download(caminho);
  if (error) throw error;
  return data;
}

async function buscar(ctx, festaId) {
  const { data, error } = await ctx.sb.rpc("painel_fotos", { p_site: ctx.SITE });
  if (error) throw error;
  return data.find((f) => f.festa_id === festaId) || null;
}

/* ---------- lista de festas ---------- */
export async function verFotos(ctx) {
  const { sb, SITE, corpo, el, botao, cabeca, vazio, carregando, msgErro, avisar, ocupado } = ctx;
  const minha = ++vez;
  const lista = el("div", "pn-lista");
  corpo.replaceChildren(
    cabeca("Fotos", "Fotos das festas", "Os convidados tiram foto com a moldura da festa pelo QR do telão. As fotos chegam aqui e se apagam sozinhas alguns dias depois da festa: baixe antes."),
    lista
  );
  lista.append(carregando());
  const [comCamera, semCamera] = await Promise.all([
    sb.rpc("painel_fotos", { p_site: SITE }),
    sb.from("festas").select("id,titulo,dia,hora").eq("site_id", SITE).gte("dia", isoLocal(new Date())).is("camera_codigo", null).order("dia"),
  ]);
  if (minha !== vez || ctx.estado.aba !== "fotos") return;
  const erro = comCamera.error || semCamera.error;
  if (erro) return lista.replaceChildren(el("p", "pn-erro", msgErro(erro)));

  const data = (dia) => {
    const d = dataDe(dia);
    const q = el("span", "pn-festa-data");
    q.append(el("b", null, dois(d.getDate())), el("span", null, `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`));
    return q;
  };
  const partes = [];
  if (comCamera.data.length) {
    partes.push(el("h2", "pn-sub", "Com câmera"));
    for (const f of comCamera.data) {
      const s = situacao(f);
      const b = botao("", "pn-festa");
      const info = el("span", "pn-festa-info");
      info.append(el("strong", null, f.titulo), el("span", null, f.fotos === 1 ? "1 foto" : `${f.fotos} fotos`));
      if (f.fotos > 0) info.append(el("span", "pn-fotos-prazo", `Essas fotos se apagam em ${ddmm(f.apaga_em)}. Baixe antes.`));
      b.append(data(f.dia), info, el("span", `pn-selo selo-${s.chave}`, SELOS[s.chave]));
      b.addEventListener("click", () => verFesta(ctx, f));
      partes.push(b);
    }
  }
  if (semCamera.data.length) {
    const sub = el("h2", "pn-sub", "Ligar a câmera");
    partes.push(sub, el("p", "pn-texto", "Próximas festas ainda sem câmera. Ligando, ela abre 1 h antes da festa e fecha às 14h do dia seguinte; dá para mudar o horário depois."));
    for (const f of semCamera.data) {
      const linha = el("div", "pn-festa pn-festa-ligar");
      const info = el("span", "pn-festa-info");
      info.append(el("strong", null, f.titulo), el("span", null, f.hora ? `${ddmm(f.dia)} às ${f.hora.slice(0, 5).replace(":", "h")}` : ddmm(f.dia)));
      const ligar = botao("Ligar câmera", "botao botao-fraco");
      ligar.addEventListener("click", () => ocupado(ligar, async () => {
        const { error } = await sb.rpc("ligar_camera", { p_festa: f.id });
        if (error) return avisar(msgErro(error), "erro");
        avisar("Câmera ligada.");
        const nova = await buscar(ctx, f.id).catch(() => null);
        nova ? verFesta(ctx, nova) : verFotos(ctx);
      }));
      linha.append(data(f.dia), info, ligar);
      partes.push(linha);
    }
  }
  if (!partes.length) partes.push(vazio("Nenhuma festa com câmera", "Cadastre a próxima festa na aba Festas e volte aqui para ligar a câmera."));
  lista.replaceChildren(...partes);
}

/* ---------- uma festa: câmera + galeria ---------- */
async function verFesta(ctx, f) {
  const { sb, SITE, corpo, el, botao, cabeca, carregando, msgErro, avisar, ocupado, linkNovo } = ctx;
  const minha = ++vez;
  const recarregar = async () => {
    const nova = await buscar(ctx, f.festa_id).catch(() => null);
    verFesta(ctx, nova || f);
  };
  const voltar = botao("← Fotos", "pn-voltar");
  voltar.addEventListener("click", () => verFotos(ctx));
  const secao = (rotulo, ...filhos) => {
    const s = el("section", "pn-secao");
    s.append(el("h2", "pn-secao-titulo", rotulo), ...filhos.filter(Boolean));
    return s;
  };
  const campo = (rotulo, input) => { const l = el("label", "pn-campo", rotulo); l.append(input); return l; };

  // câmera: situação, horário, ligar/desligar e links
  const s = situacao(f);
  const p = padrao(f);
  const abre = el("input");
  const fecha = el("input");
  abre.type = fecha.type = "datetime-local";
  abre.value = campoLocal(f.camera_abre ? new Date(f.camera_abre) : p.abre);
  fecha.value = campoLocal(f.camera_fecha ? new Date(f.camera_fecha) : p.fecha);
  const dupla = el("div", "pn-dupla");
  dupla.append(campo("Abre", abre), campo("Fecha", fecha));
  const erroHora = el("p", "pn-erro");
  erroHora.hidden = true;
  const salvar = botao(s.chave === "desligada" ? "Ligar câmera" : "Salvar horário");
  salvar.addEventListener("click", () => {
    erroHora.hidden = true;
    const a = new Date(abre.value), b = new Date(fecha.value);
    if (!abre.value || !fecha.value || Number.isNaN(+a) || Number.isNaN(+b)) { erroHora.textContent = "Preencha quando abre e quando fecha."; erroHora.hidden = false; return; }
    if (b <= a) { erroHora.textContent = "A câmera precisa fechar depois de abrir."; erroHora.hidden = false; return; }
    ocupado(salvar, async () => {
      const { error } = await sb.rpc("ligar_camera", { p_festa: f.festa_id, p_abre: a.toISOString(), p_fecha: b.toISOString() });
      if (error) return avisar(msgErro(error), "erro");
      avisar(s.chave === "desligada" ? "Câmera ligada." : "Horário salvo.");
      await recarregar();
    });
  });
  const acoes = el("div", "pn-acoes");
  acoes.append(salvar);
  if (s.chave !== "desligada") {
    const desligar = botao("Desligar câmera", "botao botao-fraco");
    desligar.addEventListener("click", () => ocupado(desligar, async () => {
      const { error } = await sb.rpc("desligar_camera", { p_festa: f.festa_id });
      if (error) return avisar(msgErro(error), "erro");
      avisar("Câmera desligada. As fotos continuam aqui.");
      await recarregar();
    }));
    acoes.append(desligar);
  }
  let links = null;
  if (f.camera_codigo) {
    links = el("div", "pn-links");
    links.append(
      linkNovo("QR para o telão", `../foto/telao.html?f=${encodeURIComponent(f.camera_codigo)}`),
      linkNovo("Abrir a câmera", `../foto/?f=${encodeURIComponent(f.camera_codigo)}`)
    );
  }
  const ajuda = el("p", "pn-secao-ajuda", `${s.texto} Fora do horário, quem escanear o QR vê quando a câmera abre.`);

  const galeria = el("div", "pn-galeria");
  galeria.append(carregando());
  corpo.replaceChildren(
    voltar,
    cabeca("Fotos", f.titulo, null),
    secao("Câmera", ajuda, dupla, erroHora, acoes, links),
    galeria
  );
  scrollTo(0, 0);

  // galeria
  const base = `${SITE}/${f.festa_id}`;
  let fotos, orfas, urls;
  try {
    const [grandes, minis] = await Promise.all([listar(sb, base), listar(sb, `${base}/mini`)]);
    const temMini = new Set(minis);
    const temGrande = new Set(grandes);
    fotos = grandes.map((nome) => ({ nome, grande: `${base}/${nome}`, mini: temMini.has(nome) ? `${base}/mini/${nome}` : null, insta: instaDe(nome) }));
    orfas = minis.filter((n) => !temGrande.has(n)).map((n) => `${base}/mini/${n}`);
    urls = await assinar(sb, fotos.map((x) => x.mini || x.grande));
  } catch (e) {
    if (minha === vez) galeria.replaceChildren(el("p", "pn-erro", msgErro(e)));
    return;
  }
  if (minha !== vez || ctx.estado.aba !== "fotos") return;

  const titulo = el("h2", "pn-sub", "Fotos");
  titulo.append(el("span", null, String(fotos.length)));
  if (!fotos.length) {
    galeria.replaceChildren(titulo, el("p", "pn-texto", s.chave === "aberta" ? "Nenhuma foto ainda. Elas aparecem aqui assim que os convidados tiram." : "Nenhuma foto nesta festa."));
    return;
  }
  const prazo = el("p", "pn-fotos-prazo", `Essas fotos se apagam em ${ddmm(f.apaga_em)}. Baixe antes.`);

  // baixar: no computador em .zip; em celular com menu de compartilhar, de 20 em 20
  const toque = matchMedia("(pointer: coarse)").matches
    && Boolean(navigator.canShare?.({ files: [new File([new Blob()], "x.jpg", { type: "image/jpeg" })] }));
  const lote = toque ? POR_ENVIO : POR_ZIP;
  const baixar = el("div", "pn-baixar");
  for (let i = 0; i < fotos.length; i += lote) {
    const parte = fotos.slice(i, i + lote);
    const faixa = `${i + 1}–${i + parte.length}`;
    const rotulo = fotos.length <= lote ? (toque ? "Salvar todas" : "Baixar todas (.zip)") : (toque ? `Salvar ${faixa}` : `Baixar ${faixa} (.zip)`);
    const b = botao(rotulo, i === 0 ? "botao" : "botao botao-fraco");
    let prontas = null; // no celular: 1º toque prepara, 2º abre o menu (o menu precisa do toque na hora)
    b.addEventListener("click", async () => {
      if (toque && prontas) {
        try {
          await navigator.share({ files: prontas });
          prontas = null; // solta a memória: 50 lotes guardados derrubam a aba no iPhone
          b.textContent = `${rotulo} ✓`;
        } catch (e) {
          if (e?.name !== "AbortError") avisar("O celular não abriu o menu de salvar. Tente de novo.", "erro");
        }
        return;
      }
      await ocupado(b, async () => {
        try {
          let n = 0;
          const blobs = new Array(parte.length);
          await emParalelo(parte, 4, async (x, k) => {
            blobs[k] = await baixarBlob(sb, x.grande);
            b.textContent = `Baixando ${++n} de ${parte.length}…`;
          });
          if (toque) {
            prontas = blobs.map((blob, k) => new File([blob], parte[k].nome, { type: "image/jpeg" }));
            b.textContent = `Toque para salvar ${faixa}`;
            return;
          }
          const arquivos = {};
          for (let k = 0; k < parte.length; k++) arquivos[parte[k].nome] = new Uint8Array(await blobs[k].arrayBuffer());
          b.textContent = "Montando o .zip…";
          const zip = zipSync(arquivos, { level: 0 });
          const nome = fotos.length <= lote ? `${slug(f.titulo)}-${f.dia}.zip` : `${slug(f.titulo)}-${f.dia}-${i + 1}-${i + parte.length}.zip`;
          salvarArquivo(new Blob([zip], { type: "application/zip" }), nome);
          b.textContent = `${rotulo} ✓`;
        } catch (e) {
          b.textContent = rotulo;
          avisar(msgErro(e), "erro");
        }
      });
    });
    baixar.append(b);
  }

  // grade
  const grade = el("div", "pn-fotos");
  for (const x of fotos) {
    const b = botao("", "pn-foto");
    const img = el("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = x.insta ? `Foto de @${x.insta}` : "Foto de convidado";
    img.src = urls.get(x.mini || x.grande) || "";
    b.append(img);
    if (x.insta) b.append(el("span", null, `@${x.insta}`));
    b.addEventListener("click", () => abrirFoto(ctx, f, x, recarregar));
    grade.append(b);
  }

  // apagar todas (depois de baixar)
  const apagar = botao("Já baixei, apagar as fotos desta festa", "botao botao-fraco");
  let certeza = false;
  apagar.addEventListener("click", () => {
    if (!certeza) { certeza = true; apagar.textContent = `Sim, apagar as ${fotos.length} fotos (não tem como desfazer)`; return; }
    ocupado(apagar, async () => {
      const caminhos = [...fotos.flatMap((x) => [x.grande, x.mini].filter(Boolean)), ...orfas];
      for (let i = 0; i < caminhos.length; i += POR_REMOCAO) {
        apagar.textContent = `Apagando… ${Math.min(i + POR_REMOCAO, caminhos.length)} de ${caminhos.length}`;
        const { error } = await sb.storage.from(BALDE).remove(caminhos.slice(i, i + POR_REMOCAO));
        if (error) { avisar(msgErro(error), "erro"); break; }
      }
      avisar("Fotos apagadas.");
      await recarregar();
    });
  });
  const fim = el("div", "pn-acoes pn-apagar-todas");
  fim.append(apagar);

  galeria.replaceChildren(titulo, prazo, baixar, grade, fim);
}

/* ---------- uma foto ---------- */
async function abrirFoto(ctx, f, x, recarregar) {
  const { sb, el, botao, avisar, ocupado, msgErro, abrirFolha, folha } = ctx;
  const img = el("img", "pn-foto-grande");
  img.alt = x.insta ? `Foto de @${x.insta}` : "Foto de convidado";
  const baixar = botao("Baixar");
  const apagar = botao("Apagar", "botao botao-fraco");
  const acoes = el("div", "pn-acoes");
  acoes.append(baixar, apagar);
  abrirFolha([
    el("p", "pn-folha-data", f.titulo),
    img,
    el("p", null, x.insta ? `@${x.insta}` : "Sem @ do Instagram."),
    acoes,
  ]);
  const { data, error } = await sb.storage.from(BALDE).createSignedUrl(x.grande, 3600);
  if (error) avisar(msgErro(error), "erro");
  else img.src = data.signedUrl;

  baixar.addEventListener("click", () => ocupado(baixar, async () => {
    try { salvarArquivo(await baixarBlob(sb, x.grande), x.nome); } catch (e) { avisar(msgErro(e), "erro"); }
  }));
  let certeza = false;
  apagar.addEventListener("click", () => {
    if (!certeza) { certeza = true; apagar.textContent = "Sim, apagar esta foto"; return; }
    ocupado(apagar, async () => {
      const { error: e } = await sb.storage.from(BALDE).remove([x.grande, x.mini].filter(Boolean));
      if (e) return avisar(msgErro(e), "erro");
      folha.close();
      avisar("Foto apagada.");
      await recarregar();
    });
  });
}
