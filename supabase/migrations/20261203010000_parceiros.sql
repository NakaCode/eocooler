-- =====================================================================
-- Parceiros: logo + link, cadastrados pela dona no painel e mostrados no site.
-- As logos ficam no Storage (balde público "parceiros"), numa pasta por site:
--   parceiros/<site_id>/<arquivo>.webp|png
-- O painel já trata a imagem antes de enviar (corta as bordas, tira o fundo liso),
-- por isso só aceitamos webp/png pequenos.
-- =====================================================================

create table public.parceiros (
  id        uuid primary key default gen_random_uuid(),
  site_id   text not null references public.sites on delete cascade,
  nome      text not null check (length(nome) between 1 and 80),
  logo      text not null check (logo ~ '^[a-z0-9-]+/[A-Za-z0-9_-]+\.(webp|png)$'),
  -- versão em branco feita pelo painel (vaza o tom menor em selos e etiquetas);
  -- vazia quando a imagem tem fundo que não sai (foto, degradê): aí só o modo original
  logo_mono text check (logo_mono ~ '^[a-z0-9-]+/[A-Za-z0-9_-]+\.(webp|png)$'),
  link      text check (link ~ '^https://[^\s]+$' and length(link) <= 300),
  -- mono: logo em branco, combinando com o site; original: cores da marca sobre o fundo dela
  estilo    text not null default 'mono' check (estilo in ('mono', 'original')),
  fundo     text not null default '#11162a' check (fundo ~ '^#[0-9a-f]{6}$'),
  ordem     int  not null default 0,
  ativo     boolean not null default true,
  criado_em timestamptz not null default now(),
  check (split_part(logo, '/', 1) = site_id),
  check (split_part(logo_mono, '/', 1) = site_id)
);
create index parceiros_site on public.parceiros (site_id, ordem);

alter table public.parceiros enable row level security;
create policy "membro cuida dos parceiros" on public.parceiros
  for all to authenticated
  using (exists (select 1 from public.membros m where m.site_id = parceiros.site_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.membros m where m.site_id = parceiros.site_id and m.user_id = (select auth.uid())));
revoke all on public.parceiros from anon;

create function public.parceiros_publicos(p_site text)
returns table (nome text, logo text, logo_mono text, link text, estilo text, fundo text)
language sql stable security definer set search_path = '' as $$
  select p.nome, p.logo, p.logo_mono, p.link, p.estilo, p.fundo
    from public.parceiros p
   where p.site_id = p_site and p.ativo
   order by p.ordem, p.criado_em
$$;
revoke execute on function public.parceiros_publicos(text) from public;
grant execute on function public.parceiros_publicos(text) to anon, authenticated;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('parceiros', 'parceiros', true, 524288, array['image/webp', 'image/png'])
on conflict (id) do nothing;

-- leitura é pública (balde público); enviar e apagar, só membro do site da pasta
create policy "membro vê logos do site" on storage.objects
  for select to authenticated
  using (bucket_id = 'parceiros' and exists (
    select 1 from public.membros m where m.site_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())));

create policy "membro envia logo" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'parceiros' and exists (
    select 1 from public.membros m where m.site_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())));

create policy "membro apaga logo" on storage.objects
  for delete to authenticated
  using (bucket_id = 'parceiros' and exists (
    select 1 from public.membros m where m.site_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())));
