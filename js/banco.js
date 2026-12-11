/*
  Conexão com o banco da agenda (Supabase).

  PRODUCAO: preencha com o endereço do projeto e a chave PÚBLICA (publishable / anon).
  Essa chave pode ficar no site: quem protege os dados são as regras do banco.
  NUNCA coloque aqui a chave secreta (secret / service_role).

  Enquanto PRODUCAO estiver vazio, o site funciona como antes, só com js/dados.js.
*/
(function () {
  const PRODUCAO = { url: "https://zyvrclpzoakbrdayecqg.supabase.co", chave: "sb_publishable_oXDl7f2Z0hckcveZou70kQ_TQf6aq60" };
  // Supabase local (supabase start) — só vale quando o site roda em localhost
  const LOCAL = { url: "http://127.0.0.1:55321", chave: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH" };
  const SITE = "cooler";

  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const cfg = local ? LOCAL : PRODUCAO;
  const ligado = Boolean(cfg.url && cfg.chave);

  const MENSAGENS = {
    data_ocupada: "Essa data acabou de ser fechada. Escolhe outra no calendário.",
    ja_tem_pedido: "Esse WhatsApp já tem um pedido esperando resposta. Acompanha por ele ou chama a gente no WhatsApp.",
    whatsapp_invalido: "Confere o WhatsApp: DDD + número, tipo (51) 99999-9999.",
    nome_invalido: "Preenche teu nome.",
    data_muito_proxima: "Para essa data, chama direto no WhatsApp.",
    data_muito_longe: "A agenda ainda não abriu para essa data. Chama no WhatsApp.",
    muitos_pedidos: "Não deu para registrar o pedido agora. Chama direto no WhatsApp.",
    nao_permitido: "Não deu para registrar o pedido. Chama direto no WhatsApp.",
    pedido_inexistente: "Não achamos esse pedido. Confere o link.",
    rede: "Não conseguimos falar com a agenda agora. Tenta de novo em instantes ou chama no WhatsApp.",
  };

  class ErroBanco extends Error {
    constructor(codigo) {
      super(MENSAGENS[codigo] || MENSAGENS.rede);
      this.codigo = codigo;
    }
  }

  // AbortSignal.timeout só existe a partir do Safari 16 (iOS 15 ainda está por aí)
  const tempoLimite = (ms) => {
    if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  };

  async function rpc(nome, args, ms = 8000) {
    if (!ligado) throw new ErroBanco("desligado");
    const headers = { "Content-Type": "application/json", apikey: cfg.chave };
    // chave antiga (anon JWT) também vai no Authorization; a nova (sb_publishable_) não
    if (cfg.chave.startsWith("eyJ")) headers.Authorization = `Bearer ${cfg.chave}`;
    let r;
    try {
      r = await fetch(`${cfg.url}/rest/v1/rpc/${nome}`, {
        method: "POST", headers, body: JSON.stringify(args || {}), signal: tempoLimite(ms),
      });
    } catch {
      throw new ErroBanco("rede");
    }
    const corpo = await r.json().catch(() => null);
    if (!r.ok) throw new ErroBanco(corpo?.message in MENSAGENS ? corpo.message : "rede");
    return corpo;
  }

  const dataISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // já começa a buscar enquanto a página carrega
  // (o painel e a página do pedido marcam <html data-sem-previa> e não precisam disso)
  let festas = null, agenda = null;
  if (ligado && !document.documentElement.hasAttribute("data-sem-previa")) {
    const de = new Date(); de.setDate(1);
    const ate = new Date(de.getFullYear(), de.getMonth() + 13, 0);
    festas = rpc("festas_publicas", { p_site: SITE }).then((lista) => {
      try { localStorage.setItem("cooler-festas", JSON.stringify(lista)); } catch {}
      return lista;
    });
    agenda = rpc("agenda_publica", { p_site: SITE, p_de: dataISO(de), p_ate: dataISO(ate) });
    festas.catch(() => {}); agenda.catch(() => {});
  }

  const real = (v) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

  // banco -> formato de js/dados.js
  const paraSite = (f) => ({
    data: f.dia,
    hora: f.hora ? f.hora.slice(0, 5) : undefined,
    titulo: f.titulo,
    selo: f.selo || undefined,
    detalhe: f.detalhe || undefined,
    local: f.local || undefined,
    cidade: f.cidade || undefined,
    acesso: f.acesso === "lista" ? "privado" : "aberto",
    // valores do painel (antecipado / na hora) viram as mesmas linhas de texto do dados.js
    ingressos: f.preco_antecipado != null || f.preco_porta != null
      ? [f.preco_antecipado != null && `Antecipado ${real(f.preco_antecipado)}`, f.preco_porta != null && `Na hora ${real(f.preco_porta)}`].filter(Boolean)
      : f.ingressos || [],
    post: f.post || undefined,
    endereco: f.endereco || undefined,
    mapa: f.mapa || undefined,
  });

  window.COOLER_BANCO = {
    ligado,
    site: SITE,
    url: cfg.url,
    chave: cfg.chave,
    mensagens: MENSAGENS,
    // endereço público da logo de um parceiro (balde "parceiros" do Storage)
    logoUrl: (caminho) => `${cfg.url}/storage/v1/object/public/parceiros/${caminho}`,
    rpc,
    ErroBanco,
    dataISO,
    // festas do banco; se demorar, a última lista boa salva no aparelho; senão, null (fica o dados.js)
    async festasIniciais(ms = 1500) {
      if (!ligado) return null;
      const espera = new Promise((ok) => setTimeout(ok, ms, null));
      const lista = await Promise.race([festas.catch(() => null), espera]);
      if (lista) return lista.map(paraSite);
      try {
        const salva = JSON.parse(localStorage.getItem("cooler-festas"));
        if (Array.isArray(salva)) return salva.map(paraSite);
      } catch {}
      return null;
    },
    // Map "aaaa-mm-dd" -> { situacao, titulo } dos próximos 13 meses (null se o banco não respondeu)
    async agendaInicial() {
      if (!ligado) return null;
      try {
        const lista = await agenda;
        return new Map(lista.map((d) => [d.dia, d]));
      } catch {
        return null;
      }
    },
  };
})();
