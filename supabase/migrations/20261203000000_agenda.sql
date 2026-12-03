-- =====================================================================
-- Agenda com dias livres/ocupados, fila de pedidos e festas da casa.
-- Um banco serve vários sites (coluna site_id); cada dona só enxerga o seu.
--
-- Regras:
--   * Um evento por dia.
--   * Festa da casa: data fixa, cadastrada pela dona; fecha o dia.
--   * Contratação: o visitante pede um dia livre e entra numa fila por ordem
--     de chegada. Só o primeiro da fila é "o da vez": a dona tem prazo_horas
--     (24 h) para confirmar ou recusar. Se o prazo vencer ou ela recusar, a vez
--     passa sozinha para o próximo. Confirmou: o dia fecha e o resto da fila cai.
--   * O visitante nunca lê a tabela: só as funções agenda_publica,
--     festas_publicas, pedir_data e consultar_pedido, que devolvem o mínimo.
--   * A fila anda "sob demanda": toda função que lê ou mexe num dia primeiro
--     coloca a fila daquele dia em dia (interno.avancar), então nunca há estado
--     velho, mesmo sem tarefa agendada.
-- =====================================================================

create schema if not exists interno;
revoke all on schema interno from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------
create table public.sites (
  id                text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  nome              text not null,
  fuso              text not null default 'America/Sao_Paulo',
  prazo_horas       int  not null default 24 check (prazo_horas between 1 and 168),
  antecedencia_dias int  not null default 1  check (antecedencia_dias between 0 and 60),
  horizonte_meses   int  not null default 18 check (horizonte_meses between 1 and 36),
  criado_em         timestamptz not null default now()
);

create table public.membros (
  site_id   text not null references public.sites on delete cascade,
  user_id   uuid not null references auth.users on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (site_id, user_id)
);

create table public.festas (
  id            uuid primary key default gen_random_uuid(),
  site_id       text not null references public.sites on delete cascade,
  dia           date not null,
  hora          time,
  titulo        text not null check (length(titulo) between 1 and 120),
  selo          text check (length(selo) <= 80),
  detalhe       text check (length(detalhe) <= 600),
  local         text check (length(local) <= 120),
  cidade        text check (length(cidade) <= 80),
  -- endereço exato: o público só vê local e cidade; isto serve para o "Ver no mapa"
  -- das festas abertas (festa só para convidados nunca expõe endereço)
  endereco      text check (length(endereco) <= 160),
  bairro        text check (length(bairro) <= 80),
  mapa          text check (length(mapa) <= 500 and mapa ~ '^https://(www\.)?(google\.[a-z.]+/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl/maps)[^\s]*$'),
  -- valores: antecipado é o que se compra pelo site; na hora é só informação (portaria)
  preco_antecipado numeric(8,2) check (preco_antecipado >= 0),
  preco_porta      numeric(8,2) check (preco_porta >= 0),
  -- aberto: aparece com tudo; lista: aparece como "só convidados"; oculto: só fecha o dia
  acesso        text not null default 'aberto' check (acesso in ('aberto', 'lista', 'oculto')),
  ingressos     text[] not null default '{}',
  post          text check (post ~ '^(p|reel)/[A-Za-z0-9_-]+/?$'),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (site_id, dia)
);

create table public.pedidos (
  id           uuid primary key default gen_random_uuid(),
  -- vai no link do WhatsApp; abrir o link não confirma nada (precisa do login da dona)
  codigo       text not null unique,
  ordem        bigint generated always as identity,  -- ordem de chegada (desempata a fila)
  site_id      text not null references public.sites on delete cascade,
  dia          date not null,
  origem       text not null default 'site' check (origem in ('site', 'painel')),
  nome         text not null check (length(nome) between 1 and 80),
  whatsapp     text check (whatsapp ~ '^[0-9]{12,13}$'),
  tipo         text check (length(tipo) <= 60),
  cidade       text check (length(cidade) <= 80),
  mensagem     text check (length(mensagem) <= 1000),
  status       text not null default 'fila'
               check (status in ('fila', 'confirmado', 'recusado', 'expirado', 'cancelado')),
  -- por que caiu: data_fechada (outro fechou o dia), bloqueado (número bloqueado), liberado (dona desmarcou)
  motivo       text,
  vez_inicio   timestamptz,   -- quando virou o da vez (null = esperando na fila)
  vez_fim      timestamptz,   -- prazo da dona para responder
  encerrado_em timestamptz,
  ip_hash      text,
  criado_em    timestamptz not null default now(),
  check (origem = 'painel' or whatsapp is not null)
);

