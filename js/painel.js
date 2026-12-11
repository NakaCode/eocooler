/* Painel da agenda: a dona do site entra com o e-mail + código e responde os pedidos,
   marca datas e cadastra as festas da casa. Tudo passa pelas regras do banco
   (supabase/migrations): o painel só mostra e pede; quem decide é o banco. */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { verFotos } from "./painel-fotos.js?v=2026121201";

const B = window.COOLER_BANCO;
const D = window.COOLER;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const corpo = $("#corpo");
const abas = $("#abas");
const folha = $("#folha");

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dois = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const hoje = iso(new Date());
const dataDe = (s) => new Date(`${s}T12:00:00`);
const dataBR = (s) => s.split("-").reverse().join("/");
const dataLonga = (s) => { const d = dataDe(s); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const dataCurta = (s) => { const d = dataDe(s); return { dia: dois(d.getDate()), mes: MESES[d.getMonth()].slice(0, 3), semana: DIAS[d.getDay()].slice(0, 3), ano: d.getFullYear() }; };
const momento = (ts) => { const d = new Date(ts); return `${DIAS[d.getDay()]}, ${dois(d.getDate())}/${dois(d.getMonth() + 1)} às ${dois(d.getHours())}h${dois(d.getMinutes())}`; };
const falta = (ts) => {
  const min = Math.max(0, Math.round((new Date(ts) - Date.now()) / 60000));
  if (min >= 60) return `${Math.floor(min / 60)} h ${dois(min % 60)}`;
  return `${min} min`;
};
const zap = (numero, texto) => `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
const zapBonito = (n) => (n && n.length >= 12 ? `(${n.slice(2, 4)}) ${n.slice(4, -4)}-${n.slice(-4)}` : n || "");
const linkSite = new URL("../", location.href).href;

const el = (tag, cls, texto) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (texto != null) n.textContent = texto;
  return n;
};
const botao = (texto, cls = "botao", tipo = "button") => {
  const b = el("button", cls, texto);
  b.type = tipo;
  return b;
};
const maisDias = (s, n) => { const d = dataDe(s); d.setDate(d.getDate() + n); return iso(d); };
const carregando = () => el("p", "pc-carregando", "Carregando…");

// cabeçalho de cada tela: rótulo pequeno, título grande, explicação e ações à direita
function cabeca(rotulo, titulo, texto, ...acoes) {
  const h = el("header", "pn-cabeca");
  const t = el("div", "pn-cabeca-texto");
  t.append(el("p", "pn-rotulo", rotulo), typeof titulo === "string" ? el("h1", "pn-titulo", titulo) : titulo);
  if (texto) t.append(el("p", "pn-texto", texto));
  h.append(t);
  const lista = acoes.filter(Boolean);
  if (lista.length) { const a = el("div", "pn-cabeca-acoes"); a.append(...lista); h.append(a); }
  return h;
}
function vazio(titulo, texto, acao) {
  const box = el("div", "pn-vazio");
  box.append(el("p", "pn-vazio-titulo", titulo), el("p", null, texto));
  if (acao) box.append(acao);
  return box;
}
const linkNovo = (texto, href, cls = "link-seta") => {
  const a = el("a", cls, texto);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
};

const ERROS = {
  prazo_vencido: "O prazo desse pedido venceu e a vez passou para o próximo da fila.",
  pedido_encerrado: "Esse pedido já foi respondido.",
  fora_da_vez: "Esse pedido ainda está na fila: só dá para responder o pedido da vez.",
  data_ocupada: "Esse dia já está fechado (tem festa ou contratação confirmada).",
  sem_permissao: "Sua conta não tem acesso a esta agenda.",
  festa_com_fotos: "Essa festa tem fotos da câmera. Baixe e apague as fotos na aba Fotos antes de apagar a festa.",
  pedido_inexistente: "Pedido não encontrado. Confere o link.",
  23505: "Já tem uma festa cadastrada nesse dia.",
  23514: "Algum campo ficou fora do formato. Confere o link do post e os textos.",
};
const msgErro = (e) => ERROS[e?.message] || ERROS[e?.code] || "Não deu certo. Confere a internet e tenta de novo.";

let avisoTempo = 0;
function avisar(texto, tipo = "ok") {
  const a = $("#aviso");
  a.textContent = texto;
  a.className = `pn-aviso aviso-${tipo}`;
  a.hidden = false;
  clearTimeout(avisoTempo);
  avisoTempo = setTimeout(() => (a.hidden = true), 4200);
}

async function ocupado(btn, acao) {
  btn.disabled = true;
  btn.classList.add("carregando");
  try {
    return await acao();
  } finally {
    btn.disabled = false;
    btn.classList.remove("carregando");
  }
}

/* ---------------------------------------------------------------- */
if (!B?.ligado) {
  corpo.replaceChildren(el("p", null, "O banco da agenda ainda não foi configurado (js/banco.js)."));
  throw new Error("banco desligado");
}
const sb = createClient(B.url, B.chave, { auth: { persistSession: true, storageKey: `painel-${B.site}`, detectSessionInUrl: false } });
const SITE = B.site;
const estado = { aba: "pedidos", mesBase: hoje.slice(0, 7) };
let codigoAberto = new URLSearchParams(location.search).get("p");

async function rpc(nome, args) {
  const { data, error } = await sb.rpc(nome, args);
  if (error) throw error;
  return data;
}

/* ---------- entrada ----------
   Login normal: e-mail + senha. "Entrar com código" manda um código por e-mail e
   serve para o primeiro acesso e para quem esqueceu a senha; depois de entrar por
   código, o painel oferece criar uma senha nova. */
let pedirSenha = false;

async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return telaLogin();
  let sites;
  try {
    sites = await rpc("meus_sites");
  } catch (e) {
    if (e?.code === "PGRST301" || /jwt/i.test(e?.message || "")) { await sb.auth.signOut(); return telaLogin(); }
    corpo.replaceChildren(el("p", null, msgErro(e)));
    return;
  }
  $("#sair").hidden = false;
  $("#conta").hidden = false;
  if (!sites.some((s) => s.id === SITE)) {
    corpo.replaceChildren(el("h1", "pn-titulo", "Sem acesso"), el("p", "pn-texto", `A conta ${session.user.email} não administra esta agenda. Fala com quem fez o site.`));
    return;
  }
  abas.hidden = false;
  atualizarContagem();
  if (pedirSenha) { pedirSenha = false; return verConta(true); }
  if (codigoAberto) return verPedido(codigoAberto);
  irPara(estado.aba);
}

function campoEmail() {
  const email = el("input");
  Object.assign(email, { type: "email", name: "email", required: true, autocomplete: "username", placeholder: "seu@email.com" });
  email.value = localStorage.getItem("painel-email") || "";
  return email;
}

function telaLogin(msg) {
  abas.hidden = true;
  $("#sair").hidden = true;
  $("#conta").hidden = true;
  const form = el("form", "pn-login");
  const email = campoEmail();
  const senha = el("input");
  Object.assign(senha, { type: "password", name: "senha", required: true, autocomplete: "current-password" });
  const erro = el("p", "pn-erro");
  erro.hidden = !msg;
  if (msg) erro.textContent = msg;
  const entrar = botao("Entrar", "botao", "submit");
  const porCodigo = botao("Primeiro acesso ou esqueceu a senha? Entrar com código por e-mail", "pn-voltar");
  porCodigo.addEventListener("click", () => telaEmail(email.value));
  form.append(
    el("p", "pn-rotulo", "Painel da agenda"),
    el("h1", "pn-titulo", "Entrar"),
    campo("E-mail", email),
    campo("Senha", senha),
    erro, entrar, porCodigo
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const endereco = email.value.trim().toLowerCase();
    await ocupado(entrar, async () => {
      const { error } = await sb.auth.signInWithPassword({ email: endereco, password: senha.value });
      if (error) {
        erro.textContent = error.status === 429
          ? "Muitas tentativas seguidas. Espera um minuto e tenta de novo."
          : /invalid login|credentials/i.test(error.message)
            ? "E-mail ou senha não conferem. Se ainda não criou senha, entra com código."
            : "Não deu para entrar agora. Confere a internet e tenta de novo.";
        erro.hidden = false;
        senha.select();
        return;
      }
      localStorage.setItem("painel-email", endereco);
      iniciar();
    });
  });
  corpo.replaceChildren(form);
  (email.value ? senha : email).focus();
}

function telaEmail(preenchido) {
  const form = el("form", "pn-login");
  const email = campoEmail();
  if (preenchido) email.value = preenchido;
  const erro = el("p", "pn-erro");
  erro.hidden = true;
  const enviar = botao("Receber código", "botao", "submit");
  const voltar = botao("← Entrar com senha", "pn-voltar");
  voltar.addEventListener("click", () => telaLogin());
  form.append(
    el("p", "pn-rotulo", "Painel da agenda"),
    el("h1", "pn-titulo", "Entrar com código"),
    el("p", "pn-texto", "Vamos mandar um código para o e-mail cadastrado. Depois de entrar, você pode criar ou trocar sua senha."),
    campo("E-mail cadastrado", email),
    erro, enviar, voltar
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const endereco = email.value.trim().toLowerCase();
    await ocupado(enviar, async () => {
      const { error } = await sb.auth.signInWithOtp({ email: endereco, options: { shouldCreateUser: false } });
      if (error) {
        erro.textContent = /signup|not allowed|not found/i.test(error.message)
          ? "Esse e-mail não tem acesso ao painel. Confere se digitou certo."
          : error.status === 429 ? "Muitas tentativas seguidas. Espera um minuto e tenta de novo." : "Não deu para mandar o código agora. Tenta de novo.";
        erro.hidden = false;
        return;
      }
      localStorage.setItem("painel-email", endereco);
      telaCodigo(endereco);
    });
  });
  corpo.replaceChildren(form);
  email.focus();
}

function telaCodigo(endereco) {
  const form = el("form", "pn-login");
  const cod = el("input", "pn-codigo");
  Object.assign(cod, { name: "codigo", required: true, autocomplete: "one-time-code", inputMode: "numeric", pattern: "[0-9]{6,10}", maxLength: 10, placeholder: "000000" });
  const erro = el("p", "pn-erro");
  erro.hidden = true;
  const entrar = botao("Entrar", "botao", "submit");
  const trocar = botao("← Usar outro e-mail", "pn-voltar");
  trocar.addEventListener("click", () => telaEmail(endereco));
  form.append(
    el("p", "pn-rotulo", "Painel da agenda"),
    el("h1", "pn-titulo", "Confere o e-mail"),
    el("p", "pn-texto", `Mandamos um código para ${endereco}. Se não aparecer em um minuto, olha o spam.`),
    campo("Código", cod),
    erro, entrar, trocar
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    await ocupado(entrar, async () => {
      const { error } = await sb.auth.verifyOtp({ email: endereco, token: cod.value.replace(/\D/g, ""), type: "email" });
      if (error) {
        erro.textContent = "Código errado ou vencido. Confere ou pede outro.";
        erro.hidden = false;
        cod.select();
        return;
      }
      pedirSenha = true;
      iniciar();
    });
  });
  corpo.replaceChildren(form);
  cod.focus();
}

/* ---------- conta: criar / trocar a senha ---------- */
async function verConta(depoisDoCodigo = false) {
  $$("button", abas).forEach((b) => b.setAttribute("aria-current", "false"));
  const { data: { user } } = await sb.auth.getUser();
  const form = el("form", "pn-form pn-conta");
  const nova = el("input");
  Object.assign(nova, { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
  const repete = el("input");
  Object.assign(repete, { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
  // ajuda o gerenciador de senhas do celular a salvar junto com o e-mail certo
  const usuario = el("input");
  Object.assign(usuario, { type: "email", name: "email", autocomplete: "username", value: user?.email || "", hidden: true, readOnly: true });
  const erro = el("p", "pn-erro");
  erro.hidden = true;
  const salvar = botao(depoisDoCodigo ? "Criar senha" : "Salvar nova senha", "botao", "submit");
  const acoes = el("div", "pn-acoes");
  acoes.append(salvar);
  if (depoisDoCodigo) {
    const depois = botao("Agora não", "link-seta");
    depois.addEventListener("click", () => irPara(codigoAberto ? "pedidos" : estado.aba));
    acoes.append(depois);
  }
  form.append(usuario, campo("Nova senha", nova, "Pelo menos 8 caracteres."), campo("Repita a senha", repete), erro, acoes);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    if (nova.value.length < 8) { erro.textContent = "A senha precisa de pelo menos 8 caracteres."; erro.hidden = false; return nova.focus(); }
    if (nova.value !== repete.value) { erro.textContent = "As duas senhas não são iguais."; erro.hidden = false; return repete.focus(); }
    await ocupado(salvar, async () => {
      const { error } = await sb.auth.updateUser({ password: nova.value });
      if (error) {
        erro.textContent = /different from the old|same/i.test(error.message)
          ? "Essa já é a sua senha atual."
          : /weak|short|characters/i.test(error.message) ? "Senha fraca demais. Usa uma mais longa, misturando letras e números." : "Não deu para salvar a senha. Tenta de novo.";
        erro.hidden = false;
        return;
      }
      avisar("Senha salva. Da próxima vez é só entrar com e-mail e senha.");
      if (codigoAberto) verPedido(codigoAberto);
      else irPara(estado.aba);
    });
  });
  corpo.replaceChildren(
    cabeca("Conta", depoisDoCodigo ? "Crie sua senha" : "Sua conta", depoisDoCodigo
      ? `Você entrou com o código. Quer criar uma senha para entrar mais rápido da próxima vez? (${user?.email})`
      : `Conta: ${user?.email}. Aqui você troca a senha do painel. Se esquecer, é só entrar com código por e-mail.`),
    form
  );
  scrollTo(0, 0);
  nova.focus();
}

$("#conta").addEventListener("click", () => verConta());
$("#sair").addEventListener("click", async () => {
  await sb.auth.signOut();
  codigoAberto = null;
  history.replaceState(null, "", location.pathname);
  telaLogin();
});

/* ---------- abas ---------- */
// o que a aba Fotos (js/painel-fotos.js) usa do painel
const ctxFotos = { sb, SITE, corpo, el, botao, cabeca, vazio, avisar, ocupado, msgErro, carregando, estado, abrirFolha, folha, linkNovo };
function irPara(aba) {
  estado.aba = aba;
  if (codigoAberto) { codigoAberto = null; history.replaceState(null, "", location.pathname); }
  $$("button", abas).forEach((b) => b.setAttribute("aria-current", String(b.dataset.aba === aba)));
  ({ pedidos: verPedidos, agenda: verAgenda, festas: verFestas, fotos: () => verFotos(ctxFotos), parceiros: verParceiros })[aba]();
  scrollTo(0, 0);
}
abas.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-aba]");
  if (b) irPara(b.dataset.aba);
});

async function atualizarContagem(lista) {
  try {
    const n = (lista || await rpc("painel_pedidos", { p_site: SITE })).length;
    const c = $("#conta-pedidos");
    c.textContent = String(n);
    c.hidden = n === 0;
  } catch {}
}

/* ---------- pedidos ---------- */
async function verPedidos() {
  const resumo = el("div", "pn-resumo");
  const lista = el("div", "pn-lista");
  corpo.replaceChildren(
    cabeca("Pedidos", "Pedidos", "Cada data mostra só o pedido da vez, por ordem de chegada. Responde dentro do prazo; se ele vencer, a vez passa sozinha para o próximo."),
    resumo, lista
  );
  lista.append(carregando());
  try {
    const [pedidos, dias] = await Promise.all([
      rpc("painel_pedidos", { p_site: SITE }),
      rpc("painel_agenda", { p_site: SITE, p_de: hoje, p_ate: maisDias(hoje, 180) }).catch(() => null),
    ]);
    atualizarContagem(pedidos);
    if (estado.aba !== "pedidos" || codigoAberto) return;
    resumo.replaceChildren(...montarResumo(pedidos, dias));
    const irAgenda = botao("Ver a agenda →", "link-seta");
    irAgenda.addEventListener("click", () => irPara("agenda"));
    lista.replaceChildren(...(pedidos.length
      ? pedidos.map((p) => cartaoPedido(p))
      : [vazio("Tudo respondido", "Quando alguém pedir uma data pelo site, o pedido aparece aqui. A pessoa também te manda no WhatsApp o link direto para ele.", irAgenda)]));
  } catch (e) {
    lista.replaceChildren(el("p", "pn-erro", msgErro(e)));
  }
}

// três números no topo: o que espera resposta, a próxima data fechada e quantos dias estão livres
function montarResumo(pedidos, dias) {
  const numero = (rotulo, valor, texto, aba) => {
    const n = el(aba ? "button" : "div", "pn-numero");
    if (aba) { n.type = "button"; n.addEventListener("click", () => irPara(aba)); }
    n.append(el("span", "pn-numero-rot", rotulo), el("b", null, valor), el("small", null, texto));
    return n;
  };
  const urgente = pedidos.filter((p) => p.vez_fim).sort((a, b) => a.vez_fim.localeCompare(b.vez_fim))[0];
  const itens = [numero("Esperando você", String(pedidos.length),
    urgente ? `O mais urgente vence em ${falta(urgente.vez_fim)}` : "Nenhum pedido em aberto")];
  if (pedidos.length) itens[0].classList.add("atencao");
  if (dias) {
    const proxima = dias.find((d) => d.situacao !== "aguardando");
    const c = proxima && dataCurta(proxima.dia);
    itens.push(numero("Próxima data fechada", proxima ? `${c.dia} ${c.mes}` : "—", proxima ? proxima.titulo : "Nada marcado nos próximos meses", "agenda"));
    const limite = maisDias(hoje, 30);
    const tomados = dias.filter((d) => d.dia > hoje && d.dia <= limite).length;
    itens.push(numero("Livres em 30 dias", String(30 - tomados), tomados ? `${tomados} ${tomados === 1 ? "dia ocupado ou em espera" : "dias ocupados ou em espera"}` : "Agenda toda aberta", "agenda"));
  }
  return itens;
}

function cabecaData(dia) {
  const c = dataCurta(dia);
  const box = el("div", "pn-data");
  box.append(el("b", null, c.dia), el("span", null, `${c.mes} ${c.ano}`), el("small", null, c.semana));
  return box;
}

// prazo de 24 h: texto + barra que vai esvaziando
function prazo(fim) {
  const resta = new Date(fim) - Date.now();
  const box = el("div", `pn-prazo${resta < 3 * 3600e3 ? " urgente" : ""}`);
  box.title = `Prazo: ${momento(fim)}`;
  const barra = el("i");
  barra.style.setProperty("--resta", Math.max(0.02, Math.min(1, resta / 864e5)).toFixed(3));
  box.append(el("span", null, `Responder em ${falta(fim)}`), barra);
  return box;
}

function cartaoPedido(p) {
  const card = el("article", "pn-pedido");
  const meio = el("div", "pn-pedido-corpo");
  const topo = el("div", "pn-pedido-topo");
  topo.append(el("h2", null, p.nome));
  if (p.vez_fim) topo.append(prazo(p.vez_fim));
  meio.append(topo);
  const linha = [p.tipo, p.cidade, zapBonito(p.whatsapp)].filter(Boolean).join(" · ");
  if (linha) meio.append(el("p", "pn-linha", linha));
  if (p.mensagem) meio.append(el("blockquote", null, p.mensagem));
  // a fila fica escondida de propósito (ninguém escolhe entre clientes); aqui só explica
  if (p.esperando) {
    const um = p.esperando === 1;
    const fila = el("p", "pn-fila");
    fila.append(
      el("strong", null, um ? "Tem mais 1 pedido na fila deste dia." : `Tem mais ${p.esperando} pedidos na fila deste dia.`),
      ` Você responde um por vez, na ordem de chegada: se recusar este ou o prazo vencer, o próximo aparece aqui. Se confirmar, a data fecha e ${um ? "o pedido da fila é encerrado" : "os pedidos da fila são encerrados"}.`
    );
    meio.append(fila);
  }
  meio.append(el("p", "pn-recebido", `Recebido ${momento(p.criado_em)}`));

  const acoes = el("div", "pn-acoes");
  const sim = botao("Confirmar data");
  const nao = botao("Recusar", "botao botao-fraco");
  acoes.append(sim, nao);
  if (p.whatsapp) acoes.append(linkNovo("Conversar no WhatsApp ↗", zap(p.whatsapp), "pn-link"));
  meio.append(acoes);

  sim.addEventListener("click", () => ocupado(sim, async () => {
    try {
      await rpc("confirmar_pedido", { p_id: p.id });
    } catch (e) {
      avisar(msgErro(e), "erro");
      return recarregar();
    }
    const msg = `Oi, ${p.nome.split(" ")[0]}! Aqui é do Cooler 🎧 Tua data ${dataBR(p.dia)} está confirmada na nossa agenda. Bora acertar os detalhes?`;
    concluir(card, p, `Data confirmada para ${p.nome}.`,
      p.whatsapp ? linkNovo(`Avisar ${p.nome.split(" ")[0]} no WhatsApp ↗`, zap(p.whatsapp, msg), "botao") : null);
    avisar("Data confirmada. O dia já aparece ocupado no site.");
    atualizarContagem();
  }));

  nao.addEventListener("click", () => perguntarRecusa(p, card));
  card.append(cabecaData(p.dia), meio);
  return card;
}

function concluir(card, p, texto, acao) {
  const meio = el("div", "pn-pedido-corpo");
  meio.append(el("p", "pn-feito", texto));
  if (acao) meio.append(acao);
  card.replaceChildren(cabecaData(p.dia), meio);
  card.classList.add("feito");
}

function perguntarRecusa(p, card) {
  const bloquear = el("input");
  bloquear.type = "checkbox";
  const rot = el("label", "pn-check");
  rot.append(bloquear, el("span", null, "É pedido falso: bloquear este número (ele não consegue pedir de novo)"));
  const sim = botao("Recusar pedido");
  const voltar = botao("Voltar", "link-seta");
  abrirFolha([
    el("h2", null, `Recusar o pedido de ${p.nome}?`),
    el("p", null, `Dia ${dataBR(p.dia)}. ${p.esperando ? "A vez passa na hora para o próximo da fila." : "O dia volta a ficar livre no site."}`),
    p.whatsapp ? rot : "",
    el("div", "pn-acoes", null),
  ], "recusar");
  $(".pn-acoes", folha).append(sim, voltar);
  voltar.addEventListener("click", () => folha.close());
  sim.addEventListener("click", () => ocupado(sim, async () => {
    try {
      await rpc("recusar_pedido", { p_id: p.id, p_bloquear: bloquear.checked });
    } catch (e) {
      folha.close();
      avisar(msgErro(e), "erro");
      return recarregar();
    }
    folha.close();
    const msg = `Oi, ${p.nome.split(" ")[0]}! Aqui é do Cooler. Infelizmente não vamos conseguir atender no dia ${dataBR(p.dia)}. Se quiser, dá uma olhada nas datas livres da agenda: ${linkSite}#agenda`;
    concluir(card, p, bloquear.checked ? "Recusado e número bloqueado." : `Pedido de ${p.nome} recusado.`,
      p.whatsapp && !bloquear.checked ? linkNovo(`Avisar ${p.nome.split(" ")[0]} no WhatsApp ↗`, zap(p.whatsapp, msg), "botao botao-fraco") : null);
    card.classList.add("recusado");
    avisar(p.esperando ? "Recusado. A vez passou para o próximo da fila." : "Recusado. O dia voltou a ficar livre.");
    // o próximo da fila aparece na lista
    if (p.esperando && !codigoAberto) setTimeout(verPedidos, 2500);
    else atualizarContagem();
  }));
}

