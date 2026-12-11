-- Testes da câmera da festa. Rodam numa transação desfeita no fim (nada fica no banco).
--   docker exec -i supabase_db_cooler psql -U postgres -v ON_ERROR_STOP=1 -f - < supabase/tests/camera.sql
\set QUIET on
begin;

-- ---------- utilidades (as mesmas de agenda.sql) ----------
create function pg_temp.ok(cond boolean, nome text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FALHOU: %', nome; end if;
  raise notice 'ok  %', nome;
end $$;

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

-- uma festa por situação da câmera (dias distantes, para não esbarrar no seed)
insert into public.festas (site_id, dia, titulo, endereco, camera_codigo, moldura, camera_abre, camera_fecha) values
  ('cooler', pg_temp.hoje() + 150, 'Aberta',    'Rua Secreta, 1', 'testecam23', 'assets/molduras/teste.png', now() - interval '1 hour', now() + interval '1 hour'),
  ('cooler', pg_temp.hoje() + 151, 'Antes',     null, 'testeantes', null, now() + interval '1 hour', now() + interval '2 hours'),
  ('cooler', pg_temp.hoje() + 152, 'Fechada',   null, 'testefecha', null, now() - interval '2 hours', now() - interval '1 hour'),
  ('cooler', pg_temp.hoje() + 153, 'Lotada',    null, 'testerapaz', null, now() - interval '1 hour', now() + interval '1 hour'),
  ('cooler', pg_temp.hoje() + 154, 'Desligada', null, 'testenada2', null, null, null);

-- ids das festas, legíveis por qualquer papel durante o teste
create temp table t (chave text primary key, valor text);
grant all on t to anon, authenticated;
insert into t select camera_codigo, id::text from public.festas where camera_codigo like 'teste%';
create function pg_temp.id(codigo text) returns text language sql as $$ select valor from t where chave = codigo $$;
create function pg_temp.valor(k text) returns text language sql as $$ select valor from t where chave = k $$;
create function pg_temp.guarda(k text, v text) returns void language sql as $$
  insert into t values (k, v) on conflict (chave) do update set valor = excluded.valor $$;
create function pg_temp.foto(codigo text, arquivo text, site text default 'cooler') returns text language sql as $$
  select format('%s/%s/%s', site, pg_temp.id(codigo), arquivo) $$;
create function pg_temp.envia(nome text) returns text language sql as $$
  select pg_temp.erro_de(format($q$insert into storage.objects (bucket_id, name) values ('fotos', %L)$q$, nome)) $$;

-- teto baixo para testar a lotação: a festa "Lotada" já tem 2 fotos (e miniaturas não contam)
update public.sites set fotos_teto = 2 where id = 'cooler';
insert into storage.objects (bucket_id, name) values
  ('fotos', pg_temp.foto('testerapaz', '1765500000001-aaaaaa.jpg')),
  ('fotos', pg_temp.foto('testerapaz', '1765500000002-bbbbbb.jpg'));

-- ===================================================================
-- regras das colunas (como dono do banco)
select pg_temp.ok(pg_temp.erro_de($$update public.festas set camera_fecha = null where camera_codigo = 'testecam23'$$) is not null,
                  'abre sem fecha é recusado');
select pg_temp.ok(pg_temp.erro_de($$update public.festas set camera_fecha = camera_abre - interval '1 minute' where camera_codigo = 'testecam23'$$) is not null,
                  'fecha antes de abrir é recusado');
select pg_temp.ok(pg_temp.erro_de($$update public.festas set camera_codigo = 'curto' where camera_codigo = 'testecam23'$$) is not null,
                  'código fora do formato é recusado');
select pg_temp.ok(pg_temp.erro_de($$update public.festas set camera_codigo = 'testeloiro' where camera_codigo = 'testecam23'$$) is not null,
                  'código com letra confundível (l, o, i) é recusado');
select pg_temp.ok(pg_temp.erro_de($$update public.festas set moldura = 'https://x.com/a.png' where camera_codigo = 'testecam23'$$) is not null,
                  'moldura fora de assets/molduras é recusada');
select pg_temp.ok(pg_temp.erro_de($$update public.festas set moldura = 'assets/molduras/colonia-de-ferias.webp' where camera_codigo = 'testeantes'$$) is null,
                  'moldura em webp é aceita');
select pg_temp.ok(pg_temp.erro_de($$update public.festas set moldura = 'assets/molduras/a.gif' where camera_codigo = 'testeantes'$$) is not null,
                  'moldura em outro formato é recusada');
select pg_temp.ok((select fotos_teto = 1000 and fotos_dias = 15 from public.sites where id = 'outro-site'),
                  'site novo nasce com teto 1000 e 15 dias');
select pg_temp.ok((select not public and file_size_limit = 1048576 and allowed_mime_types = array['image/jpeg']
                     from storage.buckets where id = 'fotos'), 'balde fotos é privado, 1 MiB, só JPEG');

-- ===================================================================
select pg_temp.como_visitante();

select pg_temp.ok((select count(*) from public.camera_festa('naoexiste2')) = 0, 'código inexistente não devolve nada');
select pg_temp.ok((select count(*) from public.camera_festa('testenada2')) = 0, 'câmera desligada não devolve nada');
select pg_temp.ok((select situacao = 'aberta' and titulo = 'Aberta' and moldura = 'assets/molduras/teste.png'
                     and festa_id::text = pg_temp.id('testecam23') and site_id = 'cooler'
                     from public.camera_festa('testecam23')), 'câmera aberta');
select pg_temp.ok((select situacao from public.camera_festa('testeantes')) = 'antes', 'câmera antes de abrir');
select pg_temp.ok((select situacao from public.camera_festa('testefecha')) = 'fechada', 'câmera fechada');
select pg_temp.ok((select situacao from public.camera_festa('testerapaz')) = 'lotada', 'lotada quando chega no teto');
select pg_temp.ok(pg_get_function_result('public.camera_festa(text)'::regprocedure) !~ '(endereco|bairro|mapa)',
                  'camera_festa não expõe endereço');

-- envio do convidado
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testecam23', '1765500000000-abc123.jpg')) is null, 'visitante envia foto na festa aberta');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testecam23', 'mini/1765500000000-abc123.jpg')) is null, 'visitante envia miniatura');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testecam23', '1765500000003-xyz789--fulano.da_silva.jpg')) is null, 'nome com @ aceito');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testefecha', '1765500000000-abc123.jpg')) is not null, 'recusa festa fechada');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testeantes', '1765500000000-abc123.jpg')) is not null, 'recusa festa antes de abrir');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testerapaz', '1765500000000-abc123.jpg')) is not null, 'recusa festa lotada');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testenada2', '1765500000000-abc123.jpg')) is not null, 'recusa festa com câmera desligada');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testecam23', '1765500000000-abc123.jpg', 'outro-site')) is not null, 'recusa site errado na pasta');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testecam23', '../x.jpg')) is not null
                  and pg_temp.envia(pg_temp.foto('testecam23', '1765500000000-abc123.png')) is not null
                  and pg_temp.envia(pg_temp.foto('testecam23', 'mini/mini/1765500000000-abc123.jpg')) is not null
                  and pg_temp.envia(pg_temp.foto('testecam23', '1765500000000-ABC123.jpg')) is not null
                  and pg_temp.envia('cooler/nao-e-uuid/1765500000000-abc123.jpg') is not null,
                  'recusa nome fora do padrão');
