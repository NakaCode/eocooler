-- Dados de exemplo para o Supabase LOCAL (copiados de js/dados.js).
insert into public.sites (id, nome) values ('cooler', 'É o Cooler');

insert into public.festas (site_id, dia, hora, titulo, selo, detalhe, local, cidade, acesso, ingressos, post) values
  ('cooler', '2026-12-19', '22:30', 'Saideira do Celeiro', null, 'A última do ano. Pagode dos Reis ao vivo + DJ Larissa do Cooler.', 'Celeiro Casa de Festas e Eventos', 'Capivari do Sul', 'aberto', array['Antecipado R$ 25', 'Na hora R$ 35']::text[], 'p/Df2rzb3zgSC'),
  ('cooler', '2026-12-12', '22:00', 'Colônia de Férias', '22ª edição do Cooler', 'Edição temática: use e abuse da criatividade. Copa funcionando no local.', 'Boteco Brahma', 'Mostardas', 'lista', array['1º lote R$ 20 (até 10/12)', '2º lote R$ 25']::text[], 'p/DfzjwFhxzQF'),
  ('cooler', '2026-11-21', '23:00', 'AfterZinho', null, null, 'Associação de Moradores da Vila Norte', 'Mostardas', 'aberto', '{}', 'p/DfFTcAIR1Qu'),
  ('cooler', '2026-11-07', '23:00', 'Embarque Imediato', null, null, 'Clube Tavarense', 'Tavares', 'aberto', '{}', 'p/DecvdtCxM7Q'),
  ('cooler', '2026-10-31', '23:00', 'Pagofunk do Ajax · Halloween', null, 'Com Grupo Toma Samba.', 'Clube Tavarense', 'Tavares', 'aberto', '{}', 'p/DfBVO8FoAAR'),
  ('cooler', '2026-09-26', '23:00', 'Pagofunk', null, 'Com Pagode na Real.', 'Clube Juventus', 'Tavares', 'aberto', '{}', 'p/Dcd7nE3RCWv'),
  ('cooler', '2026-08-15', '23:00', 'Retrozinho · Parte IV', null, 'Músicas dos anos 2000 a 2026.', 'Clube Tavarense', 'Tavares', 'aberto', '{}', 'p/DbCGEs1RMrS'),
  ('cooler', '2026-06-27', null, 'Festa Junina do Cooler', null, null, 'Clube Tavarense', 'Tavares', 'lista', '{}', 'p/DZWFIYIRs1T'),
  ('cooler', '2026-05-30', '23:00', 'AfterZinho Pós Ginásio', null, null, 'Associação da Vila Norte', 'Mostardas', 'aberto', '{}', 'p/DYzfyUcx11j'),
  ('cooler', '2026-03-06', '23:00', 'AfterZinho · Parte 4', null, null, 'Associação de Moradores da Vila Norte', 'Mostardas', 'aberto', '{}', 'p/DU9AeDCEbkx'),
  ('cooler', '2026-02-06', null, 'AfterZinho Summer Vibes', null, null, 'Clube SABM', null, 'aberto', '{}', 'p/DTyxtXIkZfj'),
  ('cooler', '2026-01-16', '23:30', 'Retrozinho · Parte III', null, null, 'Clube SABM', null, 'aberto', '{}', 'reel/DRUjzqjER0A');

