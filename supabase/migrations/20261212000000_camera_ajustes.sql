-- Ajustes da câmera da festa depois da revisão. Rodar depois de 20261211020000_limpeza_fotos.sql.
--  1. Miniatura só entra se a foto dela já estiver no balde. Antes, uma "miniatura" podia
--     ser qualquer arquivo de até 1 MiB e dobrava o espaço que um link vazado ocupava.
--  2. Orçamento de espaço por festa (sites.fotos_mb, padrão 400 MB): passou disso, a câmera
--     lota. O plano gratuito do Supabase tem 1 GB para tudo (agenda e logos inclusive).
--  3. Festa com fotos não pode ser apagada: as fotos sumiriam do painel e a limpeza do dia
--     seguinte apagaria tudo sem a dona saber. Primeiro baixa e apaga as fotos na aba Fotos.

alter table public.sites
  add column fotos_mb int not null default 400 check (fotos_mb between 10 and 900);

-- quanto espaço (bytes) a festa já ocupa, fotos e miniaturas juntas
create function interno.bytes_na_pasta(p_site text, p_festa uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(coalesce((o.metadata->>'size')::bigint, 0)), 0)::bigint
    from storage.objects o
   where o.bucket_id = 'fotos'
     and o.name like p_site || '/' || p_festa || '/%'
$$;

-- a festa ainda cabe? (teto de fotos e orçamento de espaço)
create function interno.camera_cabe(f public.festas) returns boolean
language sql stable security definer set search_path = '' as $$
  select interno.fotos_na_pasta(f.site_id, f.id, false) < s.fotos_teto
     and interno.bytes_na_pasta(f.site_id, f.id) < s.fotos_mb::bigint * 1048576
    from public.sites s
   where s.id = f.site_id
$$;

create or replace function interno.situacao_camera(f public.festas) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when f.camera_abre is null then null
    when now() < f.camera_abre then 'antes'
    when now() >= f.camera_fecha then 'fechada'
    when not interno.camera_cabe(f) then 'lotada'
    else 'aberta'
  end
$$;

create or replace function public.foto_permitida(p_nome text) returns boolean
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
  -- miniatura: só a de uma foto que já chegou (o nome é único, então no máximo uma por foto),
  -- e só se ainda houver espaço; o teto de fotos não vale para ela (a foto já contou)
  if m[3] is not null then
    return interno.bytes_na_pasta(f.site_id, f.id) < (select s.fotos_mb from public.sites s where s.id = f.site_id)::bigint * 1048576
       and exists (select 1 from storage.objects o
                    where o.bucket_id = 'fotos' and o.name = replace(p_nome, '/mini/', '/'));
  end if;
  return interno.camera_cabe(f);
end $$;

create function interno.festa_sem_fotos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from storage.objects o
              where o.bucket_id = 'fotos' and o.name like old.site_id || '/' || old.id || '/%') then
    perform interno.erro('festa_com_fotos');
  end if;
  return old;
end $$;

create trigger festa_sem_fotos before delete on public.festas
  for each row execute function interno.festa_sem_fotos();

revoke execute on function interno.bytes_na_pasta(text, uuid)   from public, anon, authenticated;
revoke execute on function interno.camera_cabe(public.festas)   from public, anon, authenticated;
revoke execute on function interno.festa_sem_fotos()            from public, anon, authenticated;