select pg_temp.ok(pg_temp.erro_de($$insert into storage.objects (bucket_id, name) values ('parceiros', 'cooler/x.png')$$) is not null,
                  'visitante não envia para outro balde');
select pg_temp.ok((select count(*) from storage.objects where bucket_id = 'fotos') = 0, 'visitante não lê fotos');
select pg_temp.ok((select count(*) from (select 1 from storage.objects where bucket_id = 'fotos' for update) x) = 0
                  and pg_temp.erro_de($$update storage.objects set name = name where bucket_id = 'fotos'$$) is null
                  and pg_temp.erro_de($$delete from storage.objects where bucket_id = 'fotos'$$) is null,
                  'visitante não troca nem apaga (nada visível)');

-- teto: miniaturas contam à parte, com o mesmo teto
select pg_temp.como_admin();
insert into storage.objects (bucket_id, name) values ('fotos', pg_temp.foto('testerapaz', 'mini/1765500000001-aaaaaa.jpg'));
select pg_temp.como_visitante();
select pg_temp.ok((select situacao from public.camera_festa('testecam23')) = 'lotada', 'a aberta lota com 2 fotos (teto 2)');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testerapaz', 'mini/1765500000002-bbbbbb.jpg')) is null, 'miniatura entra enquanto há vaga de miniatura');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testerapaz', 'mini/1765500000004-cccccc.jpg')) is not null, 'miniatura também tem teto');