const SITUACAO = {
  aguardando: "Esperando a sua resposta",
  na_fila: "Na fila",
  confirmado: "Confirmado",
  recusado: "Recusado",
  expirado: "Prazo vencido",
  data_fechada: "Dia fechado com outro evento",
  bloqueado: "Recusado (número bloqueado)",
  liberado: "Confirmado e depois liberado",
};

// pedido aberto pelo link do WhatsApp
async function verPedido(codigo) {
  $$("button", abas).forEach((b) => b.setAttribute("aria-current", "false"));
  const voltar = botao("← Todos os pedidos", "pn-voltar");
  voltar.addEventListener("click", () => irPara("pedidos"));
  corpo.replaceChildren(voltar, carregando());
  try {
    const [p] = await rpc("painel_pedido", { p_codigo: codigo });
    if (p.situacao === "aguardando") {
      const { data } = await sb.from("pedidos").select("id").eq("site_id", p.site_id).eq("dia", p.dia).eq("status", "fila").is("vez_inicio", null);
      corpo.replaceChildren(voltar, cabeca("Pedido", "Pedido da vez", "Aberto pelo link do WhatsApp."), cartaoPedido({ ...p, esperando: data?.length || 0 }));
      return;
    }
    const card = el("article", "pn-pedido pn-pedido-fim");
    const info = el("div", "pn-pedido-corpo");
    info.append(el("p", `pn-sit sit-${p.situacao}`, SITUACAO[p.situacao] || p.situacao), el("h2", null, p.nome));
    const linha = [p.tipo, p.cidade, zapBonito(p.whatsapp)].filter(Boolean).join(" · ");
    if (linha) info.append(el("p", "pn-linha", linha));
    if (p.mensagem) info.append(el("blockquote", null, p.mensagem));
    if (p.situacao === "na_fila") {
      info.append(el("p", "pn-texto", `Esse pedido é o ${p.posicao}º da fila desse dia. Ele vira o da vez se o pedido da frente não fechar; aí aparece em "Pedidos" com prazo para responder.`));
    }
    info.append(el("p", "pn-recebido", `Recebido ${momento(p.criado_em)}${p.encerrado_em ? ` · encerrado ${momento(p.encerrado_em)}` : ""}`));
    if (p.whatsapp) info.append(linkNovo("Conversar no WhatsApp ↗", zap(p.whatsapp), "pn-link"));
    card.append(cabecaData(p.dia), info);
    corpo.replaceChildren(voltar, cabeca("Pedido", "Pedido", null), card);
  } catch (e) {
    corpo.replaceChildren(voltar, el("p", "pn-erro", msgErro(e)));
  }
}

