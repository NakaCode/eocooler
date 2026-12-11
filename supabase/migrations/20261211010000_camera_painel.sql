-- Câmera da festa no painel (aba Fotos): a dona vê as festas com câmera, quantas
-- fotos cada uma tem e quando elas se apagam, e liga ou desliga a câmera.
-- Rodar depois de 20261211000000_camera.sql.

-- Festas que já tiveram câmera (ou que têm fotos), da mais nova para a mais antiga.
create function public.painel_fotos(p_site text)
returns table (festa_id uuid, titulo text, dia date, hora time, camera_abre timestamptz,
               camera_fecha timestamptz, camera_codigo text, fotos int, apaga_em date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform interno.exigir_membro(p_site);
  return query
    select f.id, f.titulo, f.dia, f.hora, f.camera_abre, f.camera_fecha, f.camera_codigo,
           n.fotos, f.dia + s.fotos_dias
      from public.festas f
      join public.sites s on s.id = f.site_id
     cross join lateral (select interno.fotos_na_pasta(f.site_id, f.id, false) as fotos) n
     where f.site_id = p_site
       and (f.camera_codigo is not null or n.fotos > 0)
     order by f.dia desc;
end $$;

-- Liga a câmera. Sem horários: abre 1 h antes da festa (sem hora: 21h) e fecha às 14h
-- do dia seguinte, no fuso do site. Gera o código do QR na primeira vez e depois mantém.
create function public.ligar_camera(p_festa uuid, p_abre timestamptz default null, p_fecha timestamptz default null)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  f public.festas;
  fuso text;
  codigo text;
begin
  select * into f from public.festas where id = p_festa;
  if not found or not interno.eh_membro(f.site_id) then perform interno.erro('sem_permissao'); end if;
  select s.fuso into fuso from public.sites s where s.id = f.site_id;
  update public.festas
     set camera_codigo = coalesce(camera_codigo, interno.novo_codigo()),
         camera_abre   = coalesce(p_abre,  ((f.dia + coalesce(f.hora, time '22:00')) - interval '1 hour') at time zone fuso),
         camera_fecha  = coalesce(p_fecha, ((f.dia + 1) + time '14:00') at time zone fuso)
   where id = p_festa
  returning camera_codigo into codigo;
  return codigo;
end $$;

-- Desliga: ninguém mais envia foto. O código e as fotos ficam.
create function public.desligar_camera(p_festa uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_site text;
begin
  select site_id into v_site from public.festas where id = p_festa;
  if v_site is null or not interno.eh_membro(v_site) then perform interno.erro('sem_permissao'); end if;
  update public.festas set camera_abre = null, camera_fecha = null where id = p_festa;
end $$;

revoke execute on function public.painel_fotos(text)                             from public, anon, authenticated;
revoke execute on function public.ligar_camera(uuid, timestamptz, timestamptz)   from public, anon, authenticated;
revoke execute on function public.desligar_camera(uuid)                          from public, anon, authenticated;
grant execute on function public.painel_fotos(text)                           to authenticated;
grant execute on function public.ligar_camera(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.desligar_camera(uuid)                        to authenticated;