-- um evento por dia: no máximo um confirmado, e no máximo um "da vez"
create unique index pedidos_um_confirmado on public.pedidos (site_id, dia) where status = 'confirmado';
create unique index pedidos_um_da_vez on public.pedidos (site_id, dia) where status = 'fila' and vez_inicio is not null;
-- cada número só segura um pedido aberto por vez (contra quem pede só para atrapalhar)
create unique index pedidos_um_por_numero on public.pedidos (site_id, whatsapp) where status = 'fila';
create index pedidos_dia on public.pedidos (site_id, dia, status);
create index pedidos_ip on public.pedidos (site_id, ip_hash, criado_em);

create table public.bloqueados (
  site_id   text not null references public.sites on delete cascade,
  whatsapp  text not null,
  criado_em timestamptz not null default now(),
  primary key (site_id, whatsapp)
);

-- ---------------------------------------------------------------------
-- Acesso direto às tabelas (painel): só quem é membro do site
-- ---------------------------------------------------------------------
alter table public.sites      enable row level security;
alter table public.membros    enable row level security;
alter table public.festas     enable row level security;
alter table public.pedidos    enable row level security;
alter table public.bloqueados enable row level security;

create policy "vejo meus vínculos" on public.membros
  for select to authenticated using (user_id = (select auth.uid()));

create policy "membro vê o site" on public.sites
  for select to authenticated
  using (exists (select 1 from public.membros m where m.site_id = sites.id and m.user_id = (select auth.uid())));

create policy "membro cuida das festas" on public.festas
  for all to authenticated
  using (exists (select 1 from public.membros m where m.site_id = festas.site_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.membros m where m.site_id = festas.site_id and m.user_id = (select auth.uid())));

create policy "membro vê pedidos" on public.pedidos
  for select to authenticated
  using (exists (select 1 from public.membros m where m.site_id = pedidos.site_id and m.user_id = (select auth.uid())));

create policy "membro vê bloqueados" on public.bloqueados
  for select to authenticated
  using (exists (select 1 from public.membros m where m.site_id = bloqueados.site_id and m.user_id = (select auth.uid())));

create policy "membro desbloqueia" on public.bloqueados
  for delete to authenticated
  using (exists (select 1 from public.membros m where m.site_id = bloqueados.site_id and m.user_id = (select auth.uid())));

-- pedidos só mudam pelas funções abaixo; festas, pelo painel (com a checagem do gatilho)
revoke insert, update, delete on public.pedidos from anon, authenticated;
revoke insert, update, delete on public.sites, public.membros from anon, authenticated;
revoke insert, update on public.bloqueados from anon, authenticated;
revoke all on public.festas, public.bloqueados from anon;

-- ---------------------------------------------------------------------
-- Funções internas (fora da API)
-- ---------------------------------------------------------------------
create function interno.erro(p_codigo text) returns void
language plpgsql as $$
begin
  -- a mensagem é o código que o site traduz para o visitante
  raise exception using errcode = 'P0001', message = p_codigo;
end $$;

create function interno.site(p_site text) returns public.sites
language plpgsql stable security definer set search_path = '' as $$
declare s public.sites;
begin
  select * into s from public.sites where id = p_site;
  if not found then perform interno.erro('site_inexistente'); end if;
  return s;
end $$;

create function interno.hoje(s public.sites) returns date
language sql stable set search_path = '' as $$
  select (now() at time zone s.fuso)::date
