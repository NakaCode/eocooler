-- Limpeza automática das fotos da câmera da festa.
-- Diz quais pastas do balde "fotos" já podem ir embora: a festa foi apagada, ou já
-- passaram os `sites.fotos_dias` depois do dia da festa (no fuso do site).
-- Quem apaga é scripts/limpar-fotos.mjs, uma vez por dia no GitHub Actions, com a chave
-- secreta (que só existe nos segredos do GitHub). Rodar depois de 20261211010000_camera_painel.sql.

create function public.fotos_vencidas() returns table (pasta text)
language sql stable security definer set search_path = '' as $$
  select distinct p.pasta
    from (select split_part(o.name, '/', 1) as site,
                 split_part(o.name, '/', 2) as festa,
                 split_part(o.name, '/', 1) || '/' || split_part(o.name, '/', 2) as pasta
            from storage.objects o
           where o.bucket_id = 'fotos') p
    left join public.festas f on f.site_id = p.site and f.id::text = p.festa
    left join public.sites s on s.id = f.site_id
   where f.id is null
      or f.dia + s.fotos_dias < interno.hoje(s)
   order by 1
$$;

revoke execute on function public.fotos_vencidas() from public, anon, authenticated;
grant execute on function public.fotos_vencidas() to service_role;
