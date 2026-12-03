/* Monta a página a partir de js/dados.js (e, se configurado, do banco da agenda em js/banco.js) */
(async function () {
  const D = window.COOLER;
  const B = window.COOLER_BANCO;
  // festas da casa vêm do banco quando ele está ligado; se não responder logo, fica o dados.js
  const doBanco = B ? await B.festasIniciais() : null;
  if (doBanco) D.agenda = doBanco;
  const raiz = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const quietos = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = matchMedia("(pointer: fine)").matches;

  const el = (tag, cls, texto) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texto != null) n.textContent = texto;
    return n;
  };
  const dois = (n) => String(n).padStart(2, "0");
  const linkPost = (post) => `https://www.instagram.com/${post}/`;
  const novaAba = (a) => { a.target = "_blank"; a.rel = "noopener"; return a; };
  const inicio = (ev) => new Date(`${ev.data}T${ev.hora || "23:00"}:00`);
  // festa vira a noite: só conta como "passada" na manhã seguinte
  const fim = (ev) => new Date(new Date(`${ev.data}T00:00:00`).getTime() + 30 * 3600 * 1000);
  const horaBonita = (h) => h.replace(":00", "h").replace(":", "h");
  // festa aberta com ingresso à venda ganha o botão "Comprar agora"
  // ("na hora"/"na porta" é preço de portaria: aparece como informação, não se compra antes)
  const NA_PORTA = /na hora|na porta|portaria/i;
  const vende = (ev) => ev.acesso !== "privado" && (ev.ingressos || []).some((t) => !NA_PORTA.test(t));

  /* ---------- agenda ---------- */
  const agora = new Date();
  const hoje = `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
  const futuras = D.agenda.filter((e) => fim(e) > agora).sort((a, b) => inicio(a) - inicio(b));
  const passadas = D.agenda.filter((e) => fim(e) <= agora).sort((a, b) => inicio(b) - inicio(a));

  /* ---------- calendário ----------
     Sem banco: só os meses com festa, festas destacadas.
     Com banco: navega pelos próximos 12 meses e mostra cada dia livre, aguardando
     resposta ou ocupado; um dia livre (ou com fila) pode ser escolhido para o pedido. */
  const calendario = $("#calendario");
  const porDia = new Map(futuras.map((e) => [e.data, e]));
  const somaMes = (chave, n) => {
    const [a, m] = chave.split("-").map(Number);
    const d = new Date(a, m - 1 + n, 1);
    return `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
  };
  const mesHoje = hoje.slice(0, 7);
  const ultimoMes = somaMes(mesHoje, 12);
  const amanha = (() => { const d = new Date(agora); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`; })();
  const ultimoDia = (() => { const [a, m] = ultimoMes.split("-").map(Number); return `${ultimoMes}-${dois(new Date(a, m, 0).getDate())}`; })();
  const dataLonga = (data) => {
    const d = new Date(`${data}T12:00:00`);
    return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  };
  const ROTULO = { festa: "festa da casa", livre: "livre", aguardando: "aguardando resposta", ocupado: "ocupado" };

  // com a agenda do banco, um mês por vez em qualquer tela (as setas trocam o mês)
  let disponib = null;   // Map do banco; null = só festas
  let mesBase = mesHoje;
  let escolhido = null;
  const escolha = el("div", "cal-escolha");
  escolha.setAttribute("aria-live", "polite");

  const situacaoDe = (data) => {
    if (porDia.has(data)) return "festa";
    if (!disponib || data < amanha || data > ultimoDia) return null;
    return disponib.get(data)?.situacao || "livre";
  };

  function montarCalendario() {
    const meses = disponib
      ? [mesBase]
      : [...new Set(futuras.map((e) => e.data.slice(0, 7)))].slice(0, 2);
    if (!meses.length) meses.push(mesHoje);
    calendario.replaceChildren();
    calendario.classList.toggle("com-agenda", Boolean(disponib));

    if (disponib) {
      const nav = el("div", "cal-nav");
      const antes = el("button", null, "←");
      const depois = el("button", null, "→");
      antes.type = depois.type = "button";
      antes.setAttribute("aria-label", "Mês anterior");
      depois.setAttribute("aria-label", "Próximo mês");
      antes.disabled = mesBase <= mesHoje;
      depois.disabled = mesBase >= ultimoMes;
      antes.addEventListener("click", () => { mesBase = somaMes(mesBase, -1); montarCalendario(); calendario.querySelector(".cal-nav button:not(:disabled)")?.focus(); });
      depois.addEventListener("click", () => { mesBase = somaMes(mesBase, 1); montarCalendario(); calendario.querySelector(".cal-nav button:last-child:not(:disabled)")?.focus(); });
      nav.append(el("p", null, "Escolhe um dia livre"), antes, depois);
      calendario.append(nav);
    }

    meses.forEach((chave) => {
      const [ano, mes] = chave.split("-").map(Number);
      const bloco = el("div", "mes");
      const h = el("h3", null, MESES[mes - 1]);
      h.append(el("small", null, String(ano)));
      const grade = el("div", "mes-grade");
      "DSTQQSS".split("").forEach((l) => grade.append(el("span", null, l)));
      const primeiro = new Date(ano, mes - 1, 1).getDay();
      for (let i = 0; i < primeiro; i++) grade.append(el("i"));
      const total = new Date(ano, mes, 0).getDate();
      for (let d = 1; d <= total; d++) {
        const data = `${chave}-${dois(d)}`;
        const sit = situacaoDe(data);
        const clica = sit === "festa" || sit === "livre" || sit === "aguardando";
        const dia = el(clica ? "button" : "div", "dia", String(d));
        dia.style.setProperty("--i", d);
        if (data < hoje) dia.classList.add("passou");
        if (data === hoje) dia.classList.add("hoje");
        if (sit === "festa") dia.classList.add("tem");
        else if (sit) dia.classList.add(sit === "aguardando" ? "espera" : sit);
        if (sit) dia.setAttribute("aria-label", `${d} de ${MESES[mes - 1]}: ${porDia.get(data)?.titulo || ROTULO[sit]}`);
        if (clica) {
          dia.type = "button";
          if (sit !== "festa") dia.setAttribute("aria-pressed", String(data === escolhido));
          if (data === escolhido) dia.classList.add("escolhido");
          dia.addEventListener("click", () => (sit === "festa" ? abrirFesta(data) : escolherDia(data)));
        }
        grade.append(dia);
      }
      bloco.append(h, grade);
      calendario.append(bloco);
    });

    if (disponib) {
      const leg = el("ul", "cal-legenda");
      [["tem", "Festa da casa"], ["livre", "Livre"], ["espera", "Aguardando resposta"], ["ocupado", "Ocupado"]].forEach(([c, t]) => {
        const li = el("li");
        li.append(el("i", c), t);
        leg.append(li);
      });
      calendario.append(leg, escolha);
    }
  }

  function escolherDia(data, rolar = false) {
    escolhido = data;
    const sit = situacaoDe(data);
    mesBase = data.slice(0, 7);
    montarCalendario();
    escolha.replaceChildren();
    if (!sit || sit === "festa" || sit === "ocupado") return;
    const ir = el("button", "botao", sit === "livre" ? "Quero essa data " : "Entrar na fila ");
    ir.type = "button";
    ir.append(el("span", "seta", "→"));
    ir.addEventListener("click", () => {
      campoData.value = data;
      atualizarDica();
      $("#contato").scrollIntoView({ behavior: quietos ? "auto" : "smooth", block: "start" });
      setTimeout(() => pedido.elements.nome.focus({ preventScroll: true }), quietos ? 0 : 700);
    });
    escolha.append(
      el("p", "cal-escolha-dia", dataLonga(data)),
      el("p", null, sit === "livre"
        ? "Livre! Manda teu pedido: ele entra na agenda e o Cooler confirma por aqui e no WhatsApp."
        : "Já tem um pedido esperando resposta nesse dia. Se ele não fechar, a vez passa para o próximo da fila, por ordem de chegada."),
      ir
    );
    if (rolar) escolha.scrollIntoView({ behavior: quietos ? "auto" : "smooth", block: "nearest" });
  }

  montarCalendario();
  if (B?.ligado) {
    B.agendaInicial().then((mapa) => {
      if (!mapa) return;
      disponib = mapa;
      montarCalendario();
      ligarDatas();
    });
  }

  const listaProx = $("#proximas");
  futuras.forEach((ev) => {
    const d = inicio(ev);
    const li = el("li", "festa");
    li.id = `festa-${ev.data}`;

    const dia = el("div", "festa-dia");
    dia.append(el("b", null, dois(d.getDate())), el("span", null, MESES[d.getMonth()].slice(0, 3)));

    const info = el("div", "festa-info");
    info.append(
      el("p", "festa-quando", [DIAS[d.getDay()], ev.hora && horaBonita(ev.hora), ev.selo].filter(Boolean).join(" · ")),
      el("h3"),
      el("p", "festa-local", [ev.local, ev.cidade].filter(Boolean).join(" · "))
    );
    // o título cobre o cartão inteiro: clicar em qualquer lugar abre a página da festa
    const abrir = el("a", "festa-abrir", ev.titulo);
    abrir.href = `#festa-${ev.data}`;
    $("h3", info).append(abrir);
    if (ev.detalhe) info.append(el("p", "festa-detalhe", ev.detalhe));

    const lado = el("div", "festa-lado");
    lado.append(el("span", `selo selo-${ev.acesso}`, ev.acesso === "privado" ? "Só convidados" : "Aberto ao público"));
    if (ev.ingressos?.length) {
      const precos = el("div", "festa-precos");
      ev.ingressos.forEach((t) => precos.append(el("span", null, t)));
      lado.append(precos);
    }
    if (vende(ev)) {
      const comprar = el("a", "botao festa-comprar", "Comprar agora ");
      comprar.href = `#festa-${ev.data}`;
      comprar.dataset.foco = "compra";
      comprar.append(el("span", "seta", "→"));
      lado.append(comprar);
    } else {
      const mais = el("a", "festa-link", "Ver detalhes →");
      mais.href = `#festa-${ev.data}`;
      lado.append(mais);
    }
    li.append(dia, info, lado);
    listaProx.append(li);
  });
  $("#sem-datas").hidden = futuras.length > 0;

  /* ---------- página da festa ----------
     Abre por cima do site (é um <dialog>) e tem endereço próprio, #festa-AAAA-MM-DD,
     para compartilhar. Festa aberta com ingresso: escolhe lote e quantidade e o
     "Comprar agora" abre o WhatsApp com a mensagem pronta (por enquanto a venda é por lá). */
  function abrirFesta(data) {
    if (location.hash === `#festa-${data}`) mostrarFesta(porDia.get(data));
    else location.hash = `festa-${data}`;
  }
  const pagina = $("#festa-pagina");
  let pelaNavegacao = false;     // abriu por um link do site (dá para fechar com "voltar")
  let focoPedido = null;

  const lerLote = (texto, ev) => {
    const m = texto.match(/^(.*?)\s*R\$\s*([\d.]+(?:,\d{1,2})?)\s*(.*)$/);
    if (!m) return { texto, nome: texto, preco: null, acabou: false };
    const preco = Number(m[2].replace(/\./g, "").replace(",", "."));
    // "(até 10/12)": depois desse dia o lote some da escolha
    const ate = m[3].match(/até\s*(\d{1,2})\/(\d{1,2})/);
    let acabou = false;
    if (ate) {
      const ano = Number(ev.data.slice(0, 4));
      let limite = `${ano}-${dois(ate[2])}-${dois(ate[1])}`;
      if (limite > ev.data) limite = `${ano - 1}-${dois(ate[2])}-${dois(ate[1])}`;
      acabou = hoje > limite;
    }
    return { texto, nome: m[1] || "Ingresso", preco, resto: m[3].replace(/[()]/g, "").trim(), acabou, naPorta: NA_PORTA.test(m[1]) };
  };
  const real = (v) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

  function mostrarFesta(ev) {
    if (!ev) return;
    const d = inicio(ev);
    const dataCurta = `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
    const onde = [ev.local, ev.cidade].filter(Boolean).join(", ");
    const linkPagina = `${location.origin}${location.pathname}#festa-${ev.data}`;

    const fechar = el("button", "fp-fechar", "×");
    fechar.type = "button";
    fechar.setAttribute("aria-label", "Fechar");
    fechar.addEventListener("click", fecharFesta);
    const topo = el("div", "fp-topo");
    topo.append(el("span", "fp-marca", "Festa do Cooler"), fechar);

    const cabeca = el("header", "fp-cabeca");
    const quando = el("div", "fp-data");
    quando.append(el("b", null, dois(d.getDate())), el("span", null, MESES[d.getMonth()].slice(0, 3)));
    const nome = el("div", "fp-nome");
    if (ev.selo) nome.append(el("p", "fp-selo", ev.selo));
    const titulo = el("h2", null, ev.titulo);
    titulo.id = "fp-titulo";
    nome.append(titulo, el("span", `selo selo-${ev.acesso}`, ev.acesso === "privado" ? "Só convidados" : "Aberto ao público"));
    cabeca.append(quando, nome);

    const fatos = el("dl", "fp-fatos");
    const fato = (rotulo, ...conteudo) => {
      const linha = el("div");
      const dd = el("dd");
      dd.append(...conteudo);
      linha.append(el("dt", null, rotulo), dd);
      fatos.append(linha);
    };
    fato("Quando", `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}${ev.hora ? ` · ${horaBonita(ev.hora)}` : ""}`);
    if (onde && ev.acesso !== "privado") {
      // o público vê só local e cidade; o mapa usa o link ou o endereço exato cadastrado no painel
      const mapa = novaAba(el("a", "fp-mapa", "Ver no mapa ↗"));
      const busca = [ev.local, ev.endereco, ev.cidade].filter(Boolean).join(", ");
      mapa.href = ev.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${busca}, RS`)}`;
      fato("Onde", onde, mapa);
    } else if (onde) fato("Onde", onde);

    const partes = [topo, cabeca, fatos];
    if (ev.detalhe) partes.push(el("p", "fp-detalhe", ev.detalhe));

    const lotes = (ev.ingressos || []).map((t) => lerLote(t, ev));
    if (vende(ev)) partes.push(caixaCompra(ev, lotes, dataCurta));
    else {
      const caixa = el("section", "fp-caixa");
      if (ev.acesso === "privado") {
        // convite é escolha da organização: aqui não tem botão para pedir para entrar
        caixa.append(el("h3", null, "Só convidados"), el("p", null, "Essa festa é fechada. A lista de convidados é feita pela organização, e quem está nela recebe o convite direto."));
        if (lotes.length) {
          caixa.append(el("p", "fp-sub", "Valores para os convidados"));
          const lista = el("ul", "fp-valores");
          lotes.forEach((l) => lista.append(el("li", l.acabou ? "acabou" : null, l.texto)));
          caixa.append(lista);
        }
      } else {
        caixa.append(el("h3", null, "Entrada"), el("p", null, "Os valores e as novidades saem no Instagram do Cooler."));
      }
      partes.push(caixa);
    }

    const links = el("div", "fp-links");
    if (ev.post) {
      const post = novaAba(el("a", "link-seta", "Ver o post no Instagram ↗"));
      post.href = linkPost(ev.post);
      links.append(post);
    }
    const partilha = el("button", "link-seta", navigator.share ? "Compartilhar" : "Copiar link");
    partilha.type = "button";
    partilha.addEventListener("click", async () => {
      if (navigator.share) {
        try { await navigator.share({ title: ev.titulo, text: `${ev.titulo} · ${dataCurta}${ev.cidade ? ` em ${ev.cidade}` : ""}`, url: linkPagina }); } catch {}
        return;
      }
      try { await navigator.clipboard.writeText(linkPagina); partilha.textContent = "Link copiado"; } catch { partilha.textContent = linkPagina; }
    });
    links.append(partilha);
    partes.push(links);

    const corpo = el("div", "fp-corpo");
    corpo.append(...partes);
    pagina.replaceChildren(corpo);
    if (!pagina.open) pagina.showModal();
    pagina.scrollTop = 0;
    const alvo = focoPedido === "compra" && $(".fp-compra", pagina);
    focoPedido = null;
    if (alvo) alvo.scrollIntoView({ block: "nearest", behavior: quietos ? "auto" : "smooth" });
    (alvo ? $("input:checked, .fp-qtd button:last-child", alvo) : fechar)?.focus({ preventScroll: true });
  }

  function caixaCompra(ev, todos, dataCurta) {
    const caixa = el("section", "fp-caixa fp-compra");
    caixa.append(el("h3", null, "Ingressos"));
    const lotes = todos.filter((l) => !l.naPorta);
    const porta = todos.filter((l) => l.naPorta);
    let lote = lotes.find((l) => !l.acabou) || lotes[0];
    let qtd = 1;

    const escolha = el("fieldset", "fp-lotes");
    escolha.append(el("legend", null, "Lote"));
    lotes.forEach((l, i) => {
      const r = el("input");
      Object.assign(r, { type: "radio", name: "fp-lote", value: String(i), checked: l === lote, disabled: l.acabou });
      const rot = el("label", `fp-lote${l.acabou ? " acabou" : ""}`);
      const txt = el("span");
      txt.append(el("strong", null, l.nome), el("small", null, l.acabou ? "Encerrado" : l.resto || ""));
      rot.append(r, txt, el("b", null, l.preco != null ? real(l.preco) : ""));
      r.addEventListener("change", () => { lote = l; atualizar(); });
      escolha.append(rot);
    });

    const menos = el("button", null, "−");
    const mais = el("button", null, "+");
    menos.type = mais.type = "button";
    menos.setAttribute("aria-label", "Menos um ingresso");
    mais.setAttribute("aria-label", "Mais um ingresso");
    const mostrador = el("output", null, "1");
    mostrador.setAttribute("aria-live", "polite");
    const qtdBox = el("div", "fp-qtd");
    qtdBox.append(menos, mostrador, mais);
    menos.addEventListener("click", () => { qtd = Math.max(1, qtd - 1); atualizar(); });
    mais.addEventListener("click", () => { qtd = Math.min(10, qtd + 1); atualizar(); });
    const linhaQtd = el("div", "fp-linha");
    linhaQtd.append(el("span", null, "Quantidade"), qtdBox);

    const total = el("p", "fp-total");
    const comprar = novaAba(el("a", "botao fp-comprar", "Comprar agora "));
    comprar.append(el("span", "seta", "→"));
    const ig = novaAba(el("a", null, "chama no direct ↗"));
    ig.href = `https://ig.me/m/${D.contato.instagram}`;
    const nota = el("p", "fp-nota", "Por enquanto a compra é feita pelo WhatsApp: a mensagem já vai pronta e o pagamento é combinado por lá. Prefere o Instagram? ");
    nota.append(ig);

    function atualizar() {
      mostrador.textContent = String(qtd);
      menos.disabled = qtd <= 1;
      mais.disabled = qtd >= 10;
      const soma = lote?.preco != null ? lote.preco * qtd : null;
      total.replaceChildren(el("span", null, "Total"), el("b", null, soma != null ? real(soma) : "a combinar"));
      const ingressos = `${qtd} ${qtd === 1 ? "ingresso" : "ingressos"}`;
      const qual = lote ? ` (${lote.nome}${lote.preco != null ? `, ${real(lote.preco)}` : ""})` : "";
      const texto = `Oi! Quero comprar ${ingressos}${qual} para a ${ev.titulo}, dia ${dataCurta}${ev.cidade ? ` em ${ev.cidade}` : ""}.${soma != null && qtd > 1 ? ` Total ${real(soma)}.` : ""} Como faço o pagamento?`;
      comprar.href = `https://wa.me/${D.contato.whatsapp}?text=${encodeURIComponent(texto)}`;
    }
    atualizar();
    if (lotes.length > 1) caixa.append(escolha);
    else if (lote) {
      const unico = el("div", "fp-linha");
      unico.append(el("span", null, lote.nome), el("b", null, lote.preco != null ? real(lote.preco) : lote.texto));
      caixa.append(unico);
    }
    porta.forEach((l) => caixa.append(el("p", "fp-porta", `Na hora, na portaria: ${l.preco != null ? real(l.preco) : l.texto}`)));
    caixa.append(linhaQtd, total, comprar, nota);
    return caixa;
  }

  function fecharFesta() {
    if (!pagina.open) return;
    if (pelaNavegacao) { pelaNavegacao = false; history.back(); return; }
    history.replaceState(null, "", location.pathname + location.search);
    pagina.close();
  }
  pagina.addEventListener("cancel", (e) => { e.preventDefault(); fecharFesta(); });
  pagina.addEventListener("click", (e) => { if (e.target === pagina) fecharFesta(); });
  // links "#festa-…" do site (cartão, calendário, próxima festa) guardam o foco pedido
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#festa-"]');
    if (a) focoPedido = a.dataset.foco || null;
  });
  const festaDoEndereco = () => {
    const m = location.hash.match(/^#festa-(\d{4}-\d{2}-\d{2})$/);
    return m ? porDia.get(m[1]) : null;
  };
  addEventListener("hashchange", () => {
    const ev = festaDoEndereco();
    if (ev) { pelaNavegacao = true; mostrarFesta(ev); }
    else if (pagina.open) { pelaNavegacao = false; pagina.close(); }
  });
  // quem chega por um link compartilhado já vê a festa aberta
  if (festaDoEndereco()) requestAnimationFrame(() => mostrarFesta(festaDoEndereco()));

  // "Já rolou": os nomes das festas em letra grande, que acendem quando passam pelo meio da tela
  const listaPass = $("#passadas");
  const anoRecente = passadas.length ? inicio(passadas[0]).getFullYear() : agora.getFullYear();
  const doAno = passadas.filter((ev) => inicio(ev).getFullYear() === anoRecente);
  const conta = $("#rolou-conta");
  const contaNum = el("b", null, String(doAno.length));
  conta.append(contaNum, el("span", null, `${doAno.length === 1 ? "festa" : "festas"} em ${anoRecente}`));

  passadas.forEach((ev) => {
    const d = inicio(ev);
    const li = el("li");
    const item = ev.post ? novaAba(el("a", "rolou-item")) : el("div", "rolou-item");
    if (ev.post) {
      item.href = linkPost(ev.post);
      item.dataset.cursor = "Ver post";
    }
    const quando = el("time", "rolou-data", `${dois(d.getDate())}.${dois(d.getMonth() + 1)}`);
    quando.dateTime = ev.data;
    if (d.getFullYear() !== anoRecente) quando.append(el("small", null, `.${String(d.getFullYear()).slice(2)}`));
    item.append(
      quando,
      el("strong", "rolou-nome", ev.titulo),
      el("span", "rolou-onde", [ev.local, ev.cidade].filter(Boolean).join(" · "))
    );
    if (ev.post) item.append(el("span", "rolou-seta", "↗"));
    li.append(item);
    listaPass.append(li);
  });
  if (!passadas.length) $("#rolou").hidden = true;

  // só as 5 mais recentes aparecem; o resto abre no botão
  const VISIVEIS = 5;
  const extras = [...listaPass.children].slice(VISIVEIS);
  const botaoMais = $("#rolou-mais");
  if (extras.length) {
    let aberto = false;
    const rotular = () => {
      botaoMais.replaceChildren(
        aberto ? "Mostrar só as recentes " : `Ver todas as ${passadas.length} `,
        el("span", "seta", aberto ? "↑" : "↓")
      );
      botaoMais.setAttribute("aria-expanded", String(aberto));
    };
    extras.forEach((li) => { li.hidden = true; li.classList.add("extra"); });
    botaoMais.hidden = false;
    rotular();
    botaoMais.addEventListener("click", () => {
      aberto = !aberto;
      extras.forEach((li, k) => {
        li.hidden = !aberto;
        li.style.setProperty("--k", k);
      });
      rotular();
      if (!aberto) listaPass.scrollIntoView({ behavior: quietos ? "auto" : "smooth", block: "start" });
      dispatchEvent(new Event("scroll"));
    });
  }

  // o número conta de zero até o total quando aparece
  if (!quietos && doAno.length > 1) {
    contaNum.textContent = "0";
    new IntersectionObserver((es, o) => {
      if (!es[0].isIntersecting) return;
      o.disconnect();
      const t0 = performance.now();
      const dur = 1400;
      const passo = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        contaNum.textContent = String(Math.round(doAno.length * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    }, { threshold: 0.6 }).observe(conta);
  }

  // luz de 0 a 1 conforme a linha se aproxima do meio da tela
  const linhasPass = $$("li", listaPass);
  if (quietos) {
    linhasPass.forEach((li) => li.style.setProperty("--luz", 1));
  } else {
    let pedido = 0;
    let rolouNaTela = false;
    const estreita = matchMedia("(max-width: 720px)");
    const acenderLinhas = () => {
      pedido = 0;
      const meio = innerHeight * 0.5;
      const alcance = innerHeight * 0.32;
      linhasPass.forEach((li) => {
        const r = li.getBoundingClientRect();
        const dist = Math.abs(r.top + r.height / 2 - meio);
        let luz = Math.max(0, Math.min(1, 1 - (dist - r.height * 0.4) / alcance));
        li.style.setProperty("--luz", luz.toFixed(3));
      });
    };
    // no celular a lista fica toda acesa e não recalcula nada a cada quadro de rolagem
    const pedirLuz = () => {
      if (estreita.matches) {
        if (linhasPass[0]?.style.getPropertyValue("--luz") !== "1") linhasPass.forEach((li) => li.style.setProperty("--luz", 1));
        return;
      }
      if (rolouNaTela && !pedido) pedido = requestAnimationFrame(acenderLinhas);
    };
    new IntersectionObserver((es) => {
      rolouNaTela = es[0].isIntersecting;
      pedirLuz();
    }).observe(listaPass);
    addEventListener("scroll", pedirLuz, { passive: true });
    addEventListener("resize", pedirLuz, { passive: true });
    if (estreita.matches) pedirLuz(); else acenderLinhas();
  }

  /* ---------- próxima festa + contagem ---------- */
  const prox = futuras.find((e) => inicio(e) > agora) || futuras[0];
  if (prox) {
    const cartao = $("#proxima");
    const d = inicio(prox);
    cartao.hidden = false;
    cartao.href = `#festa-${prox.data}`;
    $(".proxima-titulo", cartao).textContent = prox.titulo;
    $(".proxima-onde", cartao).textContent =
      `${dois(d.getDate())}/${dois(d.getMonth() + 1)} · ${[prox.local, prox.cidade].filter(Boolean).join(", ")}`;
    const campos = {};
    $$("[data-c]", cartao).forEach((b) => (campos[b.dataset.c] = b));
    const tique = () => {
      const s = Math.max(0, Math.floor((d - Date.now()) / 1000));
      const v = { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
      for (const k in v) {
        const t = dois(v[k]);
        if (campos[k].textContent === t) continue;
        campos[k].textContent = t;
        campos[k].classList.remove("vira");
        void campos[k].offsetWidth;
        campos[k].classList.add("vira");
      }
    };
    tique();
    setInterval(tique, 1000);
  }

  /* ---------- tipos de evento ---------- */
  // cada tipo é um palco; o da vez abre, acende as luzes e, sozinho, passa para o próximo a cada 16 batidas
  const palcos = $("#tipos");
  const campoTipo = $("#campo-tipo");
  campoTipo.append(new Option("Escolha…", ""));
  const BATIDA = 60 / 126;
  const VEZ = BATIDA * 16; // segundos em cada palco
  palcos.style.setProperty("--batida", `${BATIDA}s`);
  palcos.style.setProperty("--vez", `${VEZ}s`);
  // cada tema tem um ícone de traço e um efeito próprio (quantas peças e se ficam espalhadas ou em fila)
  const TEMAS = {
    casamento: { pecas: 16, ic: '<circle cx="9" cy="14" r="5.5"/><circle cx="15" cy="14" r="5.5"/><path d="M10 4.5 12 2.5l2 2-2 2.2z"/>' },
    quinze: { pecas: 18, ic: '<path d="M3.5 17 5 8l4.2 4.3L12 5l2.8 7.3L19 8l1.5 9z"/><path d="M4 20h16"/>' },
    infantil: { pecas: 9, ic: '<ellipse cx="12" cy="9" rx="5.5" ry="6.5"/><path d="M12 15.5l-1 1.5h2zM12 17c-.8 1.6.8 2.6 0 4.5"/>' },
    after: { pecas: 8, ic: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13.5" width="4" height="6.5" rx="1.2"/><rect x="17" y="13.5" width="4" height="6.5" rx="1.2"/>' },
    show: { pecas: 14, fila: true, ic: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4.5M8.5 21.5h7"/>' },
    niver: { pecas: 26, ic: '<path d="M4 20.5h16M5 20.5v-6h14v6M7 14.5v-3h10v3M12 11.5V8.5"/><path d="M12 4.2c1 1 1 2.2 0 2.9-1-.7-1-1.9 0-2.9z"/>' },
  };
  const sorte = (a, b) => a + Math.random() * (b - a);
  const abas = D.tipos.map((t, i) => {
    const tema = TEMAS[t.tema] ? t.tema : "after";
    const li = el("li", "pt");
    li.dataset.tema = tema;
    li.style.setProperty("--k", i);
    const luzes = el("div", "pt-luzes");
    luzes.setAttribute("aria-hidden", "true");
    for (let k = 0; k < 3; k++) luzes.append(el("i"));
    // peças do efeito (pétalas, brilhos, balões, lasers, equalizador, confete)
    const fx = el("div", "pt-fx");
    fx.setAttribute("aria-hidden", "true");
    const { pecas, fila } = TEMAS[tema];
    for (let k = 0; k < pecas; k++) {
      const p = el("i");
      p.style.setProperty("--x", `${fila ? (k + 0.5) * (100 / pecas) : sorte(0, 100)}%`);
      p.style.setProperty("--y", `${sorte(5, 85)}%`);
      p.style.setProperty("--s", sorte(0.6, 1.4).toFixed(2));
      p.style.setProperty("--d", `${-sorte(0, 9).toFixed(2)}s`);
      p.style.setProperty("--v", sorte(-1, 1).toFixed(2));
      p.style.setProperty("--b", Math.floor(sorte(0, 4)));
      fx.append(p);
    }
    const icone = () => {
      const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      s.setAttribute("viewBox", "0 0 24 24");
      s.setAttribute("aria-hidden", "true");
      s.classList.add("pt-ic");
      s.innerHTML = TEMAS[tema].ic;
      return s;
    };
    const aba = el("button", "pt-aba");
    aba.type = "button";
    aba.id = `pt-aba-${i}`;
    aba.setAttribute("aria-controls", `pt-corpo-${i}`);
    const topo = el("span", "pt-topo");
    topo.append(el("span", "pt-n", dois(i + 1)), icone());
    aba.append(topo, el("span", "pt-nome", t.titulo));
    const corpo = el("div", "pt-corpo");
    corpo.id = `pt-corpo-${i}`;
    corpo.setAttribute("role", "region");
    corpo.setAttribute("aria-labelledby", aba.id);
    const pedir = el("a", "link-seta", "Quero orçar ");
    pedir.href = "#contato";
    pedir.append(el("span", "seta", "→"));
    pedir.addEventListener("click", () => { campoTipo.value = t.titulo; });
    corpo.append(el("span", "pt-n", `${dois(i + 1)} / ${dois(D.tipos.length)}`), el("h3", null, t.titulo), el("p", null, t.texto), pedir);
    const grande = icone();
    grande.classList.add("pt-ic-grande");
    li.append(luzes, fx, grande, aba, corpo, el("i", "pt-tempo"));
    palcos.append(li);
    campoTipo.append(new Option(t.titulo, t.titulo));
    return { li, aba, corpo };
  });
  campoTipo.append(new Option("Outro", "Outro"));

  let palcoAtual = -1;
  let vezTimer = 0;
  // no celular os palcos viram um carrossel de arrastar: nada cresce nem empurra a página
  const palcoCelular = matchMedia("(max-width: 720px)");
  let palcoNaTela = false;
  let palcoParado = false; // mouse em cima ou foco dentro: não troca sozinho
  const agendarVez = () => {
    clearTimeout(vezTimer);
    if (quietos || !palcoNaTela || palcoParado || palcoCelular.matches) return;
    vezTimer = setTimeout(() => abrirPalco(palcoAtual + 1), VEZ * 1000);
  };
  function abrirPalco(i) {
    i = (i + abas.length) % abas.length;
    if (i !== palcoAtual) {
      palcoAtual = i;
      abas.forEach((p, k) => {
        const ativo = k === i;
        p.li.classList.toggle("ativo", ativo);
        p.aba.setAttribute("aria-expanded", String(ativo));
        p.corpo.inert = !ativo && !palcoCelular.matches;
        pontos[k]?.setAttribute("aria-current", String(ativo));
      });
    }
    // reinicia a barrinha de tempo do palco aberto
    const barra = abas[i].li.querySelector(".pt-tempo");
    barra.style.animation = "none";
    void barra.offsetWidth;
    barra.style.animation = "";
    agendarVez();
  }
  abas.forEach(({ li, aba }, i) => {
    aba.addEventListener("click", () => abrirPalco(i));
    // no mouse, passar por cima já abre (com um respiro para não piscar ao atravessar)
    let espera = 0;
    li.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      espera = setTimeout(() => abrirPalco(i), 140);
    });
    li.addEventListener("pointerleave", () => clearTimeout(espera));
  });
  palcos.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { palcoParado = true; palcos.classList.add("parado"); agendarVez(); } });
  palcos.addEventListener("pointerleave", () => { palcoParado = false; palcos.classList.remove("parado"); agendarVez(); });
  palcos.addEventListener("focusin", () => { palcoParado = true; palcos.classList.add("parado"); agendarVez(); });
  palcos.addEventListener("focusout", (e) => {
    if (palcos.contains(e.relatedTarget)) return;
    palcoParado = false;
    palcos.classList.remove("parado");
    agendarVez();
  });
  palcos.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (!e.target.classList.contains("pt-aba")) return;
    e.preventDefault();
    const n = palcoAtual + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1);
    abrirPalco(n);
    abas[palcoAtual].aba.focus();
  });
  // pontinhos embaixo do carrossel (só aparecem no celular)
  const trilho = el("div", "palcos-pontos");
  const pontos = abas.map(({ li }, i) => {
    const b = el("button");
    b.type = "button";
    b.setAttribute("aria-label", `Ver ${D.tipos[i].titulo}`);
    b.style.setProperty("--c", getComputedStyle(li).getPropertyValue("--c1"));
    b.addEventListener("click", () => palcos.scrollTo({ left: li.offsetLeft - palcos.offsetLeft - parseFloat(getComputedStyle(palcos).paddingLeft), behavior: quietos ? "auto" : "smooth" }));
    trilho.append(b);
    return b;
  });
  palcos.after(trilho);
  // o palco que está mais à vista no carrossel é o "aberto" (liga as luzes e os efeitos)
  const obsCarrossel = new IntersectionObserver((es) => {
    if (!palcoCelular.matches) return;
    es.forEach((e) => { if (e.isIntersecting) abrirPalco(abas.findIndex((a) => a.li === e.target)); });
  }, { root: palcos, threshold: 0.6 });
  abas.forEach(({ li }) => obsCarrossel.observe(li));
  palcoCelular.addEventListener("change", () => {
    abas.forEach((p, k) => { p.corpo.inert = k !== palcoAtual && !palcoCelular.matches; });
    agendarVez();
  });

  abrirPalco(0);
  new IntersectionObserver((es) => {
    palcoNaTela = es[0].isIntersecting;
    palcos.classList.toggle("na-tela", palcoNaTela);
    agendarVez();
  }, { threshold: 0.35 }).observe(palcos);

  /* ---------- galeria: um carrossel em loop por edição ---------- */
  // a foto da vez fica no centro; as vizinhas aparecem dos dois lados e, no fim, a fita dá a volta
  const edicoes = $("#edicoes");
  const fita = $("#fita");
  const palco = $("#palco");
  const ant = $("#fita-ant");
  const prx = $("#fita-prox");
  const creditoDe = (album, f) => (f.credito !== undefined ? f.credito : album.credito) || "";
  const ESCALA = [1, 0.8, 0.66];
  const OPACO = [1, 0.4, 0];
  let albumAtual = null;
  let fotoAtual = 0;
  let deslize = 0; // quanto a fita está sendo arrastada, em px

  // posição de cada foto em relação à da vez: 0 no centro, -1 à esquerda, 1 à direita...
  const relativa = (i, n) => {
    let d = (((i - fotoAtual) % n) + n) % n;
    if (d > Math.floor(n / 2)) d -= n;
    return d;
  };

  function dispor(animar = true) {
    const itens = [...fita.children];
    const n = itens.length;
    if (!n) return;
    const W = fita.clientWidth;
    const H = fita.clientHeight;
    const maxW = W * (W < 720 ? 0.74 : 0.5);
    const vao = Math.max(14, W * 0.022);
    const larg = itens.map((li) => {
      const p = +li.dataset.p || 1;
      const w = Math.min(H * p, maxW);
      li.style.width = `${w}px`;
      li.style.height = `${w / p}px`;
      return w;
    });
    const pos = itens.map((_, i) => relativa(i, n));
    const naPosicao = (k) => larg[pos.indexOf(k)] ?? larg[0];

    itens.forEach((li, i) => {
      const d = pos[i];
      const a = Math.abs(d);
      const s = ESCALA[Math.min(a, 2)];
      // distância até o centro: metade da foto do meio + as fotos no caminho + metade desta
      let x = 0;
      if (a) {
        x = naPosicao(0) / 2;
        for (let k = 1; k < a; k++) x += vao + naPosicao(Math.sign(d) * k) * ESCALA[Math.min(k, 2)];
        x = Math.sign(d) * (x + vao + (larg[i] * s) / 2);
      }
      // a foto que dá a volta (de um lado para o outro) troca de lugar sem atravessar a tela
      const salto = li._d !== undefined && Math.abs(li._d - d) > 1;
      li._d = d;
      li.style.transition = !animar || salto || quietos ? "none" : "";
      li.style.transform = `translate(calc(-50% + ${(x + deslize).toFixed(1)}px), -50%) scale(${s})`;
      li.style.opacity = OPACO[Math.min(a, 2)];
      li.style.zIndex = String(10 - a);
      li.classList.toggle("atual", d === 0);
      li.setAttribute("aria-hidden", String(a > 1));
      li.firstChild.tabIndex = a > 1 ? -1 : 0;
    });

    ant.disabled = prx.disabled = n < 2;
    palco.style.setProperty("--tam", (1 / n).toFixed(4));
    palco.style.setProperty("--pos", (n > 1 ? fotoAtual / (n - 1) : 0).toFixed(4));
    $("#ed-contador").textContent = `${dois(fotoAtual + 1)} / ${dois(n)}`;
  }
  const irPara = (i) => {
    const n = fita.childElementCount;
    if (!n) return;
    fotoAtual = ((i % n) + n) % n;
    dispor();
  };

  function montarFita(album, animar) {
    albumAtual = album;
    fotoAtual = 0;
    const creditos = [...new Set(album.fotos.map((f) => creditoDe(album, f)).filter(Boolean))];
    const todas = album.fotos.every((f) => creditoDe(album, f));
    const assinatura = creditos.length ? `Fotos: ${creditos.join(", ")}${todas ? "" : " e acervo do Cooler"}` : "";
    $("#ed-titulo").textContent = album.titulo;
    $("#ed-meta").textContent = [album.quando, album.onde, assinatura].filter(Boolean).join(" · ");

    fita.replaceChildren();
    album.fotos.forEach((f, i) => {
      const li = el("li", animar ? "entra" : null);
      li.dataset.p = f.proporcao || 1;
      li.style.setProperty("--i", Math.min(Math.abs(relativa(i, album.fotos.length)), 3));
      const b = el("button");
      b.type = "button";
      b.setAttribute("aria-label", `Foto ${i + 1} de ${album.fotos.length}: ${album.titulo}`);
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      img.addEventListener("load", () => {
        if (!f.proporcao && img.naturalHeight) {
          f.proporcao = +(img.naturalWidth / img.naturalHeight).toFixed(3);
          li.dataset.p = f.proporcao;
          dispor(false);
        }
      });
      img.src = f.foto;
      b.append(img);
      // foto do lado vem para o centro; a do centro abre ampliada
      b.addEventListener("click", () => (i === fotoAtual ? abrirVisor(album, i) : irPara(i)));
      li.append(b);
      fita.append(li);
    });
    dispor(false);
  }

  D.galeria.forEach((album, i) => {
    const b = el("button", "edicao");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(i === 0));
    b.setAttribute("aria-controls", "palco");
    const num = (album.quando.match(/^(\d+ª)/) || [])[1] || String(i + 1);
    b.append(el("b", null, num), el("span", null, album.titulo));
    b.addEventListener("click", () => {
      if (albumAtual === album) return;
      $$(".edicao", edicoes).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      b.scrollIntoView({ behavior: quietos ? "auto" : "smooth", block: "nearest", inline: "center" });
      if (quietos) return montarFita(album, false);
      fita.classList.add("saindo");
      setTimeout(() => {
        fita.classList.remove("saindo");
        montarFita(album, true);
      }, 280);
    });
    edicoes.append(b);
  });
  // setas do teclado entre as edições
  edicoes.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const abas = $$(".edicao", edicoes);
    const i = abas.indexOf(document.activeElement);
    if (i < 0) return;
    const alvo = abas[(i + (e.key === "ArrowRight" ? 1 : -1) + abas.length) % abas.length];
    alvo.focus();
    alvo.click();
  });

  montarFita(D.galeria[0], !quietos);
  // as fotos da primeira edição só entram quando o palco chega na tela
  palco.classList.add("espera");
  new IntersectionObserver((es, o) => {
    if (es[0].isIntersecting) {
      palco.classList.remove("espera");
      o.disconnect();
    }
  }, { threshold: 0.2 }).observe(palco);

  ant.addEventListener("click", () => irPara(fotoAtual - 1));
  prx.addEventListener("click", () => irPara(fotoAtual + 1));
  fita.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") irPara(fotoAtual - 1);
    if (e.key === "ArrowRight") irPara(fotoAtual + 1);
  });
  new ResizeObserver(() => dispor(false)).observe(fita);

  // arrastar (mouse ou dedo): a fita acompanha e, ao soltar, passa para a vizinha
  let arraste = null;
  fita.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    arraste = { x: e.clientX, y: e.clientY, moveu: false, ultimoX: e.clientX, vel: 0, t: performance.now() };
    cursor?.classList.add("apertado");
  });
  fita.addEventListener("pointermove", (e) => {
    if (!arraste) return;
    const dx = e.clientX - arraste.x;
    if (!arraste.moveu) {
      // no toque, movimento mais vertical que horizontal é rolagem da página
      if (Math.abs(e.clientY - arraste.y) > Math.abs(dx) && Math.abs(e.clientY - arraste.y) > 8) return soltar();
      if (Math.abs(dx) < 6) return;
      arraste.moveu = true;
      fita.setPointerCapture(e.pointerId);
      fita.classList.add("arrastando");
    }
    const t = performance.now();
    arraste.vel = (e.clientX - arraste.ultimoX) / Math.max(1, t - arraste.t);
    arraste.ultimoX = e.clientX;
    arraste.t = t;
    deslize = dx;
    dispor(false);
  });
  function soltar() {
    if (!arraste) return;
    cursor?.classList.remove("apertado");
    fita.classList.remove("arrastando");
    if (arraste.moveu) {
      // depois de arrastar, o clique que vem em seguida não abre a foto
      fita.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true });
      const limite = Math.min(90, fita.clientWidth * 0.08);
      const passo = deslize < -limite || arraste.vel < -0.45 ? 1 : deslize > limite || arraste.vel > 0.45 ? -1 : 0;
      deslize = 0;
      fotoAtual = (((fotoAtual + passo) % fita.childElementCount) + fita.childElementCount) % fita.childElementCount;
      dispor(true);
    }
    arraste = null;
  }
  fita.addEventListener("pointerup", soltar);
  fita.addEventListener("pointercancel", soltar);

  // cursor "Arraste" que segue o mouse em cima da fita
  const cursor = mouse && !quietos ? $("#cursor") : null;
  if (cursor) {
    raiz.classList.add("com-cursor");
    let alvoX = 0, alvoY = 0, x = 0, y = 0, rodando = false;
    const seguir = () => {
      x += (alvoX - x) * 0.22;
      y += (alvoY - y) * 0.22;
      cursor.style.translate = `${x}px ${y}px`;
      if (Math.abs(alvoX - x) + Math.abs(alvoY - y) > 0.3) requestAnimationFrame(seguir);
      else rodando = false;
    };
    const cursorTexto = $("#cursor-texto");
    // o mesmo círculo serve para a fita ("Arraste") e para os links do "Já rolou" ("Ver post")
    const seguirEm = (alvo, texto) => {
      alvo.addEventListener("pointerenter", (e) => {
        // em tela estreita (ou janela pequena) o círculo cobriria o texto
        if (e.pointerType !== "mouse" || (alvo !== fita && innerWidth <= 960)) return;
        if (!cursor.classList.contains("ligado")) {
          x = alvoX = e.clientX;
          y = alvoY = e.clientY;
          cursor.style.translate = `${x}px ${y}px`;
        }
        cursorTexto.textContent = texto;
        cursor.classList.add("ligado");
      });
      alvo.addEventListener("pointermove", (e) => {
        alvoX = e.clientX;
        alvoY = e.clientY;
        if (!rodando) {
          rodando = true;
          requestAnimationFrame(seguir);
        }
      }, { passive: true });
      alvo.addEventListener("pointerleave", () => cursor.classList.remove("ligado", "apertado"));
    };
    seguirEm(fita, "Arraste");
    $$("[data-cursor]").forEach((a) => seguirEm(a, a.dataset.cursor));
  }

  /* ---------- visor de fotos ---------- */
  const visor = $("#visor");
  const visorFoto = $("#visor-foto");
  let fila = null;
  let atual = 0;
  function mostrar(i, dir = 0) {
    const n = fila.fotos.length;
    atual = (i + n) % n;
    const foto = fila.fotos[atual];
    const credito = creditoDe(fila, foto);
    $("#visor-titulo").textContent = fila.titulo;
    $("#visor-credito").textContent = [fila.quando, credito && `Foto: ${credito}`].filter(Boolean).join(" · ");
    $("#visor-contador").textContent = `${dois(atual + 1)} / ${dois(n)}`;
    $("#visor-link").href = linkPost(foto.post);
    visorFoto.alt = `${fila.titulo}, foto ${atual + 1} de ${n}`;
    visorFoto.src = foto.foto;
    visorFoto.style.setProperty("--dir", dir);
    visorFoto.classList.remove("troca");
    void visorFoto.offsetWidth;
    visorFoto.classList.add("troca");
  }
  function abrirVisor(album, i) {
    fila = album;
    mostrar(i);
    cursor?.classList.remove("ligado", "apertado");
    visor.showModal();
  }
  $("#visor-ant").addEventListener("click", () => mostrar(atual - 1, -1));
  $("#visor-prox").addEventListener("click", () => mostrar(atual + 1, 1));
  $("#visor-fechar").addEventListener("click", () => visor.close());
  visor.addEventListener("click", (e) => {
    if (e.target === visor || e.target.classList.contains("visor-corpo")) visor.close();
  });
  visor.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") mostrar(atual - 1, -1);
    if (e.key === "ArrowRight") mostrar(atual + 1, 1);
  });
  let toqueX = null;
  visor.addEventListener("touchstart", (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
  visor.addEventListener("touchend", (e) => {
    if (toqueX == null) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    toqueX = null;
    if (Math.abs(dx) > 48) mostrar(atual + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  });
  visor.addEventListener("close", () => visorFoto.removeAttribute("src"));

  /* ---------- playlist ---------- */
  $("#abrir-spotify").href = `https://open.spotify.com/playlist/${D.playlist}`;
  const player = $("#player");
  const som = $("#som");
  const estadoTexto = $("#som-estado-texto");
  const pedeTexto = () => (matchMedia("(max-width: 960px)").matches ? "Dá o play no player aqui embaixo" : "Dá o play no player ao lado");
  estadoTexto.textContent = pedeTexto();
  let tocando = false;
  const marcarTocando = (sim) => {
    if (sim === tocando) return;
    tocando = sim;
    som.classList.toggle("tocando", sim);
    estadoTexto.textContent = sim ? "Tocando agora" : pedeTexto();
  };
  // player comum, caso a API do Spotify não carregue (aí a seção só não sabe se está tocando)
  const iframeSimples = () => {
    if (player.querySelector("iframe")) return;
    const f = document.createElement("iframe");
    f.src = `https://open.spotify.com/embed/playlist/${D.playlist}?utm_source=generator&theme=0`;
    f.title = "Playlist do Cooler no Spotify";
    f.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    player.append(f);
  };
  new IntersectionObserver((es, obs) => {
    if (!es.some((e) => e.isIntersecting)) return;
    obs.disconnect();
    // a API de embed do Spotify avisa quando a música toca ou pausa
    const alvo = el("div");
    player.append(alvo);
    const reserva = setTimeout(() => { alvo.remove(); iframeSimples(); }, 8000);
    window.onSpotifyIframeApiReady = (API) => {
      if (!alvo.isConnected) return;
      clearTimeout(reserva);
      API.createController(alvo, { uri: `spotify:playlist:${D.playlist}`, width: "100%", height: "452" }, (ctl) => {
        const f = player.querySelector("iframe");
        if (f) f.title = "Playlist do Cooler no Spotify";
        ctl.addListener("playback_update", (e) => marcarTocando(!e.data.isPaused && !e.data.isBuffering));
      });
    };
    const s = document.createElement("script");
    s.src = "https://open.spotify.com/embed/iframe-api/v1";
    s.async = true;
    s.onerror = () => { clearTimeout(reserva); alvo.remove(); iframeSimples(); };
    document.head.append(s);
  }, { rootMargin: "600px" }).observe(player);

  // equalizador: barras no tempo de 126 bpm; mais altas quando a música está tocando
  const onda = $("#som-onda");
  const ctxOnda = onda.getContext("2d");
  const luzesTempo = $$("#som-tempo i");
  const BAT_MS = (60 / 126) * 1000;
  let ondaW = 0, ondaH = 0, dprOnda = 1, gradOnda = null, energia = 0.4, ondaNaTela = false, ondaRodando = false, batidaAntes = -1;
  const medirOnda = () => {
    dprOnda = Math.min(devicePixelRatio || 1, 2);
    ondaW = onda.clientWidth;
    ondaH = onda.clientHeight;
    onda.width = Math.round(ondaW * dprOnda);
    onda.height = Math.round(ondaH * dprOnda);
    gradOnda = ctxOnda.createLinearGradient(0, 0, onda.width, 0);
    gradOnda.addColorStop(0, "#d4ff3a");
    gradOnda.addColorStop(0.55, "#8fa8ff");
    gradOnda.addColorStop(1, "#2a3bff");
  };
  const desenharOnda = (t) => {
    if (!ondaW) return;
    const fase = (t / BAT_MS) % 1;
    const batida = Math.floor(t / BAT_MS);
    if (batida !== batidaAntes) {
      batidaAntes = batida;
      luzesTempo.forEach((l, k) => l.classList.toggle("aceso", k === batida % 4));
    }
    energia += ((tocando ? 1 : 0.62) - energia) * 0.05;
    const bumbo = Math.exp(-fase * 5.5);
    const chimbal = Math.exp(-((fase + 0.5) % 1) * 9) * 0.5;
    const larg = 5 * dprOnda;
    const vao = 4 * dprOnda;
    const n = Math.floor((onda.width + vao) / (larg + vao));
    const meio = onda.height / 2;
    ctxOnda.clearRect(0, 0, onda.width, onda.height);
    ctxOnda.fillStyle = gradOnda;
    const s = t / 1000;
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1);
      const ruido = 0.5 + 0.25 * Math.sin(u * 23 + s * 2.1) + 0.25 * Math.sin(u * 9.7 - s * 3.3 + Math.sin(u * 4 + s));
      const graves = bumbo * Math.pow(1 - u, 1.4) * 0.75;
      const agudos = chimbal * Math.pow(u, 1.6) * 0.8;
      const v = Math.min(1, 0.16 + ruido * 0.55 + graves + agudos) * energia;
      const h = Math.max(2 * dprOnda, v * onda.height * 0.96);
      ctxOnda.globalAlpha = 0.35 + v * 0.65;
      ctxOnda.fillRect(i * (larg + vao), meio - h / 2, larg, h);
    }
    ctxOnda.globalAlpha = 1;
  };
  const lacoOnda = (t) => {
    if (!ondaNaTela || document.hidden) { ondaRodando = false; return; }
    desenharOnda(t);
    requestAnimationFrame(lacoOnda);
  };
  const ligarOnda = () => {
    if (quietos) return desenharOnda(BAT_MS * 0.3);
    if (ondaRodando || !ondaNaTela || document.hidden) return;
    ondaRodando = true;
    requestAnimationFrame(lacoOnda);
  };
  new ResizeObserver(() => { medirOnda(); if (quietos || !ondaRodando) desenharOnda(performance.now()); }).observe(onda);
  new IntersectionObserver((es) => { ondaNaTela = es[0].isIntersecting; ligarOnda(); }).observe(som);
  document.addEventListener("visibilitychange", ligarOnda);

  /* ---------- contato ---------- */
  const zap = `https://wa.me/${D.contato.whatsapp}`;
  const linkZap = $("#link-zap");
  linkZap.href = zap;
  linkZap.textContent = D.contato.telefone;
  $("#regiao").textContent = D.contato.regiao;
  $("#ano").textContent = new Date().getFullYear();

  /* Pedido de orçamento.
     Com data escolhida e banco ligado, o pedido entra na fila da agenda e depois o visitante
     avisa no WhatsApp (com o link para a dona responder). Sem data, ou sem banco, vai direto
     para o WhatsApp, como sempre foi. */
  const pedido = $("#pedido");
  const campoData = $("#campo-data");
  const dica = $("#pedido-dica");
  const erro = $("#pedido-erro");
  const enviar = $("#pedido-enviar");
  const pronto = $("#pedido-ok");
  const comFila = () => Boolean(disponib && campoData.value);
  const dataBR = (data) => data.split("-").reverse().join("/");

  function rotularEnvio() {
    enviar.firstChild.textContent = comFila() ? "Enviar pedido da data " : "Chamar no WhatsApp ";
  }

  function atualizarDica() {
    rotularEnvio();
    const data = campoData.value;
    const sit = data && disponib ? situacaoDe(data) : null;
    dica.hidden = !sit;
    dica.className = "pedido-dica";
    if (!sit) return;
    dica.classList.add(`dica-${sit}`);
    dica.textContent = {
      livre: "✓ Data livre na agenda.",
      aguardando: "Já tem um pedido esperando resposta nesse dia: o teu entra na fila, por ordem de chegada.",
      ocupado: "Essa data já está fechada. Escolhe outra ou chama no WhatsApp para ver alternativas.",
      festa: `Nesse dia tem festa da casa: ${porDia.get(data)?.titulo || "data fechada"}.`,
    }[sit];
    if (data !== escolhido && (sit === "livre" || sit === "aguardando")) escolherDia(data);
  }

  // datas só ganham limite e aviso quando a agenda do banco chegou
  function ligarDatas() {
    campoData.min = amanha;
    campoData.max = ultimoDia;
    atualizarDica();
  }
  campoData.addEventListener("change", atualizarDica);
  rotularEnvio();

  const mostrarErro = (texto, campo) => {
    erro.textContent = texto;
    erro.hidden = false;
    campo?.focus();
  };

  const linhasDoPedido = (f, cabeca) => {
    const linhas = [cabeca, `Nome: ${f.nome}`, `Evento: ${f.tipo}`];
    if (f.data) linhas.push(`Data: ${dataBR(f.data)}`);
    if (f.local) linhas.push(`Local: ${f.local}`);
    if (f.detalhes) linhas.push(`Detalhes: ${f.detalhes}`);
    return linhas;
  };

  pedido.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (pedido.classList.contains("enviando")) return;
    const fd = new FormData(pedido);
    const f = {
      nome: (fd.get("nome") || "").trim(),
      whatsapp: (fd.get("whatsapp") || "").trim(),
      tipo: fd.get("tipo"),
      data: fd.get("data"),
      local: (fd.get("local") || "").trim(),
      detalhes: (fd.get("detalhes") || "").trim(),
    };
    if (!f.nome) return mostrarErro("Preenche teu nome para continuar.", pedido.elements.nome);
    if (!f.tipo) return mostrarErro("Escolhe o tipo de evento para continuar.", campoTipo);

    if (!comFila()) {
      erro.hidden = true;
      window.open(`${zap}?text=${encodeURIComponent(linhasDoPedido(f, "Oi, Cooler! Quero um orçamento 🎧").join("\n"))}`, "_blank", "noopener");
      return;
    }

    if (f.whatsapp.replace(/\D/g, "").length < 10) return mostrarErro("Coloca teu WhatsApp com DDD: é por ele que a resposta chega.", pedido.elements.whatsapp);
    const sit = situacaoDe(f.data);
    if (sit === "ocupado" || sit === "festa") return mostrarErro("Essa data já está fechada. Escolhe outra no calendário.", campoData);

    erro.hidden = true;
    pedido.classList.add("enviando");
    enviar.disabled = true;
    try {
      const [r] = await B.rpc("pedir_data", {
        p_site: B.site, p_dia: f.data, p_nome: f.nome, p_whatsapp: f.whatsapp,
        p_tipo: f.tipo, p_cidade: f.local || null, p_mensagem: f.detalhes || null,
      });
      mostrarPronto(f, r);
    } catch (falha) {
      mostrarErro(falha.message);
      if (falha.codigo === "data_ocupada") {
        disponib.set(f.data, { dia: f.data, situacao: "ocupado" });
        montarCalendario();
      }
    } finally {
      pedido.classList.remove("enviando");
      enviar.disabled = false;
    }
  });

  function mostrarPronto(f, r) {
    const linkPainel = new URL(`admin/?p=${r.codigo}`, document.baseURI).href;
    const linkMeu = new URL(`pedido.html?c=${r.codigo}`, document.baseURI).href;
    try { localStorage.setItem("cooler-meu-pedido", r.codigo); } catch {}
    const prazo = r.vez_fim ? new Date(r.vez_fim) : null;
    const quando = prazo && `${DIAS[prazo.getDay()]}, ${dois(prazo.getDate())}/${dois(prazo.getMonth() + 1)} às ${dois(prazo.getHours())}h${dois(prazo.getMinutes())}`;

    const msg = linhasDoPedido(f, "Oi, Cooler! Acabei de pedir uma data pela agenda do site 🎧");
    msg.push("", `Ver e responder o pedido: ${linkPainel}`);
    const avisar = novaAba(el("a", "botao", "Avisar o Cooler no WhatsApp "));
    avisar.href = `${zap}?text=${encodeURIComponent(msg.join("\n"))}`;
    avisar.append(el("span", "seta", "→"));
    const acompanhar = el("a", "link-seta", "Acompanhar meu pedido ");
    acompanhar.href = linkMeu;
    acompanhar.append(el("span", "seta", "→"));
    const outro = el("button", "link-seta", "Fazer outro pedido");
    outro.type = "button";
    outro.addEventListener("click", () => {
      pronto.hidden = true;
      pedido.hidden = false;
      pedido.reset();
      atualizarDica();
      pedido.elements.nome.focus();
    });

    pronto.replaceChildren(
      el("p", "pedido-ok-selo", r.posicao === 1 ? "Pedido na agenda ✓" : `Você é o ${r.posicao}º da fila`),
      el("h3", null, dataLonga(f.data)),
      el("p", null, r.posicao === 1
        ? `A data fica reservada para você até ${quando}, enquanto o Cooler confirma. Se não houver resposta até lá, ela volta a ficar livre.`
        : `Tem ${r.posicao - 1 === 1 ? "um pedido" : `${r.posicao - 1} pedidos`} na frente para esse dia. Se não fecharem, a vez passa para você, por ordem de chegada. Acompanha pelo link abaixo.`),
      el("p", "pedido-ok-passo", "Último passo: manda a mensagem pronta no WhatsApp para o Cooler ver o teu pedido."),
      avisar,
      el("div", "pedido-ok-links")
    );
    pronto.lastChild.append(acompanhar, outro);
    pedido.hidden = true;
    pronto.hidden = false;
    pronto.focus({ preventScroll: true });
    pronto.scrollIntoView({ behavior: quietos ? "auto" : "smooth", block: "nearest" });

    // o dia muda de cor no calendário na hora
    if (r.posicao === 1) disponib.set(f.data, { dia: f.data, situacao: "aguardando" });
    escolhido = null;
    montarCalendario();
    escolha.replaceChildren();
  }

  /* ---------- parceiros: palco giratório ----------
     Os cartões ficam num anel 3D que gira devagar (dá para arrastar). Toda logo ocupa
     o cartão do mesmo jeito: o painel já corta as sobras e tira o fundo liso ao enviar.
     O cartão da frente acende e pulsa no BPM; o nome dele aparece embaixo. */
  const secParceiros = $("#parceiros");
  async function montarParceiros() {
    if (!B?.ligado) return;
    let lista;
    try { lista = await B.rpc("parceiros_publicos", { p_site: B.site }); } catch { return; }
    if (!lista?.length) return;
    secParceiros.hidden = false;

    const roda = $("#roda");
    const anel = $("#roda-anel");
    const nomeFrente = $("#roda-nome");
    const giraTudo = !quietos && lista.length > 1;
    // poucos parceiros: repete a lista para o anel ficar cheio
    const voltas = giraTudo ? Math.max(1, Math.ceil(10 / lista.length)) : 1;
    const cartoes = [];
    for (let v = 0; v < voltas; v++) {
      lista.forEach((p, k) => {
        const li = el("li", "roda-item");
        // mono com versão branca pronta (feita no painel) dispensa o filtro de cor
        const pronta = p.estilo === "mono" && p.logo_mono;
        const classe = `roda-cartao estilo-${p.estilo}${pronta ? " pronta" : ""}`;
        const alvo = p.link ? novaAba(el("a", classe)) : el("div", classe);
        if (p.link) alvo.href = p.link;
        alvo.style.setProperty("--fundo-logo", p.fundo);
        const img = el("img");
        img.src = B.logoUrl(pronta ? p.logo_mono : p.logo);
        img.alt = p.nome;
        img.loading = "lazy";
        img.decoding = "async";
        alvo.append(img);
        if (v > 0) { li.setAttribute("aria-hidden", "true"); alvo.tabIndex = -1; }
        li.append(alvo);
        anel.append(li);
        cartoes.push({ li, alvo, p, k });
      });
    }
    if (!giraTudo) {
      roda.classList.add("parada");
      return;
    }

    const n = cartoes.length;
    const passo = 360 / n;
    let raio = 0;
    const medir = () => {
      const largura = cartoes[0].li.offsetWidth;
      raio = Math.round((largura / 2) / Math.tan(Math.PI / n) * 1.3);
      roda.style.setProperty("--raio", `${raio}px`);
      cartoes.forEach((c, i) => (c.li.style.transform = `rotateY(${i * passo}deg) translateZ(${raio}px)`));
    };
    medir();
    addEventListener("resize", medir, { passive: true });

    let angulo = 0, vel = 0, arrastando = null, parado = false, naTela = false, anterior = 0, laco = 0, frente = -1;
    let ate = null; // giro até um cartão (teclado)
    const AUTO = -7; // graus por segundo
    const desenhar = () => {
      anel.style.transform = `translateZ(${-raio}px) rotateY(${angulo}deg)`;
      let melhor = 0, melhorF = -2;
      cartoes.forEach((c, i) => {
        let rel = ((i * passo + angulo) % 360 + 540) % 360 - 180;
        const f = Math.cos((rel * Math.PI) / 180);
        c.li.style.setProperty("--luz", Math.max(0, f).toFixed(3));
        if (f > melhorF) { melhorF = f; melhor = i; }
      });
      if (melhor !== frente) {
        cartoes[frente]?.li.classList.remove("frente");
        frente = melhor;
        cartoes[frente].li.classList.add("frente");
        const p = cartoes[frente].p;
        nomeFrente.replaceChildren(p.nome, p.link ? el("span", "seta", " ↗") : "");
      }
    };
    const quadro = (t) => {
      laco = 0;
      const dt = Math.min(0.05, (t - (anterior || t)) / 1000);
      anterior = t;
      if (ate !== null) {
        const dif = ((ate - angulo) % 360 + 540) % 360 - 180;
        angulo += dif * Math.min(1, dt * 7);
        if (Math.abs(dif) < 0.2) ate = null;
      } else if (!arrastando) {
        vel += ((parado ? 0 : AUTO) - vel) * Math.min(1, dt * 1.6); // inércia volta ao giro automático
        angulo += vel * dt;
      }
      desenhar();
      if (naTela && !document.hidden) laco = requestAnimationFrame(quadro);
    };
    const ligar = () => { if (!laco && naTela && !document.hidden) { anterior = 0; laco = requestAnimationFrame(quadro); } };
    new IntersectionObserver((es) => { naTela = es[0].isIntersecting; ligar(); }, { rootMargin: "100px" }).observe(roda);
    document.addEventListener("visibilitychange", ligar);
    desenhar();

    roda.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      arrastando = { x: e.clientX, t: performance.now(), moveu: false, id: e.pointerId };
      ate = null;
      vel = 0;
    });
    roda.addEventListener("pointermove", (e) => {
      if (!arrastando || e.pointerId !== arrastando.id) return;
      const dx = e.clientX - arrastando.x;
      if (!arrastando.moveu && Math.abs(dx) < 6) return;
      if (!arrastando.moveu) { arrastando.moveu = true; roda.setPointerCapture(e.pointerId); roda.classList.add("arrastando"); }
      const agoraT = performance.now();
      const graus = dx * (180 / (raio * Math.PI)) * 1.1;
      angulo += graus;
      vel = vel * 0.6 + (graus / Math.max(8, agoraT - arrastando.t)) * 1000 * 0.4;
      arrastando.x = e.clientX;
      arrastando.t = agoraT;
      ligar();
    }, { passive: true });
    const soltar = (e) => {
      if (!arrastando || e.pointerId !== arrastando.id) return;
      if (arrastando.moveu) {
        // um arraste não abre o link do cartão
        roda.addEventListener("click", (c) => { c.preventDefault(); c.stopPropagation(); }, { capture: true, once: true });
        vel = Math.max(-260, Math.min(260, vel));
      }
      arrastando = null;
      roda.classList.remove("arrastando");
    };
    roda.addEventListener("pointerup", soltar);
    roda.addEventListener("pointercancel", soltar);
    roda.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") parado = true; });
    roda.addEventListener("pointerleave", () => { parado = false; });
    // teclado: o cartão focado gira para a frente
    roda.addEventListener("focusin", (e) => {
      const i = cartoes.findIndex((c) => c.alvo === e.target);
      if (i < 0) return;
      parado = true;
      ate = -i * passo;
      ligar();
    });
    roda.addEventListener("focusout", () => { parado = false; });
  }
  if ("requestIdleCallback" in window) requestIdleCallback(montarParceiros, { timeout: 1500 });
  else setTimeout(montarParceiros, 300);

  /* ---------- barra do topo e menu ---------- */
  const barra = $("#barra");
  const links = $$("#links a");
  const espia = new IntersectionObserver(
    (es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      links.forEach((a) => a.setAttribute("aria-current", String(a.hash === `#${e.target.id}`)));
    }),
    { rootMargin: "-45% 0px -50% 0px" }
  );
  $$("main section[id]").forEach((s) => espia.observe(s));

  // botão flutuante de orçamento (só aparece no celular, via CSS): some na primeira tela e no contato
  const flutua = $("#flutua");
  let passouAbre = false, noContato = false;
  const mostrarFlutua = () => {
    const sim = passouAbre && !noContato;
    flutua.classList.toggle("mostra", sim);
    flutua.tabIndex = sim ? 0 : -1;
  };
  new IntersectionObserver((es) => { passouAbre = !es[0].isIntersecting; mostrarFlutua(); }, { threshold: 0.15 }).observe($("#inicio"));
  const fimVisivel = new Set();
  const obsFim = new IntersectionObserver((es) => {
    es.forEach((e) => (e.isIntersecting ? fimVisivel.add(e.target) : fimVisivel.delete(e.target)));
    noContato = fimVisivel.size > 0;
    mostrarFlutua();
  });
  obsFim.observe($("#contato"));
  obsFim.observe($(".rodape"));

  let ultimoY = scrollY;
  const aoRolar = () => {
    const y = scrollY;
    barra.classList.toggle("solida", y > 30);
    if (!raiz.classList.contains("menu-aberto")) {
      if (y > ultimoY + 4 && y > innerHeight * 0.6) barra.classList.add("escondida");
      else if (y < ultimoY - 4) barra.classList.remove("escondida");
    }
    ultimoY = y;
  };
  addEventListener("scroll", aoRolar, { passive: true });
  aoRolar();
  barra.addEventListener("focusin", () => barra.classList.remove("escondida"));

  const menuBotao = $("#menu-botao");
  const menuTela = $("#menu-tela");
  menuTela.inert = true;
  const menu = (abrir) => {
    raiz.classList.toggle("menu-aberto", abrir);
    menuBotao.setAttribute("aria-expanded", String(abrir));
    $(".menu-texto", menuBotao).textContent = abrir ? "Fechar" : "Menu";
    menuTela.inert = !abrir;
  };
  menuBotao.addEventListener("click", () => menu(!raiz.classList.contains("menu-aberto")));
  $$("a", menuTela).forEach((a) => a.addEventListener("click", () => menu(false)));
  addEventListener("keydown", (e) => { if (e.key === "Escape") menu(false); });
  matchMedia("(min-width: 961px)").addEventListener("change", (e) => e.matches && menu(false));

  /* ---------- títulos: letra por letra ---------- */
  $$(".titulo").forEach((t) => {
    const texto = t.textContent.trim().replace(/\s+/g, " ");
    if (!t.hasAttribute("aria-label")) t.setAttribute("aria-label", texto);
    t.textContent = "";
    let i = 0;
    texto.split(" ").forEach((p, k, todas) => {
      const palavra = el("span", "palavra");
      palavra.setAttribute("aria-hidden", "true");
      [...p].forEach((c) => {
        const letra = el("span", "letra", c);
        letra.style.setProperty("--i", i++);
        palavra.append(letra);
      });
      t.append(palavra);
      if (k < todas.length - 1) t.append(" ");
    });
  });
  const obsTitulo = new IntersectionObserver(
    (es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("ligado");
      obsTitulo.unobserve(e.target);
    }),
    { threshold: 0.35 }
  );
  $$(".titulo").forEach((t) => obsTitulo.observe(t));

  /* ---------- entrada ao rolar ---------- */
  const obs = new IntersectionObserver(
    (es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("visivel");
      obs.unobserve(e.target);
      // o atraso é só da entrada; depois atrapalharia os efeitos de hover
      setTimeout(() => (e.target.style.transitionDelay = ""), 1200);
    }),
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
  );
  $$(".revela, .festa").forEach((n, i) => {
    if (n.classList.contains("revela")) n.style.transitionDelay = `${(i % 3) * 80}ms`;
    obs.observe(n);
  });
})();