$$;

create function interno.eh_membro(p_site text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros where site_id = p_site and user_id = auth.uid())
$$;

create function interno.exigir_membro(p_site text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not interno.eh_membro(p_site) then perform interno.erro('sem_permissao'); end if;
end $$;

-- um dia de cada vez: duas pessoas mexendo no mesmo dia esperam uma a outra
create function interno.travar(p_site text, p_dia date) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_site || ':' || p_dia::text, 0))
$$;

create function interno.novo_codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letras constant text := 'abcdefghjkmnpqrstuvwxyz23456789';  -- sem 0/o, 1/l/i
  b bytea := extensions.gen_random_bytes(10);
  r text := '';
begin
  for i in 0..9 loop
    r := r || substr(letras, 1 + (get_byte(b, i) % length(letras)), 1);
  end loop;
  return r;
end $$;

create function interno.ip_hash(p_site text) returns text
language plpgsql stable set search_path = '' as $$
declare
  cab json := nullif(current_setting('request.headers', true), '')::json;
  ip text := coalesce(cab ->> 'cf-connecting-ip', split_part(cab ->> 'x-forwarded-for', ',', 1));
begin
  if ip is null or btrim(ip) = '' then return null; end if;
  return encode(extensions.digest(p_site || '|' || btrim(ip), 'sha256'), 'hex');
end $$;

