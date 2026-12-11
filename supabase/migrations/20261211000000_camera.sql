-- =====================================================================
-- Câmera da festa: um QR no telão abre foto/?f=<código>, o convidado tira
-- a foto com a moldura da festa e ela vai para o balde privado "fotos".
--
-- Regras:
--   * A câmera de uma festa tem um horário (camera_abre .. camera_fecha).
--     Fora dele ninguém envia. Quem decide é o relógio do banco, nunca o do celular.
--   * O convidado não tem login: só pode ENVIAR (nunca ler, listar, trocar ou
--     apagar), e só para a pasta de uma festa com a câmera aberta.
--   * Caminho: <site>/<festa_id>/<arquivo>.jpg e <site>/<festa_id>/mini/<arquivo>.jpg
--     arquivo = <milissegundos>-<6 letras>[--<instagram>].jpg
--   * Teto por festa (sites.fotos_teto): fotos e miniaturas contam cada uma à parte,
--     para um link vazado não encher o espaço.
--   * Só a dona (membro do site) vê, baixa e apaga as fotos.
-- =====================================================================

alter table public.sites
  add column fotos_teto int not null default 1000 check (fotos_teto between 1 and 10000),
  -- dias depois da festa em que as fotos se apagam sozinhas
  add column fotos_dias int not null default 15 check (fotos_dias between 1 and 90);

alter table public.festas
  add column camera_abre   timestamptz,
  add column camera_fecha  timestamptz,
  -- vai no QR; mesmo alfabeto de interno.novo_codigo() (sem 0/o, 1/l/i)
  add column camera_codigo text unique check (camera_codigo ~ '^[a-hjkmnp-z2-9]{10}$'),
  -- arquivo da moldura dentro do site (PNG ou WebP 1080x1920 com o miolo transparente)
  add column moldura       text check (moldura ~ '^assets/molduras/[a-z0-9-]+\.(png|webp)$'),
  add constraint festas_camera_horario check (
    (camera_abre is null) = (camera_fecha is null) and (camera_fecha is null or camera_fecha > camera_abre));

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- quantas fotos (ou miniaturas) a festa já tem
create function interno.fotos_na_pasta(p_site text, p_festa uuid, p_mini boolean) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from storage.objects o
   where o.bucket_id = 'fotos'
     and o.name like p_site || '/' || p_festa || '/%'
     and (o.name like p_site || '/' || p_festa || '/mini/%') = p_mini
$$;

-- antes / aberta / fechada / lotada (null = câmera desligada)
create function interno.situacao_camera(f public.festas) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when f.camera_abre is null then null
    when now() < f.camera_abre then 'antes'
    when now() >= f.camera_fecha then 'fechada'
    when interno.fotos_na_pasta(f.site_id, f.id, false) >= (select s.fotos_teto from public.sites s where s.id = f.site_id) then 'lotada'
    else 'aberta'
  end
$$;

-- O que a página da câmera precisa saber. Nada de endereço: o link circula por QR.
create function public.camera_festa(p_codigo text)
returns table (festa_id uuid, site_id text, titulo text, selo text, dia date, hora time, moldura text,
               camera_abre timestamptz, camera_fecha timestamptz, situacao text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.site_id, f.titulo, f.selo, f.dia, f.hora, f.moldura, f.camera_abre, f.camera_fecha,
         interno.situacao_camera(f)
    from public.festas f
   where f.camera_codigo = p_codigo and f.camera_abre is not null
$$;

-- A política de envio chama isto. Fica em public porque o visitante (anon) não
-- enxerga o schema interno; só devolve sim/não.
create function public.foto_permitida(p_nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  m text[] := regexp_match(p_nome, '^([a-z0-9-]+)/([0-9a-f-]{36})/(mini/)?[0-9]{13}-[a-z0-9]{6}(--[a-z0-9._]{1,30})?\.jpg$');
  f public.festas;
begin
  if m is null then return false; end if;
  select * into f from public.festas where id::text = m[2] and site_id = m[1];
  if not found or f.camera_abre is null or now() < f.camera_abre or now() >= f.camera_fecha then
    return false;
  end if;
  return interno.fotos_na_pasta(f.site_id, f.id, m[3] is not null)
         < (select s.fotos_teto from public.sites s where s.id = f.site_id);
end $$;

revoke execute on function interno.fotos_na_pasta(text, uuid, boolean) from public, anon, authenticated;
revoke execute on function interno.situacao_camera(public.festas)    from public, anon, authenticated;
revoke execute on function public.camera_festa(text)                 from public, anon, authenticated;
revoke execute on function public.foto_permitida(text)               from public, anon, authenticated;
grant execute on function public.camera_festa(text)   to anon, authenticated;
grant execute on function public.foto_permitida(text) to anon, authenticated;

-- convidado: só envia (sem update: não troca foto de ninguém)
create policy "convidado envia foto" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'fotos' and public.foto_permitida(name));

-- dona: vê, baixa e apaga as fotos das festas do próprio site
create policy "membro vê fotos do site" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and exists (
    select 1 from public.membros m where m.site_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())));

create policy "membro apaga fotos do site" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and exists (
    select 1 from public.membros m where m.site_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())));
