-- PASSO 2 (depois de rodar migrations/20261211000000_camera.sql): liga a câmera da
-- Colônia de Férias para TESTE, de agora até daqui a 3 horas, e devolve o código do QR.
-- Cole no SQL Editor do Supabase e rode. Mande o camera_codigo que aparecer.
update public.festas
   set camera_codigo = coalesce(camera_codigo, interno.novo_codigo()),
       moldura       = 'assets/molduras/colonia-de-ferias.webp',
       camera_abre   = now(),
       camera_fecha  = now() + interval '3 hours'
 where site_id = 'cooler' and dia = '2026-12-12'
returning titulo, camera_codigo;
