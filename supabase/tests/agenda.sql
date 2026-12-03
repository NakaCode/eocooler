-- Testes das regras da agenda. Rodam numa transação desfeita no fim (nada fica no banco).
--   docker exec -i supabase_db_cooler psql -U postgres -v ON_ERROR_STOP=1 -f - < supabase/tests/agenda.sql
\set QUIET on
begin;

-- ---------- utilidades ----------
create function pg_temp.ok(cond boolean, nome text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FALHOU: %', nome; end if;
  raise notice 'ok  %', nome;
end $$;

-- roda um comando e devolve a mensagem de erro (ou null se deu certo)
create function pg_temp.erro_de(sql text) returns text language plpgsql as $$
begin
  execute sql;
  return null;
exception when others then
  return sqlerrm;
end $$;

create function pg_temp.como_visitante() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;

create function pg_temp.como(usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.como_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- ---------- cenário ----------
insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-0000-0000-00000000d0a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dona@teste.local'),
       ('00000000-0000-0000-0000-00000000e5e1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'outro@teste.local');
insert into public.sites (id, nome) values ('outro-site', 'Outro');
insert into public.membros values ('cooler', '00000000-0000-0000-0000-00000000d0a1'),
                                  ('outro-site', '00000000-0000-0000-0000-00000000e5e1');

create function pg_temp.hoje() returns date language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- datas de teste: daqui a 40, 41 e 42 dias (sempre no futuro)
create temp table t (chave text primary key, valor text);
grant all on t to anon, authenticated;
insert into t values ('d1', (pg_temp.hoje() + 40)::text), ('d2', (pg_temp.hoje() + 41)::text), ('d3', (pg_temp.hoje() + 42)::text);
create function pg_temp.d(k text) returns date language sql as $$ select valor::date from t where chave = k $$;
create function pg_temp.guarda(k text, v text) returns void language sql as $$
  insert into t values (k, v) on conflict (chave) do update set valor = excluded.valor $$;

-- ===================================================================
select pg_temp.como_visitante();

-- visitante não lê tabelas
select pg_temp.ok(pg_temp.erro_de('select * from public.pedidos') is not null
                  or (select count(*) from public.pedidos) = 0, 'visitante não lê pedidos');
select pg_temp.ok(pg_temp.erro_de('select * from public.festas') like '%permission denied%', 'visitante não lê a tabela de festas');
select pg_temp.ok(pg_temp.erro_de($$insert into public.festas (site_id, dia, titulo) values ('cooler', pg_temp.hoje() + 90, 'x')$$) is not null,
                  'visitante não cria festa');
select pg_temp.ok(pg_temp.erro_de('select public.confirmar_pedido(gen_random_uuid())') like '%permission denied%',
                  'visitante não chama confirmar_pedido');

-- festas públicas: as do seed aparecem, nenhuma oculta
select pg_temp.ok((select count(*) from public.festas_publicas('cooler')) = 12, 'festas públicas do seed');

-- validações do pedido
select pg_temp.ok(pg_temp.erro_de(format($$select public.pedir_data('cooler', %L, 'Ana', '123')$$, pg_temp.d('d1'))) = 'whatsapp_invalido', 'whatsapp inválido');
select pg_temp.ok(pg_temp.erro_de(format($$select public.pedir_data('cooler', %L, ' ', '51999990001')$$, pg_temp.d('d1'))) = 'nome_invalido', 'nome vazio');
select pg_temp.ok(pg_temp.erro_de($$select public.pedir_data('cooler', pg_temp.hoje(), 'Ana', '51999990001')$$) = 'data_muito_proxima', 'hoje não pode');
select pg_temp.ok(pg_temp.erro_de($$select public.pedir_data('cooler', pg_temp.hoje() + 800, 'Ana', '51999990001')$$) = 'data_muito_longe', 'longe demais');
select pg_temp.ok(pg_temp.erro_de($$select public.pedir_data('cooler', '2026-12-19', 'Ana', '51999990001')$$) = 'data_ocupada', 'dia de festa da casa está fechado');

-- 1º pedido do dia: vira o da vez na hora, prazo de 24 h
select pg_temp.guarda('ana', (select codigo from public.pedir_data('cooler', pg_temp.d('d1'), 'Ana', '(51) 99999-0001', 'Casamento', 'Tavares', 'Oi!')));
select pg_temp.ok((select situacao = 'aguardando' and posicao = 1 and vez_fim = now() + interval '24 hours'
                     from public.consultar_pedido((select valor from t where chave = 'ana'))), 'primeiro pedido é o da vez, 24 h');

-- 2º e 3º pedidos no mesmo dia: entram na fila, sem prazo ainda
select pg_temp.guarda('bia', (select codigo from public.pedir_data('cooler', pg_temp.d('d1'), 'Bia', '51999990002')));
select pg_temp.guarda('caio', (select codigo from public.pedir_data('cooler', pg_temp.d('d1'), 'Caio', '51999990003')));
select pg_temp.ok((select situacao = 'na_fila' and posicao = 2 and vez_fim is null
                     from public.consultar_pedido((select valor from t where chave = 'bia'))), 'segundo fica na fila, posição 2');
select pg_temp.ok((select posicao = 3 from public.consultar_pedido((select valor from t where chave = 'caio'))), 'terceiro na posição 3');

-- mesmo número não segura duas datas
select pg_temp.ok(pg_temp.erro_de(format($$select public.pedir_data('cooler', %L, 'Ana de novo', '5551999990001')$$, pg_temp.d('d2'))) = 'ja_tem_pedido',
                  'um pedido aberto por número');

-- agenda pública: o dia aparece como aguardando, sem nenhum dado pessoal
select pg_temp.ok((select situacao = 'aguardando' and titulo is null
                     from public.agenda_publica('cooler', pg_temp.d('d1'), pg_temp.d('d1'))), 'agenda pública mostra aguardando');
select pg_temp.ok((select count(*) from public.agenda_publica('cooler', '2026-12-01', '2026-12-31') where situacao = 'festa') = 2,
                  'agenda pública mostra as festas de dezembro');

-- ===================================================================
-- a dona (logada) vê só o da vez, nunca os dois
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok((select count(*) = 1 and min(nome) = 'Ana' and min(esperando) = 2
                     from public.painel_pedidos('cooler') where dia = pg_temp.d('d1')), 'painel mostra só o da vez + quantos esperam');
select pg_temp.ok(pg_temp.erro_de(format($$select public.confirmar_pedido(%L)$$,
                  (select id from public.painel_pedido((select valor from t where chave = 'bia'))))) = 'fora_da_vez',
                  'não confirma quem ainda está na fila');

-- outra pessoa logada (de outro site) não mexe nos pedidos do Cooler
select pg_temp.como('00000000-0000-0000-0000-00000000e5e1');
select pg_temp.ok(pg_temp.erro_de(format($$select * from public.painel_pedido(%L)$$, (select valor from t where chave = 'ana'))) = 'sem_permissao',
                  'membro de outro site não abre o pedido');
select pg_temp.ok(pg_temp.erro_de($$select * from public.painel_pedidos('cooler')$$) = 'sem_permissao', 'nem lista os pedidos');
select pg_temp.ok((select count(*) from public.pedidos) = 0, 'nem lê a tabela');

-- ===================================================================
-- o prazo da Ana vence sem resposta: a vez passa para a Bia, contando do fim do prazo
select pg_temp.como_admin();
update public.pedidos set criado_em = now() - interval '30 hours', vez_inicio = now() - interval '30 hours', vez_fim = now() - interval '6 hours'
 where codigo = (select valor from t where chave = 'ana');
update public.pedidos set criado_em = now() - interval '29 hours' where codigo = (select valor from t where chave = 'bia');
update public.pedidos set criado_em = now() - interval '28 hours' where codigo = (select valor from t where chave = 'caio');

select pg_temp.como_visitante();
select pg_temp.ok((select situacao = 'expirado' from public.consultar_pedido((select valor from t where chave = 'ana'))), 'Ana venceu');
select pg_temp.ok((select situacao = 'aguardando' and posicao = 1 and vez_fim = now() + interval '18 hours'
                     from public.consultar_pedido((select valor from t where chave = 'bia'))), 'Bia é a da vez, 24 h a partir do vencimento');
select pg_temp.ok((select situacao = 'na_fila' and posicao = 2 from public.consultar_pedido((select valor from t where chave = 'caio'))), 'Caio sobe para 2º');

-- quem venceu pode pedir de novo (vai pro fim da fila)
select pg_temp.guarda('ana2', (select codigo from public.pedir_data('cooler', pg_temp.d('d1'), 'Ana', '51999990001')));
select pg_temp.ok((select posicao = 3 from public.consultar_pedido((select valor from t where chave = 'ana2'))), 'Ana volta para o fim da fila');

-- vencimentos em cascata: Bia e Caio também vencem sem ninguém olhar
select pg_temp.como_admin();
update public.pedidos set vez_inicio = now() - interval '60 hours', vez_fim = now() - interval '36 hours'
 where codigo = (select valor from t where chave = 'bia');
update public.pedidos set criado_em = now() - interval '61 hours' where codigo in ((select valor from t where chave = 'bia'), (select valor from t where chave = 'caio'));
select pg_temp.como_visitante();
select pg_temp.ok((select situacao = 'expirado' from public.consultar_pedido((select valor from t where chave = 'caio'))), 'Caio venceu em cascata (prazo de 36h a 12h atrás)');
select pg_temp.ok((select situacao = 'aguardando' and vez_fim = now() + interval '24 hours'
                     from public.consultar_pedido((select valor from t where chave = 'ana2'))), 'Ana2 é a da vez, prazo a partir de agora');

-- ===================================================================
-- a dona recusa e bloqueia: a vez anda; o número não pede mais
select pg_temp.guarda('davi', (select codigo from public.pedir_data('cooler', pg_temp.d('d1'), 'Davi', '51999990004')));
select pg_temp.guarda('troll', (select codigo from public.pedir_data('cooler', pg_temp.d('d2'), 'Troll', '51999990666')));
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select public.recusar_pedido((select id from public.painel_pedido((select valor from t where chave = 'troll'))), true);
select pg_temp.ok((select situacao = 'recusado' from public.painel_pedido((select valor from t where chave = 'troll'))), 'troll recusado');
select pg_temp.ok((select count(*) = 1 from public.bloqueados where whatsapp = '5551999990666'), 'número bloqueado');
select pg_temp.como_visitante();
select pg_temp.ok(pg_temp.erro_de(format($$select public.pedir_data('cooler', %L, 'Troll', '51999990666')$$, pg_temp.d('d3'))) = 'nao_permitido',
                  'número bloqueado não pede');
select pg_temp.ok((select count(*) = 0 from public.agenda_publica('cooler', pg_temp.d('d2'), pg_temp.d('d2'))), 'dia do troll voltou a ficar livre');

-- ===================================================================
-- a dona confirma a Ana2: o dia fecha, o Davi (na fila) cai com "data fechada"
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select public.confirmar_pedido((select id from public.painel_pedido((select valor from t where chave = 'ana2'))));
select pg_temp.como_visitante();
select pg_temp.ok((select situacao = 'confirmado' from public.consultar_pedido((select valor from t where chave = 'ana2'))), 'Ana2 confirmada');
select pg_temp.ok((select situacao = 'data_fechada' from public.consultar_pedido((select valor from t where chave = 'davi'))), 'Davi avisado: data fechada');
select pg_temp.ok((select situacao = 'ocupado' from public.agenda_publica('cooler', pg_temp.d('d1'), pg_temp.d('d1'))), 'dia aparece ocupado');
select pg_temp.ok(pg_temp.erro_de(format($$select public.pedir_data('cooler', %L, 'Eva', '51999990005')$$, pg_temp.d('d1'))) = 'data_ocupada', 'dia fechado não aceita pedido');

-- dupla confirmação no mesmo dia é impossível
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok(pg_temp.erro_de(format($$select public.marcar_ocupado('cooler', %L)$$, pg_temp.d('d1'))) = 'data_ocupada', 'não marca dia já fechado');
select pg_temp.ok(pg_temp.erro_de(format($$insert into public.festas (site_id, dia, titulo) values ('cooler', %L, 'Festa')$$, pg_temp.d('d1'))) = 'data_ocupada',
                  'festa não cai em dia de contratação');

-- ===================================================================
-- festa da casa cadastrada num dia com fila: a fila cai
select pg_temp.como_visitante();
select pg_temp.guarda('fabi', (select codigo from public.pedir_data('cooler', pg_temp.d('d3'), 'Fabi', '51999990006')));
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
insert into public.festas (site_id, dia, titulo, acesso) values ('cooler', pg_temp.d('d3'), 'Cooler 23', 'oculto');
select pg_temp.como_visitante();
select pg_temp.ok((select situacao = 'data_fechada' from public.consultar_pedido((select valor from t where chave = 'fabi'))), 'festa derruba a fila do dia');
select pg_temp.ok((select situacao = 'ocupado' and titulo is null from public.agenda_publica('cooler', pg_temp.d('d3'), pg_temp.d('d3'))),
                  'festa oculta aparece só como ocupado');
select pg_temp.ok((select count(*) from public.festas_publicas('cooler') where titulo = 'Cooler 23') = 0, 'festa oculta fora da lista pública');

-- marcar ocupado pelo painel e liberar depois
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.guarda('manual', public.marcar_ocupado('cooler', pg_temp.d('d2'), 'Aniversário (combinado no zap)')::text);
select pg_temp.ok((select situacao = 'ocupado' and titulo like 'Aniversário%' from public.painel_agenda('cooler', pg_temp.d('d2'), pg_temp.d('d2'))),
                  'painel mostra a reserva manual');
select public.liberar_data((select valor::uuid from t where chave = 'manual'));
select pg_temp.ok((select count(*) = 0 from public.painel_agenda('cooler', pg_temp.d('d2'), pg_temp.d('d2'))), 'liberar devolve o dia');

-- membro de outro site não cria festa no Cooler
select pg_temp.como('00000000-0000-0000-0000-00000000e5e1');
select pg_temp.ok(pg_temp.erro_de($$insert into public.festas (site_id, dia, titulo) values ('cooler', pg_temp.hoje() + 120, 'Invasão')$$) like '%row-level security%',
                  'outro site não cria festa no Cooler');

-- ===================================================================
-- limite por conexão: 5 pedidos por dia
select pg_temp.como_visitante();
select set_config('request.headers', '{"x-forwarded-for": "203.0.113.9"}', true);
select public.pedir_data('cooler', pg_temp.hoje() + 50 + n, 'Pessoa ' || n, '519999910' || lpad(n::text, 2, '0')) from generate_series(1, 5) n;
select pg_temp.ok(pg_temp.erro_de($$select public.pedir_data('cooler', pg_temp.hoje() + 60, 'Sexta', '51999991099')$$) = 'muitos_pedidos', 'limite de 5 por conexão');

-- chegou o dia do evento: quem ainda esperava vence
select pg_temp.como_admin();
select set_config('request.headers', '', true);
update public.pedidos set dia = pg_temp.hoje() where whatsapp = '5551999991001';
select interno.avancar('cooler', pg_temp.hoje());
select pg_temp.ok((select status = 'expirado' from public.pedidos where whatsapp = '5551999991001'), 'pedido do próprio dia vence');

-- ===================================================================
-- parceiros
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
insert into public.parceiros (site_id, nome, logo, link) values ('cooler', 'Clube', 'cooler/abc.webp', 'https://instagram.com/clube/');
select pg_temp.ok(pg_temp.erro_de($$insert into public.parceiros (site_id, nome, logo) values ('cooler', 'X', 'outro-site/abc.webp')$$) is not null,
                  'logo precisa estar na pasta do próprio site');
select pg_temp.ok(pg_temp.erro_de($$insert into public.parceiros (site_id, nome, logo, link) values ('cooler', 'X', 'cooler/b.webp', 'javascript:alert(1)')$$) is not null,
                  'link só https');
select pg_temp.ok(pg_temp.erro_de($$insert into public.parceiros (site_id, nome, logo, logo_mono) values ('cooler', 'X', 'cooler/c.webp', 'outro-site/c-branca.webp')$$) is not null,
                  'versão branca também precisa estar na pasta do próprio site');
select pg_temp.como('00000000-0000-0000-0000-00000000e5e1');
select pg_temp.ok(pg_temp.erro_de($$insert into public.parceiros (site_id, nome, logo) values ('cooler', 'Invasor', 'cooler/x.webp')$$) like '%row-level security%',
                  'outro site não cadastra parceiro no Cooler');
select pg_temp.como_visitante();
select pg_temp.ok(pg_temp.erro_de('select * from public.parceiros') like '%permission denied%', 'visitante não lê a tabela de parceiros');
select pg_temp.ok((select count(*) = 1 from public.parceiros_publicos('cooler') where nome = 'Clube'), 'parceiros públicos pela função');

-- ===================================================================
-- endereço, mapa e valores das festas
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok(pg_temp.erro_de($$insert into public.festas (site_id, dia, titulo, mapa) values ('cooler', pg_temp.hoje() + 120, 'X', 'https://exemplo.com/maps')$$) is not null,
                  'mapa só aceita link do Google Maps');
select pg_temp.ok(pg_temp.erro_de($$insert into public.festas (site_id, dia, titulo, preco_antecipado) values ('cooler', pg_temp.hoje() + 120, 'X', -1)$$) is not null,
                  'valor não pode ser negativo');
insert into public.festas (site_id, dia, titulo, local, cidade, endereco, bairro, mapa, acesso, preco_antecipado, preco_porta) values
  ('cooler', pg_temp.hoje() + 121, 'Aberta', 'Celeiro', 'Osório', 'Rua A, 10', 'Centro', 'https://maps.app.goo.gl/abc', 'aberto', 25, 35),
  ('cooler', pg_temp.hoje() + 122, 'Fechada', 'Sítio', 'Osório', 'Estrada B, 900', 'Interior', 'https://maps.app.goo.gl/def', 'lista', 0, null);
select pg_temp.como_visitante();
select pg_temp.ok((select endereco = 'Rua A, 10, Centro' and mapa = 'https://maps.app.goo.gl/abc' and preco_antecipado = 25 and preco_porta = 35
                   from public.festas_publicas('cooler') where titulo = 'Aberta'), 'festa aberta mostra endereço, mapa e valores');
select pg_temp.ok((select endereco is null and mapa is null and local = 'Sítio' and cidade = 'Osório'
                   from public.festas_publicas('cooler') where titulo = 'Fechada'), 'festa só para convidados esconde endereço e mapa');

\echo
\echo TODOS OS TESTES PASSARAM
rollback;