-- ===================================================================
-- dona do site
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok((select count(*) from storage.objects where bucket_id = 'fotos') = 7, 'membro vê as fotos do site');
delete from storage.objects where bucket_id = 'fotos' and name = pg_temp.foto('testecam23', '1765500000000-abc123.jpg');
select pg_temp.como_admin();
select pg_temp.ok(not exists (select 1 from storage.objects where name = pg_temp.foto('testecam23', '1765500000000-abc123.jpg')),
                  'membro apaga foto');

-- dona de outro site
select pg_temp.como('00000000-0000-0000-0000-00000000e5e1');
select pg_temp.ok((select count(*) from storage.objects where bucket_id = 'fotos') = 0, 'outro site não vê as fotos');
delete from storage.objects where bucket_id = 'fotos';
select pg_temp.como_admin();
select pg_temp.ok((select count(*) from storage.objects where bucket_id = 'fotos') = 6, 'outro site não apaga as fotos');

-- ===================================================================
-- painel: aba Fotos (20261211010000_camera_painel.sql)
-- festas extras: uma com hora e sem câmera, outra sem hora
insert into public.festas (site_id, dia, hora, titulo) values
  ('cooler', '2027-03-06', '22:00', 'Com hora'),
  ('cooler', '2027-03-13', null, 'Sem hora');
insert into t select titulo, id::text from public.festas where titulo in ('Com hora', 'Sem hora');

select pg_temp.como_visitante();
select pg_temp.ok(pg_temp.erro_de($$select * from public.painel_fotos('cooler')$$) like '%permission denied%', 'visitante não chama painel_fotos');
select pg_temp.ok(pg_temp.erro_de(format($$select public.ligar_camera(%L)$$, pg_temp.id('Com hora'))) like '%permission denied%', 'visitante não liga câmera');

select pg_temp.como('00000000-0000-0000-0000-00000000e5e1');
select pg_temp.ok(pg_temp.erro_de($$select * from public.painel_fotos('cooler')$$) = 'sem_permissao', 'outro site não vê painel_fotos');
select pg_temp.ok(pg_temp.erro_de(format($$select public.ligar_camera(%L)$$, pg_temp.id('Com hora'))) = 'sem_permissao', 'outro site não liga câmera');
select pg_temp.ok(pg_temp.erro_de(format($$select public.desligar_camera(%L)$$, pg_temp.id('testecam23'))) = 'sem_permissao', 'outro site não desliga câmera');

select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok((select fotos = 1 from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('testecam23')), 'contagem ignora miniaturas');
select pg_temp.ok((select fotos = 2 and apaga_em = dia + 15 from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('testerapaz')),
                  'apaga_em = dia + fotos_dias');
select pg_temp.ok((select count(*) from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('Com hora')) = 0,
                  'festa sem câmera e sem fotos não aparece');