function recarregar() {
  if (codigoAberto) return verPedido(codigoAberto);
  irPara(estado.aba);
}

/* ---------- agenda ---------- */
const somaMes = (chave, n) => {
  const [a, m] = chave.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
};

async function verAgenda() {
  const chave = estado.mesBase;
  const [ano, mes] = chave.split("-").map(Number);
  const total = new Date(ano, mes, 0).getDate();

  const antes = botao("←", "pn-seta");
  const depois = botao("→", "pn-seta");
  antes.setAttribute("aria-label", "Mês anterior");
  depois.setAttribute("aria-label", "Próximo mês");
  antes.addEventListener("click", () => { estado.mesBase = somaMes(chave, -1); verAgenda(); });
  depois.addEventListener("click", () => { estado.mesBase = somaMes(chave, 1); verAgenda(); });
  const voltaHoje = chave !== hoje.slice(0, 7) ? botao("Hoje", "pn-seta pn-hoje") : null;
  voltaHoje?.addEventListener("click", () => { estado.mesBase = hoje.slice(0, 7); verAgenda(); });
  const titulo = el("h1", "pn-titulo", MESES[mes - 1]);
  titulo.append(el("small", null, ` ${ano}`));
  const nav = el("div", "pn-mes-nav");
  nav.append(...[voltaHoje, antes, depois].filter(Boolean));

  const grade = el("div", "pn-grade");
  const leg = el("ul", "cal-legenda pn-legenda");
  [["tem", "Festa da casa"], ["ocupado-cheio", "Confirmado"], ["espera", "Aguardando você"], ["livre", "Livre"]].forEach(([c, t]) => {
    const li = el("li");
    li.append(el("i", c), t);
    leg.append(li);
  });
  const cal = el("div", "pn-cal");
  cal.append(grade, leg);
  const lado = el("aside", "pn-mes-lista");
  lado.append(el("h2", "pn-sub", "Neste mês"), carregando());
  const area = el("div", "pn-agenda");
  area.append(cal, lado);
  corpo.replaceChildren(cabeca("Agenda", titulo, "Toca num dia para marcar como ocupado, cadastrar uma festa ou ver quem está nele.", nav), area);

  let mapa = new Map();
  try {
    const dias = await rpc("painel_agenda", { p_site: SITE, p_de: `${chave}-01`, p_ate: `${chave}-${dois(total)}` });
    mapa = new Map(dias.map((d) => [d.dia, d]));
  } catch (e) {
    avisar(msgErro(e), "erro");
  }
  if (estado.aba !== "agenda" || estado.mesBase !== chave) return;

  "DSTQQSS".split("").forEach((l) => grade.append(el("span", null, l)));
  for (let i = 0; i < new Date(ano, mes - 1, 1).getDay(); i++) grade.append(el("i"));
  const CLASSE = { festa: "tem", ocupado: "ocupado-cheio", aguardando: "espera" };
  for (let d = 1; d <= total; d++) {
    const data = `${chave}-${dois(d)}`;
    const info = mapa.get(data);
    const b = botao("", "pn-dia");
    b.append(el("b", null, String(d)));
    if (info) {
      b.classList.add(CLASSE[info.situacao]);
      b.append(el("small", null, info.titulo));
    } else if (data > hoje) b.classList.add("livre");
    if (data < hoje) b.classList.add("passou");
    if (data === hoje) b.classList.add("hoje");
    b.setAttribute("aria-label", `${d} de ${MESES[mes - 1]}${info ? `: ${info.titulo}` : data > hoje ? ": livre" : ""}`);
    b.addEventListener("click", () => folhaDia(data, info));
    grade.append(b);
  }

  // lista do mês ao lado (embaixo no celular)
  const TIPO = { festa: "Festa da casa", ocupado: "Confirmado", aguardando: "Aguardando você" };
  const marcados = [...mapa.values()].sort((a, b) => a.dia.localeCompare(b.dia));
  lado.replaceChildren(el("h2", "pn-sub", "Neste mês"), ...(marcados.length ? marcados.map((info) => {
    const c = dataCurta(info.dia);
    const b = botao("", `pn-marcado ${CLASSE[info.situacao]}${info.dia < hoje ? " passou" : ""}`);
    const quando = el("span", "pn-marcado-data");
    quando.append(el("b", null, c.dia), el("span", null, c.semana));
    const txt = el("span", "pn-marcado-info");
    txt.append(el("strong", null, info.titulo), el("span", null, TIPO[info.situacao]));
    b.append(quando, txt);
    b.addEventListener("click", () => folhaDia(info.dia, info));
    return b;
  }) : [el("p", "pn-texto", "Nada marcado neste mês. Todos os dias estão livres no site.")]));
}