-- Coloca a fila de um dia em dia. Chame com o dia travado.
create function interno.avancar(p_site text, p_dia date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s      public.sites := interno.site(p_site);
  limite timestamptz := p_dia::timestamp at time zone s.fuso;  -- meia-noite do dia do evento
  atual  public.pedidos;
  prox   public.pedidos;
  marco  timestamptz;
begin
  -- chegou o dia: quem ainda estava esperando, venceu
  if limite <= now() then
    update public.pedidos
       set status = 'expirado', encerrado_em = least(coalesce(vez_fim, now()), now())
     where site_id = p_site and dia = p_dia and status = 'fila';
    return;
  end if;

  loop
    select * into atual from public.pedidos
     where site_id = p_site and dia = p_dia and status = 'fila' and vez_inicio is not null;
    if found then
      exit when atual.vez_fim > now();
      -- a dona não respondeu a tempo: vence, e a vez passa adiante a partir do fim do prazo
      update public.pedidos set status = 'expirado', encerrado_em = atual.vez_fim where id = atual.id;
      marco := atual.vez_fim;
    else
      marco := null;
    end if;

    select * into prox from public.pedidos
     where site_id = p_site and dia = p_dia and status = 'fila' and vez_inicio is null
     order by ordem
     limit 1;
    exit when not found;

    marco := greatest(coalesce(marco, now()), prox.criado_em);
    update public.pedidos
       set vez_inicio = marco,
           vez_fim    = least(marco + make_interval(hours => s.prazo_horas), limite)
     where id = prox.id;
  end loop;
end $$;

create function interno.avancar_periodo(p_site text, p_de date, p_ate date) returns void
language plpgsql security definer set search_path = '' as $$
declare d date;
begin
  for d in
    select distinct dia from public.pedidos
     where site_id = p_site and status = 'fila' and dia between p_de and p_ate
     order by dia
  loop
    perform interno.travar(p_site, d);
    perform interno.avancar(p_site, d);
  end loop;
end $$;

-- o dia fechou (confirmação, festa ou reserva manual): a fila daquele dia cai
create function interno.fechar_fila(p_site text, p_dia date, p_exceto uuid default null) returns void
language sql security definer set search_path = '' as $$
  update public.pedidos
     set status = 'cancelado', motivo = 'data_fechada', encerrado_em = now()
   where site_id = p_site and dia = p_dia and status = 'fila' and id is distinct from p_exceto
$$;

create function interno.dia_fechado(p_site text, p_dia date, p_sem_festa uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.festas where site_id = p_site and dia = p_dia and id is distinct from p_sem_festa)
      or exists (select 1 from public.pedidos where site_id = p_site and dia = p_dia and status = 'confirmado')
$$;

create function interno.posicao(p public.pedidos) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.pedidos q
   where q.site_id = p.site_id and q.dia = p.dia and q.status = 'fila'
     and q.ordem <= p.ordem
$$;

-- festa da casa cadastrada ou movida de dia: confere se o dia está livre e derruba a fila
create function interno.festa_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' and new.dia = old.dia and new.site_id = old.site_id then
    return new;
  end if;
  perform interno.travar(new.site_id, new.dia);
  if exists (select 1 from public.pedidos
              where site_id = new.site_id and dia = new.dia and status = 'confirmado') then
    perform interno.erro('data_ocupada');
  end if;
  perform interno.fechar_fila(new.site_id, new.dia);
  return new;
end $$;

create trigger festa_antes before insert or update on public.festas
  for each row execute function interno.festa_antes();

-- ---------------------------------------------------------------------
-- API pública (visitante)
-- ---------------------------------------------------------------------

-- Situação de cada dia que NÃO está livre: festa, ocupado ou aguardando.
create function public.agenda_publica(p_site text, p_de date, p_ate date)
returns table (dia date, situacao text, titulo text, hora time, acesso text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s public.sites := interno.site(p_site);
begin
  if p_ate < p_de or p_ate - p_de > 800 then perform interno.erro('periodo_invalido'); end if;
  perform interno.avancar_periodo(p_site, p_de, p_ate);
  return query
    select f.dia,
           case when f.acesso = 'oculto' then 'ocupado' else 'festa' end,
           case when f.acesso = 'oculto' then null else f.titulo end,
           case when f.acesso = 'oculto' then null else f.hora end,
           case when f.acesso = 'oculto' then null else f.acesso end
      from public.festas f
     where f.site_id = p_site and f.dia between p_de and p_ate
    union all
    select p.dia,
           case when p.status = 'confirmado' then 'ocupado' else 'aguardando' end,
           null, null, null
      from public.pedidos p
     where p.site_id = p_site and p.dia between p_de and p_ate
       and (p.status = 'confirmado' or (p.status = 'fila' and p.vez_inicio is not null))
       and not exists (select 1 from public.festas f where f.site_id = p_site and f.dia = p.dia)
    order by 1;
end $$;

-- Festas da casa que aparecem no site ("Próximas datas" e "Já rolou").
create function public.festas_publicas(p_site text)
returns table (dia date, hora time, titulo text, selo text, detalhe text, local text,
               cidade text, acesso text, ingressos text[], post text,
               endereco text, mapa text, preco_antecipado numeric, preco_porta numeric)
language sql stable security definer set search_path = '' as $$
  select f.dia, f.hora, f.titulo, f.selo, f.detalhe, f.local, f.cidade, f.acesso, f.ingressos, f.post,
         -- endereço e mapa só saem para festa aberta
         case when f.acesso = 'aberto' then concat_ws(', ', nullif(f.endereco, ''), nullif(f.bairro, '')) end,
         case when f.acesso = 'aberto' then f.mapa end,
         f.preco_antecipado, f.preco_porta
    from public.festas f
   where f.site_id = p_site and f.acesso <> 'oculto'
   order by f.dia desc
$$;

-- O visitante pede um dia. Devolve o código do pedido e a posição na fila.
create function public.pedir_data(
  p_site text, p_dia date, p_nome text, p_whatsapp text,
  p_tipo text default null, p_cidade text default null, p_mensagem text default null
)
returns table (codigo text, posicao int, vez_fim timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  s     public.sites := interno.site(p_site);
  hoje  date := interno.hoje(s);
  zap   text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  nome  text := nullif(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')), '');
  iph   text := interno.ip_hash(p_site);
  novo  public.pedidos;
begin
  -- número brasileiro com DDD, com ou sem o 55 na frente
  if length(zap) in (10, 11) then zap := '55' || zap; end if;
  if zap !~ '^55[1-9][0-9]{9,10}$' then perform interno.erro('whatsapp_invalido'); end if;
  if nome is null or length(nome) < 2 or length(nome) > 80 then perform interno.erro('nome_invalido'); end if;
  if p_dia is null or p_dia < hoje + s.antecedencia_dias then perform interno.erro('data_muito_proxima'); end if;
  if p_dia > (hoje + make_interval(months => s.horizonte_meses))::date then perform interno.erro('data_muito_longe'); end if;

  if exists (select 1 from public.bloqueados b where b.site_id = p_site and b.whatsapp = zap) then
    perform interno.erro('nao_permitido');
  end if;
  if iph is not null and (
       select count(*) from public.pedidos q
        where q.site_id = p_site and q.ip_hash = iph and q.criado_em > now() - interval '1 day'
     ) >= 5 then
    perform interno.erro('muitos_pedidos');
  end if;

  perform interno.travar(p_site, p_dia);
  perform interno.avancar(p_site, p_dia);

  if interno.dia_fechado(p_site, p_dia) then perform interno.erro('data_ocupada'); end if;
  -- quem venceu o prazo libera o número na hora; só bloqueia quem ainda está esperando
  if exists (select 1 from public.pedidos q where q.site_id = p_site and q.whatsapp = zap and q.status = 'fila') then
    perform interno.erro('ja_tem_pedido');
  end if;

  insert into public.pedidos (codigo, site_id, dia, nome, whatsapp, tipo, cidade, mensagem, ip_hash)
  values (interno.novo_codigo(), p_site, p_dia, nome, zap,
          nullif(btrim(left(p_tipo, 60)), ''), nullif(btrim(left(p_cidade, 80)), ''),
          nullif(btrim(left(p_mensagem, 1000)), ''), iph)
  returning * into novo;

  perform interno.avancar(p_site, p_dia);
  select * into novo from public.pedidos where id = novo.id;
  return query select novo.codigo, interno.posicao(novo), novo.vez_fim;
end $$;

-- O visitante acompanha o pedido pelo código (sem dados pessoais na resposta).
create function public.consultar_pedido(p_codigo text)
returns table (dia date, tipo text, situacao text, posicao int, vez_fim timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare p public.pedidos;
begin
  select * into p from public.pedidos where codigo = lower(btrim(p_codigo));
  if not found then perform interno.erro('pedido_inexistente'); end if;
  perform interno.travar(p.site_id, p.dia);
  perform interno.avancar(p.site_id, p.dia);
  select * into p from public.pedidos where id = p.id;
  return query select p.dia, p.tipo,
    case
      when p.status = 'fila' and p.vez_inicio is not null then 'aguardando'
      when p.status = 'fila' then 'na_fila'
      when p.status = 'cancelado' and p.motivo = 'data_fechada' then 'data_fechada'
      when p.status = 'cancelado' and p.motivo = 'bloqueado' then 'recusado'
      else p.status
    end,
    case when p.status = 'fila' then interno.posicao(p) end,
    case when p.status = 'fila' then p.vez_fim end;
end $$;

-- ---------------------------------------------------------------------
-- API do painel (dona do site, logada)
-- ---------------------------------------------------------------------

-- Os sites que a pessoa logada administra.
create function public.meus_sites()
returns table (id text, nome text, prazo_horas int)
language sql stable security definer set search_path = '' as $$
  select s.id, s.nome, s.prazo_horas
    from public.sites s join public.membros m on m.site_id = s.id
   where m.user_id = auth.uid()
   order by s.nome
$$;

-- Pedidos esperando resposta: só o da vez de cada dia (a dona nunca escolhe entre dois).
create function public.painel_pedidos(p_site text)
returns table (id uuid, codigo text, dia date, nome text, whatsapp text, tipo text, cidade text,
               mensagem text, criado_em timestamptz, vez_fim timestamptz, esperando int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s public.sites := interno.site(p_site);
begin
  perform interno.exigir_membro(p_site);
  perform interno.avancar_periodo(p_site, '-infinity'::date, 'infinity'::date);
  return query
    select p.id, p.codigo, p.dia, p.nome, p.whatsapp, p.tipo, p.cidade, p.mensagem, p.criado_em, p.vez_fim,
           (select count(*)::int from public.pedidos q
             where q.site_id = p.site_id and q.dia = p.dia and q.status = 'fila' and q.vez_inicio is null)
      from public.pedidos p
     where p.site_id = p_site and p.status = 'fila' and p.vez_inicio is not null
     order by p.vez_fim;
end $$;

-- Um pedido pelo código do link do WhatsApp.
create function public.painel_pedido(p_codigo text)
returns table (id uuid, codigo text, site_id text, dia date, nome text, whatsapp text, tipo text,
               cidade text, mensagem text, criado_em timestamptz, situacao text, posicao int,
               vez_fim timestamptz, encerrado_em timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare p public.pedidos;
begin
  select * into p from public.pedidos where codigo = lower(btrim(p_codigo));
  if not found then perform interno.erro('pedido_inexistente'); end if;
  perform interno.exigir_membro(p.site_id);
  perform interno.travar(p.site_id, p.dia);
  perform interno.avancar(p.site_id, p.dia);
  select * into p from public.pedidos where id = p.id;
  return query select p.id, p.codigo, p.site_id, p.dia, p.nome, p.whatsapp, p.tipo, p.cidade, p.mensagem,
    p.criado_em,
    case
      when p.status = 'fila' and p.vez_inicio is not null then 'aguardando'
      when p.status = 'fila' then 'na_fila'
      when p.status = 'cancelado' then coalesce(p.motivo, 'cancelado')
      else p.status
    end,
    case when p.status = 'fila' then interno.posicao(p) end,
    p.vez_fim, p.encerrado_em;
end $$;

-- O mês da dona: cada dia ocupado, com quem/qual festa.
create function public.painel_agenda(p_site text, p_de date, p_ate date)
returns table (dia date, situacao text, titulo text, detalhe text, ref uuid, vez_fim timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform interno.exigir_membro(p_site);
  if p_ate < p_de or p_ate - p_de > 800 then perform interno.erro('periodo_invalido'); end if;
  perform interno.avancar_periodo(p_site, p_de, p_ate);
  return query
    select f.dia, 'festa'::text, f.titulo,
           concat_ws(' · ', to_char(f.hora, 'HH24"h"MI'), f.local, f.cidade,
                     case f.acesso when 'lista' then 'só convidados' when 'oculto' then 'oculta no site' end),
           f.id, null::timestamptz
      from public.festas f
     where f.site_id = p_site and f.dia between p_de and p_ate
    union all
    select p.dia,
           case when p.status = 'confirmado' then 'ocupado' else 'aguardando' end,
           p.nome,
           concat_ws(' · ', p.tipo, p.cidade, case when p.origem = 'painel' then 'marcado no painel' end),
           p.id,
           case when p.status = 'fila' then p.vez_fim end
      from public.pedidos p
     where p.site_id = p_site and p.dia between p_de and p_ate
       and (p.status = 'confirmado' or (p.status = 'fila' and p.vez_inicio is not null))
    order by 1;
end $$;

create function public.confirmar_pedido(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos;
begin
  select * into p from public.pedidos where id = p_id;
  if not found then perform interno.erro('pedido_inexistente'); end if;
  perform interno.exigir_membro(p.site_id);
  perform interno.travar(p.site_id, p.dia);
  perform interno.avancar(p.site_id, p.dia);
  select * into p from public.pedidos where id = p_id;
  if p.status = 'expirado' then perform interno.erro('prazo_vencido'); end if;
  if p.status <> 'fila' then perform interno.erro('pedido_encerrado'); end if;
  if p.vez_inicio is null then perform interno.erro('fora_da_vez'); end if;
  if interno.dia_fechado(p.site_id, p.dia) then perform interno.erro('data_ocupada'); end if;
  update public.pedidos set status = 'confirmado', encerrado_em = now() where id = p_id;
  perform interno.fechar_fila(p.site_id, p.dia, p_id);
end $$;

create function public.recusar_pedido(p_id uuid, p_bloquear boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos; d date;
begin
  select * into p from public.pedidos where id = p_id;
  if not found then perform interno.erro('pedido_inexistente'); end if;
  perform interno.exigir_membro(p.site_id);
  perform interno.travar(p.site_id, p.dia);
  perform interno.avancar(p.site_id, p.dia);
  select * into p from public.pedidos where id = p_id;
  if p.status <> 'fila' then perform interno.erro('pedido_encerrado'); end if;
  if p.vez_inicio is null then perform interno.erro('fora_da_vez'); end if;

  update public.pedidos set status = 'recusado', encerrado_em = now() where id = p_id;

  if p_bloquear and p.whatsapp is not null then
    insert into public.bloqueados (site_id, whatsapp) values (p.site_id, p.whatsapp) on conflict do nothing;
    -- outros pedidos abertos do mesmo número também caem (e a fila desses dias anda)
    for d in
      update public.pedidos set status = 'cancelado', motivo = 'bloqueado', encerrado_em = now()
       where site_id = p.site_id and whatsapp = p.whatsapp and status = 'fila'
      returning dia
    loop
      perform interno.travar(p.site_id, d);
      perform interno.avancar(p.site_id, d);
    end loop;
  end if;

  perform interno.avancar(p.site_id, p.dia);
end $$;

-- Data fechada fora do site (combinou pelo WhatsApp, folga, viagem...).
create function public.marcar_ocupado(p_site text, p_dia date, p_nota text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare novo uuid;
begin
  perform interno.exigir_membro(p_site);
  perform interno.travar(p_site, p_dia);
  perform interno.avancar(p_site, p_dia);
  if interno.dia_fechado(p_site, p_dia) then perform interno.erro('data_ocupada'); end if;
  insert into public.pedidos (codigo, site_id, dia, origem, nome, status, encerrado_em)
  values (interno.novo_codigo(), p_site, p_dia, 'painel',
          coalesce(nullif(btrim(left(p_nota, 80)), ''), 'Reservado'), 'confirmado', now())
  returning id into novo;
  perform interno.fechar_fila(p_site, p_dia, novo);
  return novo;
end $$;

-- Desfaz uma data confirmada (o cliente desistiu, foi marcada por engano...). O dia volta a ficar livre.
create function public.liberar_data(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos;
begin
  select * into p from public.pedidos where id = p_id;
  if not found then perform interno.erro('pedido_inexistente'); end if;
  perform interno.exigir_membro(p.site_id);
  if p.status <> 'confirmado' then perform interno.erro('pedido_encerrado'); end if;
  update public.pedidos set status = 'cancelado', motivo = 'liberado', encerrado_em = now() where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- Quem pode chamar o quê
-- ---------------------------------------------------------------------
revoke execute on all functions in schema interno from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.agenda_publica(text, date, date)                         to anon, authenticated;
grant execute on function public.festas_publicas(text)                                    to anon, authenticated;
grant execute on function public.pedir_data(text, date, text, text, text, text, text)     to anon, authenticated;
grant execute on function public.consultar_pedido(text)                                   to anon, authenticated;

grant execute on function public.meus_sites()                                             to authenticated;
grant execute on function public.painel_pedidos(text)                                     to authenticated;
grant execute on function public.painel_pedido(text)                                      to authenticated;
grant execute on function public.painel_agenda(text, date, date)                          to authenticated;
grant execute on function public.confirmar_pedido(uuid)                                   to authenticated;
grant execute on function public.recusar_pedido(uuid, boolean)                            to authenticated;
grant execute on function public.marcar_ocupado(text, date, text)                         to authenticated;
grant execute on function public.liberar_data(uuid)                                       to authenticated;