select pg_temp.guarda('cod-com-hora', public.ligar_camera(pg_temp.id('Com hora')::uuid));
select pg_temp.ok(pg_temp.valor('cod-com-hora') ~ '^[a-hjkmnp-z2-9]{10}$', 'ligar_camera gera código');
select pg_temp.ok((select camera_abre = '2027-03-06 21:00-03' and camera_fecha = '2027-03-07 14:00-03'
                     from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('Com hora')),
                  'ligar_camera usa 1 h antes e 14h do dia seguinte');
select public.ligar_camera(pg_temp.id('Sem hora')::uuid);
select pg_temp.ok((select camera_abre = '2027-03-13 21:00-03' from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('Sem hora')),
                  'festa sem hora abre às 21h');
-- (dois comandos: dentro do mesmo comando a leitura não vê o update da função)
select pg_temp.guarda('cod-de-novo', public.ligar_camera(pg_temp.id('Com hora')::uuid, '2027-03-06 20:00-03', '2027-03-07 06:00-03'));
select pg_temp.ok(pg_temp.valor('cod-de-novo') = pg_temp.valor('cod-com-hora')
                  and (select camera_abre = '2027-03-06 20:00-03' and camera_fecha = '2027-03-07 06:00-03'
                         from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('Com hora')),
                  'ligar_camera com horários escolhidos mantém o código');
select pg_temp.ok(pg_temp.erro_de(format($$select public.ligar_camera(%L, '2027-03-07 06:00-03', '2027-03-06 20:00-03')$$, pg_temp.id('Com hora'))) is not null,
                  'fechar antes de abrir é recusado');
select public.desligar_camera(pg_temp.id('Com hora')::uuid);
select pg_temp.ok((select camera_abre is null and camera_fecha is null and camera_codigo = pg_temp.valor('cod-com-hora')
                     from public.painel_fotos('cooler') where festa_id::text = pg_temp.id('Com hora')),
                  'desligar mantém o código e a festa segue na lista');


-- ===================================================================
-- limpeza automática (20261211020000_limpeza_fotos.sql)
select pg_temp.como_admin();
create function pg_temp.como_servico() returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
end $$;
grant execute on all functions in schema pg_temp to service_role;
grant all on t to service_role;
insert into public.festas (site_id, dia, titulo) values
  ('cooler', pg_temp.hoje() - 16, 'Velha'),
  ('cooler', pg_temp.hoje() - 14, 'Recente');
insert into t select titulo, id::text from public.festas where titulo in ('Velha', 'Recente');
insert into storage.objects (bucket_id, name) values
  ('fotos', format('cooler/%s/1765500000003-cccccc.jpg', pg_temp.id('Velha'))),
  ('fotos', format('cooler/%s/mini/1765500000003-cccccc.jpg', pg_temp.id('Velha'))),
  ('fotos', format('cooler/%s/1765500000004-dddddd.jpg', pg_temp.id('Recente'))),
  ('fotos', 'cooler/11111111-2222-4333-8444-555555555555/1765500000005-eeeeee.jpg');

select pg_temp.como_visitante();
select pg_temp.ok(pg_temp.erro_de('select * from public.fotos_vencidas()') like '%permission denied%', 'anon não chama fotos_vencidas');
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok(pg_temp.erro_de('select * from public.fotos_vencidas()') like '%permission denied%', 'authenticated não chama fotos_vencidas');
select pg_temp.como_servico();
select pg_temp.ok((select count(*) from public.fotos_vencidas() where pasta = 'cooler/' || pg_temp.id('Velha')) = 1,
                  'festa de 16 dias atrás vence (uma vez, com as miniaturas)');