async function folhaDia(data, info) {
  const partes = [el("p", "pn-folha-data", dataLonga(data))];
  const SELO = { festa: ["sit-festa", "Festa da casa"], ocupado: ["sit-confirmado", "Confirmado"], aguardando: ["sit-aguardando", "Aguardando você"] }[info?.situacao];
  if (SELO) partes.push(el("p", `pn-sit ${SELO[0]}`, SELO[1]));
  const acoes = el("div", "pn-acoes");
  const fechar = botao("Fechar", "link-seta");
  fechar.addEventListener("click", () => folha.close());

  if (info?.situacao === "festa") {
    partes.push(el("h2", null, info.titulo), el("p", null, info.detalhe || "Festa da casa"));
    const editar = botao("Editar festa");
    editar.addEventListener("click", async () => {
      const { data: f, error } = await sb.from("festas").select("*").eq("id", info.ref).single();
      folha.close();
      if (error) return avisar(msgErro(error), "erro");
      estado.aba = "festas";
      $$("button", abas).forEach((b) => b.setAttribute("aria-current", String(b.dataset.aba === "festas")));
      formFesta(f);
    });
    acoes.append(editar);
  } else if (info?.situacao === "ocupado") {
    partes.push(el("h2", null, info.titulo), el("p", null, info.detalhe || "Contratação confirmada"));
    const liberar = botao("Liberar esta data", "botao botao-fraco");
    let certeza = false;
    liberar.addEventListener("click", () => {
      if (!certeza) {
        certeza = true;
        liberar.firstChild.textContent = "Sim, liberar (o dia volta a ficar livre)";
        return;
      }
      ocupado(liberar, async () => {
        try {
          await rpc("liberar_data", { p_id: info.ref });
          folha.close();
          avisar("Data liberada. O dia voltou a ficar livre no site.");
          verAgenda();
        } catch (e) { avisar(msgErro(e), "erro"); }
      });
    });
    acoes.append(liberar);
  } else if (info?.situacao === "aguardando") {
    partes.push(el("h2", null, info.titulo), el("p", null, `${info.detalhe ? `${info.detalhe}. ` : ""}Prazo para responder: ${momento(info.vez_fim)}.`));
    const abrir = botao("Abrir pedido");
    abrir.addEventListener("click", async () => {
      const { data: p } = await sb.from("pedidos").select("codigo").eq("id", info.ref).single();
      folha.close();
      if (!p) return;
      codigoAberto = p.codigo;
      history.replaceState(null, "", `?p=${p.codigo}`);
      verPedido(p.codigo);
    });
    acoes.append(abrir);
  } else if (data <= hoje) {
    partes.push(el("p", null, data === hoje ? "Hoje está livre." : "Dia que já passou, sem nada marcado."));
  } else {
    const nota = el("input");
    Object.assign(nota, { type: "text", maxLength: 80, placeholder: "Ex.: Aniversário da Júlia (combinado no zap)" });
    const rot = el("label", "pn-campo", "Anotação (só você vê)");
    rot.append(nota);
    partes.push(el("h2", null, "Livre"), el("p", null, "Fechou uma data fora do site, ou não vai poder tocar? Marca aqui e o dia aparece ocupado na agenda."), rot);
    const marcar = botao("Marcar como ocupado");
    marcar.addEventListener("click", () => ocupado(marcar, async () => {
      try {
        await rpc("marcar_ocupado", { p_site: SITE, p_dia: data, p_nota: nota.value.trim() || null });
        folha.close();
        avisar("Dia marcado como ocupado.");
        verAgenda();
      } catch (e) { avisar(msgErro(e), "erro"); }
    }));
    const festa = botao("Cadastrar festa da casa", "botao botao-fraco");
    festa.addEventListener("click", () => {
      folha.close();
      estado.aba = "festas";
      $$("button", abas).forEach((b) => b.setAttribute("aria-current", String(b.dataset.aba === "festas")));
      formFesta({ dia: data });
    });
    acoes.append(marcar, festa);
  }
  acoes.append(fechar);
  abrirFolha([...partes, acoes], info?.situacao || "livre");
}

