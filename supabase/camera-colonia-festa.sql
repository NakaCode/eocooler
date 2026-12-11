-- PASSO FINAL (depois do teste no celular): deixa a câmera da Colônia de Férias no horário
-- da festa: abre 12/12 às 21h e fecha 13/12 às 14h (horário de Brasília). O código do QR não muda.
update public.festas
   set camera_abre  = '2026-12-12 21:00-03',
       camera_fecha = '2026-12-13 14:00-03'
 where site_id = 'cooler' and dia = '2026-12-12'
returning titulo, camera_codigo, camera_abre, camera_fecha;