select pg_temp.ok(not exists (select 1 from public.fotos_vencidas() where pasta = 'cooler/' || pg_temp.id('Recente')), 'festa de 14 dias atrás não vence');
select pg_temp.ok(exists (select 1 from public.fotos_vencidas() where pasta = 'cooler/11111111-2222-4333-8444-555555555555'), 'pasta de festa apagada vence');
select pg_temp.ok(not exists (select 1 from public.fotos_vencidas() where pasta = 'cooler/' || pg_temp.id('testerapaz')), 'festa futura não vence');
select pg_temp.como_admin();
update public.sites set fotos_dias = 20 where id = 'cooler';
select pg_temp.como_servico();
select pg_temp.ok(not exists (select 1 from public.fotos_vencidas() where pasta = 'cooler/' || pg_temp.id('Velha')), 'fotos_dias do site manda no prazo');


-- ===================================================================
-- ajustes da revisão (20261212000000_camera_ajustes.sql)
select pg_temp.como_admin();
update public.sites set fotos_teto = 10 where id = 'cooler';
insert into public.festas (site_id, dia, titulo, camera_codigo, camera_abre, camera_fecha)
values ('cooler', pg_temp.hoje() + 160, 'Ajustes', 'testeajus2', now() - interval '1 hour', now() + interval '1 hour');
insert into t select camera_codigo, id::text from public.festas where camera_codigo = 'testeajus2';

-- miniatura só da foto que já chegou
select pg_temp.como_visitante();
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testeajus2', 'mini/1765500000010-aaaaaa.jpg')) is not null, 'miniatura sem a foto é recusada');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testeajus2', '1765500000010-aaaaaa.jpg')) is null
                  and pg_temp.envia(pg_temp.foto('testeajus2', 'mini/1765500000010-aaaaaa.jpg')) is null,
                  'miniatura da foto que chegou é aceita');

-- orçamento de espaço por festa (sites.fotos_mb)
select pg_temp.como_admin();
insert into storage.objects (bucket_id, name) values ('fotos', pg_temp.foto('testeajus2', '1765500000011-bbbbbb.jpg'));
update public.sites set fotos_mb = 10 where id = 'cooler';
insert into storage.objects (bucket_id, name, metadata)
values ('fotos', pg_temp.foto('testeajus2', '1765500000012-cccccc.jpg'), jsonb_build_object('size', 9 * 1048576));
select pg_temp.como_visitante();
select pg_temp.ok((select situacao from public.camera_festa('testeajus2')) = 'aberta', 'abaixo do orçamento segue aberta');
select pg_temp.como_admin();
update storage.objects set metadata = jsonb_build_object('size', 10 * 1048576) where name = pg_temp.foto('testeajus2', '1765500000012-cccccc.jpg');
select pg_temp.como_visitante();
select pg_temp.ok((select situacao from public.camera_festa('testeajus2')) = 'lotada', 'orçamento de espaço cheio lota a câmera');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testeajus2', '1765500000013-dddddd.jpg')) is not null, 'foto recusada com o orçamento cheio');
select pg_temp.ok(pg_temp.envia(pg_temp.foto('testeajus2', 'mini/1765500000011-bbbbbb.jpg')) is not null, 'miniatura também respeita o orçamento');

-- festa com fotos não some (as fotos iriam junto sem a dona saber)
select pg_temp.como('00000000-0000-0000-0000-00000000d0a1');
select pg_temp.ok(pg_temp.erro_de(format($$delete from public.festas where id = %L$$, pg_temp.id('testeajus2'))) = 'festa_com_fotos',
                  'festa com fotos não pode ser apagada');
select pg_temp.guarda('apagar-sem-hora', coalesce(pg_temp.erro_de(format($$delete from public.festas where id = %L$$, pg_temp.id('Sem hora'))), 'ok'));
select pg_temp.ok(pg_temp.valor('apagar-sem-hora') = 'ok' and not exists (select 1 from public.festas where id::text = pg_temp.id('Sem hora')),
                  'festa sem fotos pode ser apagada');

\echo
\echo TODOS OS TESTES PASSARAM
rollback;