// sit: festa | ocupado | aguardando | livre | recusar (pinta a faixa de cima da folha)
function abrirFolha(filhos, sit = "") {
  folha.dataset.sit = sit;
  folha.replaceChildren(...filhos.filter(Boolean));
  folha.showModal();
}
folha.addEventListener("click", (e) => { if (e.target === folha) folha.close(); });

/* ---------- festas da casa ---------- */
const ACESSOS = {
  aberto: ["Aberta ao público", "Aparece no site com tudo: horário, local e ingressos."],
  lista: ["Só convidados", "Aparece no site como \"só convidados\", sem endereço e sem forma de pedir convite. Quem convida é você."],
  oculto: ["Oculta", "Não aparece no site; só deixa o dia ocupado na agenda."],
};

const RECENTES = 3;
async function verFestas() {
  const nova = botao("+ Nova festa");
  nova.addEventListener("click", () => formFesta({}));
  const lista = el("div", "pn-lista");
  corpo.replaceChildren(
    cabeca("Festas da casa", "Festas", "As festas que você organiza. Elas fecham o dia na agenda e aparecem no site em \"Próximas datas\" e, depois, em \"Já rolou\".", nova),
    lista
  );
  lista.append(carregando());
  const { data, error } = await sb.from("festas").select("*").eq("site_id", SITE).order("dia", { ascending: true });
  if (error) return lista.replaceChildren(el("p", "pn-erro", msgErro(error)));
  if (estado.aba !== "festas") return;
  const proximas = data.filter((f) => f.dia >= hoje);
  const passadas = data.filter((f) => f.dia < hoje).reverse();
  const item = (f) => {
    const b = botao("", "pn-festa");
    const c = dataCurta(f.dia);
    const quando = el("span", "pn-festa-data");
    quando.append(el("b", null, c.dia), el("span", null, `${c.mes} ${String(c.ano).slice(2)}`));
    const meio = el("span", "pn-festa-info");
    meio.append(el("strong", null, f.titulo), el("span", null, [f.local, f.cidade].filter(Boolean).join(" · ") || "Sem local"));
    b.append(quando, meio, el("span", `pn-selo selo-${f.acesso}`, ACESSOS[f.acesso][0]));
    b.addEventListener("click", () => formFesta(f));
    return b;
  };
  const titulo = (texto, n) => {
    const h = el("h2", "pn-sub", texto);
    if (n) h.append(el("span", null, String(n)));
    return h;
  };
  const partes = [titulo("Próximas", proximas.length), ...(proximas.length ? proximas.map(item) : [vazio("Nenhuma festa marcada", "Cadastra a próxima e ela já aparece no site e fecha o dia na agenda.")])];
  if (passadas.length) {
    // só as mais recentes; o resto fica atrás do botão para a lista não ficar enorme
    const grupo = el("div", "pn-lista pn-passadas");
    const mostrar = (todas) => {
      estado.festasTodas = todas;
      const itens = (todas ? passadas : passadas.slice(0, RECENTES)).map(item);
      if (passadas.length > RECENTES) {
        const mais = botao(todas ? "Mostrar só as recentes" : `Ver todas as ${passadas.length} que já rolaram`, "pn-mais");
        mais.setAttribute("aria-expanded", String(todas));
        mais.addEventListener("click", () => { mostrar(!todas); if (todas) grupo.scrollIntoView({ block: "nearest" }); });
        itens.push(mais);
      }
      grupo.replaceChildren(...itens);
    };
    mostrar(Boolean(estado.festasTodas));
    partes.push(titulo("Já rolou", passadas.length), grupo);
  }
  lista.replaceChildren(...partes);
}

function campo(rotulo, input, ajuda) {
  const l = el("label", "pn-campo", rotulo);
  l.append(input);
  if (ajuda) l.append(el("small", null, ajuda));
  return l;
}
function entrada(tipo, valor, extra = {}) {
  const i = el(tipo === "textarea" ? "textarea" : "input");
  if (tipo !== "textarea") i.type = tipo;
  i.value = valor ?? "";
  Object.assign(i, extra);
  return i;
}
const postDe = (txt) => {
  const m = (txt || "").trim().match(/(?:instagram\.com\/)?((?:p|reel)\/[A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
};

// link do Google Maps (o mesmo formato que o banco aceita)
const MAPA_OK = /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)\S*$/;
const linkMapa = (txt) => {
  let t = (txt || "").trim();
  if (!t) return null;
  if (!/^https?:\/\//i.test(t)) t = `https://${t}`;
  t = t.replace(/^http:\/\//i, "https://");
  return MAPA_OK.test(t) ? t : undefined;
};
// "25", "25,50", "R$ 1.200" -> número; vazio -> null; inválido -> undefined
const lerReais = (txt) => {
  const t = (txt || "").replace(/R\$|\s/g, "");
  if (!t) return null;
  const n = Number(t.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 1e6 ? Math.round(n * 100) / 100 : undefined;
};
const reaisCampo = (v) => (v == null ? "" : String(v).replace(".", ","));

function formFesta(f) {
  const nova = !f.id;
  const voltar = botao("← Festas", "pn-voltar");
  voltar.addEventListener("click", () => irPara("festas"));
  const form = el("form", "pn-form pn-form-festa");

  const titulo = entrada("text", f.titulo, { required: true, maxLength: 120, placeholder: "Ex.: Cooler 23 · Noite do Branco" });
  const dia = entrada("date", f.dia, { required: true });
  const hora = entrada("time", f.hora ? f.hora.slice(0, 5) : "", {});
  const selo = entrada("text", f.selo, { maxLength: 80, placeholder: "Ex.: 23ª edição do Cooler" });
  const detalhe = entrada("textarea", f.detalhe, { maxLength: 600, rows: 3, placeholder: "O que vai rolar: atrações, tema, dress code…" });

  const local = entrada("text", f.local, { maxLength: 120, placeholder: "Ex.: Celeiro Casa de Festas" });
  const cidade = entrada("text", f.cidade, { maxLength: 80, placeholder: "Ex.: Capivari do Sul" });
  const endereco = entrada("text", f.endereco, { maxLength: 160, placeholder: "Ex.: Av. Osvaldo Bastos, 1200", autocomplete: "off" });
  const bairro = entrada("text", f.bairro, { maxLength: 80, autocomplete: "off" });
  const mapa = entrada("text", f.mapa, { maxLength: 500, inputMode: "url", placeholder: "https://maps.app.goo.gl/…" });
  const conferir = linkNovo("Conferir no mapa ↗", "#", "link-seta pn-conferir");

  // valores: antecipado (o que se compra pelo site) e na hora (portaria, só informação)
  let antes = f.preco_antecipado, porta = f.preco_porta, aviso = null;
  if (antes == null && porta == null && f.ingressos?.length) {
    // festa antiga, com os valores escritos em texto: aproveita o que der
    const valor = (t) => { const m = t.match(/R\$\s*([\d.,]+)/); return m ? lerReais(m[1]) : null; };
    const naPorta = f.ingressos.find((t) => /na hora|na porta|portaria/i.test(t));
    const primeiro = f.ingressos.find((t) => t !== naPorta);
    antes = primeiro ? valor(primeiro) : null;
    porta = naPorta ? valor(naPorta) : null;
    aviso = `Antes estava escrito: ${f.ingressos.join(" · ")}. Ao salvar, valem só os dois valores acima.`;
  }
  const dinheiro = (v) => {
    const i = entrada("text", reaisCampo(v), { inputMode: "decimal", placeholder: "0,00", autocomplete: "off" });
    const caixa = el("span", "pn-dinheiro");
    caixa.append(el("span", null, "R$"), i);
    return [i, caixa];
  };
  const [antecipado, caixaAntecipado] = dinheiro(antes);
  const [naHora, caixaNaHora] = dinheiro(porta);
  const post = entrada("url", f.post ? `https://www.instagram.com/${f.post}/` : "", { placeholder: "https://www.instagram.com/p/…" });

  const acesso = el("fieldset", "pn-acesso");
  acesso.append(el("legend", null, "Quem pode ir"));
  Object.entries(ACESSOS).forEach(([valor, [nome, ajuda]]) => {
    const r = entrada("radio", valor, { name: "acesso", checked: (f.acesso || "aberto") === valor });
    const l = el("label", "pn-opcao");
    const txt = el("span");
    txt.append(el("strong", null, nome), el("small", null, ajuda));
    l.append(r, txt);
    acesso.append(l);
  });

  const dupla = (a, b) => { const d = el("div", "pn-dupla"); d.append(a, b); return d; };
  const secao = (rotulo, ...filhos) => {
    const s = el("section", "pn-secao");
    s.append(el("h2", "pn-secao-titulo", rotulo), ...filhos);
    return s;
  };
  const ajudaOnde = el("p", "pn-secao-ajuda");
  const ajudaValores = el("p", "pn-secao-ajuda");
  const camposMapa = el("div", "pn-secao-grupo");
  camposMapa.append(
    dupla(campo("Endereço (rua e número)", endereco), campo("Bairro", bairro)),
    campo("Link do Google Maps (opcional)", mapa, "No Maps, toca em Compartilhar e copia o link. Com ele, o mapa abre no ponto exato."),
    conferir
  );
  const secOnde = secao("Onde", ajudaOnde, dupla(campo("Nome do local", local), campo("Cidade", cidade)), camposMapa);
  const secValores = secao("Ingressos", ajudaValores,
    dupla(campo("Antecipado", caixaAntecipado, "É o valor do botão \"Comprar agora\"."), campo("Na hora (portaria)", caixaNaHora, "Só aparece como informação.")),
    aviso ? el("p", "pn-aviso-antigo", aviso) : "");

  // o que muda conforme quem pode ir
  const ajustar = () => {
    const tipo = form.elements.acesso?.value || "aberto";
    secValores.hidden = tipo === "oculto";
    camposMapa.hidden = tipo === "oculto";
    local.required = cidade.required = tipo === "aberto";
    ajudaOnde.textContent = {
      aberto: "No site aparecem só o nome do local e a cidade. O endereço serve para o botão \"Ver no mapa\" levar ao lugar certo.",
      lista: "Festa só para convidados: o site mostra o nome do local e a cidade, nunca o endereço nem o mapa. O endereço fica guardado só para você.",
      oculto: "Festa oculta não aparece no site.",
    }[tipo];
    ajudaValores.textContent = tipo === "aberto"
      ? "Sem valor antecipado, o site não mostra o botão \"Comprar agora\"."
      : "Aparecem na página da festa só como informação para os convidados.";
  };
  const atualizarMapa = () => {
    const l = linkMapa(mapa.value);
    const busca = [local.value, endereco.value, bairro.value, cidade.value].map((v) => v.trim()).filter(Boolean).join(", ");
    conferir.href = l || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(busca)}`;
    conferir.hidden = !l && !busca;
  };
  [local, cidade, endereco, bairro, mapa].forEach((i) => i.addEventListener("input", atualizarMapa));

  const erro = el("p", "pn-erro");
  erro.hidden = true;
  const salvar = botao(nova ? "Cadastrar festa" : "Salvar alterações", "botao", "submit");
  const acoes = el("div", "pn-acoes");
  acoes.append(salvar);

  if (!nova) {
    const apagar = botao("Apagar festa", "botao botao-fraco");
    let certeza = false;
    apagar.addEventListener("click", () => {
      if (!certeza) { certeza = true; apagar.textContent = "Sim, apagar (o dia volta a ficar livre)"; return; }
      ocupado(apagar, async () => {
        const { error } = await sb.from("festas").delete().eq("id", f.id);
        if (error) return avisar(msgErro(error), "erro");
        avisar("Festa apagada.");
        irPara("festas");
      });
    });
    acoes.append(apagar);
  }

  form.append(
    secao("A festa",
      campo("Nome da festa", titulo),
      dupla(campo("Dia", dia), campo("Horário", hora)),
      campo("Selo (opcional)", selo, "Aparece em cima do nome, em letra pequena."),
      campo("Detalhe (opcional)", detalhe)),
    secao("Quem pode ir", acesso),
    secOnde,
    secValores,
    secao("Divulgação", campo("Post no Instagram (opcional)", post, "Cola o link do post ou do reel.")),
    erro, acoes
  );
  $("legend", acesso).hidden = true;
  form.addEventListener("change", (e) => { if (e.target.name === "acesso") ajustar(); });
  ajustar();
  atualizarMapa();

  const falhar = (texto, campoComErro) => {
    erro.textContent = texto;
    erro.hidden = false;
    campoComErro?.focus();
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const linkPost = post.value.trim();
    if (linkPost && !postDe(linkPost)) return falhar("Esse link não parece de um post do Instagram. Copia de novo pelo botão de compartilhar.", post);
    const destino = linkMapa(mapa.value);
    if (destino === undefined) return falhar("Esse link não parece do Google Maps. No Maps, toca em Compartilhar e copia o link.", mapa);
    const vAntes = lerReais(antecipado.value);
    const vPorta = lerReais(naHora.value);
    if (vAntes === undefined) return falhar("O valor antecipado precisa ser um número, por exemplo 25 ou 25,50.", antecipado);
    if (vPorta === undefined) return falhar("O valor na hora precisa ser um número, por exemplo 35.", naHora);
    const tipo = form.elements.acesso.value;
    const dados = {
      titulo: titulo.value.trim(),
      dia: dia.value,
      hora: hora.value || null,
      local: local.value.trim() || null,
      cidade: cidade.value.trim() || null,
      endereco: endereco.value.trim() || null,
      bairro: bairro.value.trim() || null,
      mapa: destino,
      acesso: tipo,
      selo: selo.value.trim() || null,
      detalhe: detalhe.value.trim() || null,
      preco_antecipado: tipo === "oculto" ? null : vAntes,
      preco_porta: tipo === "oculto" ? null : vPorta,
      ingressos: [],
      post: postDe(linkPost),
    };
    await ocupado(salvar, async () => {
      const { error } = nova
        ? await sb.from("festas").insert({ ...dados, site_id: SITE })
        : await sb.from("festas").update(dados).eq("id", f.id);
      if (error) return falhar(msgErro(error));
      avisar(nova ? "Festa cadastrada. Já aparece no site." : "Festa atualizada.");
      irPara("festas");
    });
  });

  corpo.replaceChildren(voltar, cabeca("Festas da casa", nova ? "Nova festa" : "Editar festa", null), form);
  scrollTo(0, 0);
  if (nova) titulo.focus();
}

/* ---------- parceiros ---------- */

// Prepara a logo no próprio aparelho antes de enviar:
//  - tira o fundo liso (a cor dos cantos), deixando transparente;
//  - corta as sobras em volta, para toda logo ocupar o cartão do mesmo jeito;
//  - reduz para no máximo 640 × 320 e salva em WebP (ou PNG).
// Devolve também a cor de fundo sugerida para o modo "original".
async function prepararLogo(arquivo) {
  const url = URL.createObjectURL(arquivo);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error("Não deu para abrir essa imagem. Tenta um PNG ou JPG."); }
  let w = img.naturalWidth || 800, h = img.naturalHeight || 400;
  const base = Math.min(1, 1400 / Math.max(w, h));
  w = Math.max(1, Math.round(w * base)); h = Math.max(1, Math.round(h * base));
  const tela = document.createElement("canvas");
  tela.width = w; tela.height = h;
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(url);
  const px = ctx.getImageData(0, 0, w, h);
  const d = px.data;
  const em = (x, y) => (y * w + x) * 4;
  const lum = (i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;

  // fundo: olha a borda inteira da imagem. Uma cor só = fundo liso; duas cores claras e
  // cinzentas = o xadrez de "transparência" que vem gravado em muito PNG baixado da internet.
  const borda = [];
  const passo = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += passo) borda.push(em(x, 0), em(x, h - 1));
  for (let y = 0; y < h; y += passo) borda.push(em(0, y), em(w - 1, y));
  const transparente = borda.filter((i) => d[i + 3] < 24).length > borda.length * 0.6;
  const perto = (i, c, lim) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]) < lim;
  const grupos = [];
  if (!transparente) {
    for (const i of borda) {
      if (d[i + 3] < 230) continue;
      const g = grupos.find((g) => perto(i, g.cor, 28));
      if (g) { g.n++; g.soma[0] += d[i]; g.soma[1] += d[i + 1]; g.soma[2] += d[i + 2]; }
      else grupos.push({ cor: [d[i], d[i + 1], d[i + 2]], soma: [d[i], d[i + 1], d[i + 2]], n: 1 });
    }
    grupos.forEach((g) => (g.cor = g.soma.map((s) => Math.round(s / g.n))));
    grupos.sort((a, b) => b.n - a.n);
  }
  const neutroClaro = (c) => Math.max(...c) - Math.min(...c) < 18 && (c[0] + c[1] + c[2]) / 765 > 0.6;
  let fundos = [];
  if (grupos[0]?.n > borda.length * 0.85) fundos = [grupos[0].cor];
  else if (grupos[1] && grupos[0].n + grupos[1].n > borda.length * 0.9 && neutroClaro(grupos[0].cor) && neutroClaro(grupos[1].cor)) fundos = [grupos[0].cor, grupos[1].cor];
  const liso = fundos.length > 0;
  if (liso) {
    for (let i = 0; i < d.length; i += 4) {
      const t = Math.min(...fundos.map((c) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2])));
      if (t < 34) d[i + 3] = 0;
      else if (t < 70) d[i + 3] = Math.round(d[i + 3] * (t - 34) / 36); // borda suave
    }
  }
  const media = fundos.length === 1 ? fundos[0] : [17, 22, 42];

  // corta as sobras e mede a "tinta" da logo: brilho médio, histograma de tons e
  // quanto dela é meio transparente (sombra, brilho)
  let x0 = w, y0 = h, x1 = -1, y1 = -1, luz = 0, peso = 0, visiveis = 0, ralos = 0;
  const hist = new Float64Array(32);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = em(x, y);
      const a = d[i + 3];
      if (a < 20) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const l = lum(i);
      luz += l * a;
      peso += a;
      visiveis++;
      if (a < 150) ralos++;
      else hist[Math.min(31, Math.floor(l * 32))] += a;
    }
  }
  if (x1 < 0) throw new Error("A imagem parece vazia. Tenta outro arquivo.");
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  // sobrou um retângulo cheio (foto, degradê, fundo com textura): não dá para recortar
  const temFundo = !transparente && !liso && visiveis > cw * ch * 0.97;

  // versão em branco. Pintar tudo de branco transforma selo, etiqueta ou logo com
  // fundo próprio num borrão: se a logo tem dois tons bem separados (ex.: círculo
  // vermelho com letra branca), o tom menor vira vazado e o desenho continua legível.
  let corte = null;
  const total = hist.reduce((s, v) => s + v, 0);
  if (total) {
    let melhor = 0, t = 0;
    for (let k = 1; k < 32; k++) {
      let w0 = 0, s0 = 0, w1 = 0, s1 = 0;
      for (let j = 0; j < 32; j++) (j < k ? (w0 += hist[j], s0 += hist[j] * j) : (w1 += hist[j], s1 += hist[j] * j));
      if (!w0 || !w1) continue;
      const v = w0 * w1 * (s0 / w0 - s1 / w1) ** 2;
      if (v > melhor) { melhor = v; t = k; }
    }
    let w0 = 0, s0 = 0, w1 = 0, s1 = 0;
    for (let j = 0; j < 32; j++) (j < t ? (w0 += hist[j], s0 += hist[j] * (j + 0.5)) : (w1 += hist[j], s1 += hist[j] * (j + 0.5)));
    const separados = w0 && w1 && (s1 / w1 - s0 / w0) / 32 > 0.3;
    if (separados && Math.min(w0, w1) > total * 0.06) corte = { limite: t / 32, guardaClaro: w1 >= w0 };
  }
  // muita tinta meio transparente = sombra ou brilho: no branco ela viraria um halo
  const semSombra = ralos > visiveis * 0.3;
  const mono = new ImageData(w, h);
  const m = mono.data;
  for (let i = 0; i < d.length; i += 4) {
    let a = d[i + 3];
    if (!a) continue;
    if (semSombra) a = Math.max(0, Math.min(255, (a - 140) * 255 / 100));
    if (corte) {
      const l = lum(i);
      const lado = Math.max(0, Math.min(1, (l - corte.limite) / 0.08 + 0.5));
      a *= corte.guardaClaro ? lado : 1 - lado;
    }
    m[i] = m[i + 1] = m[i + 2] = 255;
    m[i + 3] = a;
  }

  ctx.putImageData(px, 0, 0);
  const telaMono = document.createElement("canvas");
  telaMono.width = w; telaMono.height = h;
  telaMono.getContext("2d").putImageData(mono, 0, 0);

  const escala = Math.min(1, 640 / cw, 320 / ch);
  const salvar = async (origem) => {
    const saida = document.createElement("canvas");
    saida.width = Math.max(1, Math.round(cw * escala));
    saida.height = Math.max(1, Math.round(ch * escala));
    const sc = saida.getContext("2d");
    sc.imageSmoothingQuality = "high";
    sc.drawImage(origem, x0, y0, cw, ch, 0, 0, saida.width, saida.height);
    let b = await new Promise((ok) => saida.toBlob(ok, "image/webp", 0.92));
    if (!b || b.type !== "image/webp") b = await new Promise((ok) => saida.toBlob(ok, "image/png"));
    if (b.size > 500 * 1024) throw new Error("A logo ficou pesada demais. Tenta uma versão menor.");
    return b;
  };
  const blob = await salvar(tela);
  const blobMono = temFundo ? null : await salvar(telaMono);

  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const tinta = peso ? luz / peso : 0.5;
  // fundo para o modo original: o fundo que a logo tinha; se era transparente, claro ou escuro conforme a tinta
  const corBorda = () => [0, 1, 2].map((k) => Math.round(borda.reduce((s, i) => s + d[i + k], 0) / borda.length));
  const fundo = fundos.length === 1 ? hex(media) : temFundo ? hex(corBorda()) : tinta > 0.62 ? "#11162a" : "#f3f4f8";
  return {
    blob, blobMono, temFundo, fundo,
    previa: URL.createObjectURL(blob),
    previaMono: blobMono ? URL.createObjectURL(blobMono) : null,
  };
}

const linkDe = (txt) => {
  let t = (txt || "").trim();
  if (!t) return null;
  if (/^@?[A-Za-z0-9._]{2,30}$/.test(t) && !/\.[a-z]{2,}$/i.test(t)) return `https://www.instagram.com/${t.replace(/^@/, "")}/`;
  if (!/^https?:\/\//i.test(t)) t = `https://${t}`;
  t = t.replace(/^http:\/\//i, "https://");
  try { return new URL(t).href; } catch { return undefined; }
};

async function verParceiros() {
  const novo = botao("+ Novo parceiro");
  novo.addEventListener("click", () => formParceiro({}));
  const lista = el("div", "pn-parceiros");
  corpo.replaceChildren(
    cabeca("Parceiros", "Parceiros", "Aparecem no site, no carrossel antes do rodapé. Toca num parceiro para editar; as setas mudam a ordem.", novo),
    lista
  );
  lista.append(carregando());
  const { data, error } = await sb.from("parceiros").select("*").eq("site_id", SITE).order("ordem").order("criado_em");
  if (error) return lista.replaceChildren(el("p", "pn-erro", msgErro(error)));
  if (estado.aba !== "parceiros") return;
  if (!data.length) return lista.replaceChildren(vazio("Nenhum parceiro ainda", "Cadastra a logo e o Instagram ou site de quem faz a festa junto. Com pelo menos um, a seção aparece no site."));

  const mover = async (i, j, btn) => {
    const a = data[i], b = data[j];
    await ocupado(btn, async () => {
      // garante ordens diferentes antes de trocar
      const oa = j, ob = i;
      const r1 = await sb.from("parceiros").update({ ordem: oa }).eq("id", a.id);
      const r2 = await sb.from("parceiros").update({ ordem: ob }).eq("id", b.id);
      if (r1.error || r2.error) return avisar(msgErro(r1.error || r2.error), "erro");
      verParceiros();
    });
  };
  lista.replaceChildren(...data.map((p, i) => {
    const linha = el("div", `pn-parceiro${p.ativo ? "" : " inativo"}`);
    const abrir = botao("", "pn-parceiro-abrir");
    const pronta = p.estilo === "mono" && p.logo_mono;
    const tile = el("span", `pn-logo estilo-${p.estilo}${pronta ? " pronta" : ""}`);
    tile.style.setProperty("--fundo-logo", p.fundo);
    const im = el("img");
    im.src = B.logoUrl(pronta ? p.logo_mono : p.logo);
    im.alt = "";
    tile.append(im);
    const txt = el("span", "pn-parceiro-info");
    txt.append(el("strong", null, p.nome), el("span", null, p.ativo ? (p.link ? p.link.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") : "Sem link") : "Escondido do site"));
    abrir.append(tile, txt);
    abrir.addEventListener("click", () => formParceiro(p));
    const setas = el("div", "pn-ordem");
    const sobe = botao("←", "pn-seta");
    const desce = botao("→", "pn-seta");
    sobe.setAttribute("aria-label", `Mover ${p.nome} para antes`);
    desce.setAttribute("aria-label", `Mover ${p.nome} para depois`);
    setas.append(el("span", null, `${i + 1}º`));
    sobe.disabled = i === 0;
    desce.disabled = i === data.length - 1;
    sobe.addEventListener("click", () => mover(i, i - 1, sobe));
    desce.addEventListener("click", () => mover(i, i + 1, desce));
    setas.append(sobe, setas.firstChild, desce);
    linha.append(abrir, setas);
    return linha;
  }));
  // normaliza a ordem (0, 1, 2…) se veio bagunçada
  data.forEach((p, i) => { if (p.ordem !== i) sb.from("parceiros").update({ ordem: i }).eq("id", p.id).then(() => {}); });
}

function formParceiro(p) {
  const novo = !p.id;
  const voltar = botao("← Parceiros", "pn-voltar");
  voltar.addEventListener("click", () => irPara("parceiros"));
  const form = el("form", "pn-form");
  const nome = entrada("text", p.nome, { required: true, maxLength: 80, placeholder: "Ex.: Clube Tavarense" });
  const link = entrada("text", p.link, { maxLength: 300, placeholder: "@perfil ou https://site.com.br" });
  const arquivo = entrada("file", undefined, { accept: "image/png,image/jpeg,image/webp,image/svg+xml" });
  arquivo.value = "";
  const ativo = entrada("checkbox", undefined, { checked: p.ativo !== false });
  const rotAtivo = el("label", "pn-check");
  rotAtivo.append(ativo, el("span", null, "Mostrar no site"));

  let preparada = null;   // logo nova, tratada
  let fundo = p.fundo || "#11162a";
  const previas = el("fieldset", "pn-acesso pn-estilos");
  previas.append(el("legend", null, "Como a logo aparece"));
  const opcoes = {};
  const AJUDA_MONO = "Combina com o site. Selos e etiquetas ficam vazados, para o desenho continuar legível.";
  [["mono", "Em branco", AJUDA_MONO], ["original", "Cores originais", "Use quando a cor faz parte da marca."]].forEach(([valor, titulo, ajuda]) => {
    const r = entrada("radio", valor, { name: "estilo", checked: (p.estilo || "mono") === valor });
    const l = el("label", "pn-opcao pn-opcao-logo");
    const tile = el("span", `pn-logo estilo-${valor}`);
    const im = el("img");
    im.alt = "";
    tile.append(im);
    const txt = el("span");
    txt.append(el("strong", null, titulo), el("small", null, ajuda));
    l.append(r, tile, txt);
    previas.append(l);
    opcoes[valor] = { tile, im, r, l, ajuda: txt.lastChild };
  });
  // src: a logo colorida; mono: a versão branca pronta (sem ela, o site pinta a colorida de branco)
  const pintar = (src, mono) => {
    opcoes.original.im.src = src;
    opcoes.mono.im.src = mono || src;
    opcoes.mono.tile.classList.toggle("pronta", Boolean(mono));
    Object.values(opcoes).forEach(({ tile }) => (tile.hidden = !src));
    opcoes.original.tile.style.setProperty("--fundo-logo", fundo);
  };
  // imagem com fundo que não sai (foto, degradê): em branco viraria um retângulo
  const travarMono = (travar) => {
    const { r, l, ajuda } = opcoes.mono;
    r.disabled = travar;
    l.classList.toggle("travada", travar);
    ajuda.textContent = travar ? "Indisponível: essa imagem tem fundo (foto, degradê), que não dá para tirar. Com um PNG sem fundo, as duas opções funcionam." : AJUDA_MONO;
    if (travar) opcoes.original.r.checked = true;
  };
  pintar(p.logo ? B.logoUrl(p.logo) : "", p.logo_mono ? B.logoUrl(p.logo_mono) : "");
  previas.hidden = !p.logo;
  // salva sem versão branca e em cores originais = imagem com fundo
  if (p.logo && !p.logo_mono && p.estilo === "original") travarMono(true);

  const corFundo = entrada("color", fundo, {});
  const rotCor = campo("Fundo do cartão (cores originais)", corFundo, "Já vem com a cor que a logo tinha; ajuste se precisar.");
  corFundo.addEventListener("input", () => { fundo = corFundo.value; opcoes.original.tile.style.setProperty("--fundo-logo", fundo); });

  const erro = el("p", "pn-erro");
  erro.hidden = true;
  arquivo.addEventListener("change", async () => {
    erro.hidden = true;
    const f = arquivo.files[0];
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { erro.textContent = "Arquivo grande demais (máx. 8 MB)."; erro.hidden = false; return; }
    try {
      if (preparada) { URL.revokeObjectURL(preparada.previa); if (preparada.previaMono) URL.revokeObjectURL(preparada.previaMono); }
      preparada = await prepararLogo(f);
      fundo = preparada.fundo;
      corFundo.value = fundo;
      pintar(preparada.previa, preparada.previaMono);
      travarMono(preparada.temFundo);
      previas.hidden = false;
    } catch (e) {
      erro.textContent = e.message;
      erro.hidden = false;
    }
  });

  const salvar = botao(novo ? "Cadastrar parceiro" : "Salvar alterações", "botao", "submit");
  const acoes = el("div", "pn-acoes");
  acoes.append(salvar);
  if (!novo) {
    const apagar = botao("Apagar parceiro", "botao botao-fraco");
    let certeza = false;
    apagar.addEventListener("click", () => {
      if (!certeza) { certeza = true; apagar.textContent = "Sim, apagar"; return; }
      ocupado(apagar, async () => {
        const { error } = await sb.from("parceiros").delete().eq("id", p.id);
        if (error) return avisar(msgErro(error), "erro");
        await sb.storage.from("parceiros").remove([p.logo, p.logo_mono].filter(Boolean));
        avisar("Parceiro apagado.");
        irPara("parceiros");
      });
    });
    acoes.append(apagar);
  }

  form.append(
    campo("Nome do parceiro", nome),
    campo(novo ? "Logo" : "Trocar a logo (opcional)", arquivo, "PNG com fundo transparente fica melhor, mas JPG também serve: o fundo liso sai sozinho."),
    previas, rotCor,
    campo("Instagram ou site (opcional)", link, "Pode ser só o @ do Instagram."),
    rotAtivo, erro, acoes
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const destino = linkDe(link.value);
    if (destino === undefined) { erro.textContent = "Esse link não parece válido."; erro.hidden = false; return link.focus(); }
    if (novo && !preparada) { erro.textContent = "Escolhe a logo do parceiro."; erro.hidden = false; return arquivo.focus(); }
    await ocupado(salvar, async () => {
      let caminho = p.logo, caminhoMono = p.logo_mono || null;
      const enviados = [];
      if (preparada) {
        const nomeArq = crypto.randomUUID();
        const envia = async (blob, sufixo) => {
          const alvo = `${SITE}/${nomeArq}${sufixo}.${blob.type === "image/webp" ? "webp" : "png"}`;
          const { error } = await sb.storage.from("parceiros").upload(alvo, blob, { contentType: blob.type, cacheControl: "31536000" });
          if (error) throw error;
          enviados.push(alvo);
          return alvo;
        };
        try {
          caminho = await envia(preparada.blob, "");
          caminhoMono = preparada.blobMono ? await envia(preparada.blobMono, "-branca") : null;
        } catch {
          if (enviados.length) await sb.storage.from("parceiros").remove(enviados);
          erro.textContent = "Não deu para enviar a logo. Tenta de novo.";
          erro.hidden = false;
          return;
        }
      }
      const estilo = form.elements.estilo.value || "original";
      const dados = { nome: nome.value.trim(), link: destino, logo: caminho, logo_mono: caminhoMono, estilo, fundo: fundo.toLowerCase(), ativo: ativo.checked };
      let r;
      if (novo) {
        const { count } = await sb.from("parceiros").select("id", { count: "exact", head: true }).eq("site_id", SITE);
        r = await sb.from("parceiros").insert({ ...dados, site_id: SITE, ordem: count || 0 });
      } else {
        r = await sb.from("parceiros").update(dados).eq("id", p.id);
      }
      if (r.error) {
        if (enviados.length) await sb.storage.from("parceiros").remove(enviados);
        erro.textContent = msgErro(r.error);
        erro.hidden = false;
        return;
      }
      if (preparada && p.logo) sb.storage.from("parceiros").remove([p.logo, p.logo_mono].filter(Boolean));
      avisar(novo ? "Parceiro cadastrado. Já aparece no site." : "Parceiro atualizado.");
      irPara("parceiros");
    });
  });

  corpo.replaceChildren(voltar, cabeca("Parceiros", novo ? "Novo parceiro" : "Editar parceiro", null), form);
  scrollTo(0, 0);
  if (novo) nome.focus();
}

/* ---------- atualiza sozinho ---------- */
document.addEventListener("visibilitychange", () => {
  if (document.hidden || abas.hidden || folha.open) return;
  if (codigoAberto) verPedido(codigoAberto);
  else if (estado.aba === "pedidos") verPedidos();
  else atualizarContagem();
});
setInterval(() => { if (!document.hidden && !abas.hidden) atualizarContagem(); }, 60000);

sb.auth.onAuthStateChange((evento) => { if (evento === "SIGNED_OUT") telaLogin(); });
iniciar();
