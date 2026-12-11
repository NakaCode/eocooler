-- SÓ PARA O SUPABASE LOCAL (config.toml). Nunca rode isto no projeto de verdade.
-- ---------------------------------------------------------------------
-- Conta de teste do painel LOCAL (só existe no Supabase local; nunca no projeto de verdade)
--   e-mail: dona@cooler.local
--   senha:  cooler-local-2026
-- Também dá para entrar por código: ele chega no Mailpit (http://127.0.0.1:55324).
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change,
                        email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
        'dona@cooler.local', extensions.crypt('cooler-local-2026', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'email',
        '{"sub":"11111111-1111-4111-8111-111111111111","email":"dona@cooler.local","email_verified":true}', now(), now(), now());
insert into public.membros (site_id, user_id) values ('cooler', '11111111-1111-4111-8111-111111111111');

-- Pedidos de exemplo: dois no mesmo dia (fila) e um em outro dia
select public.pedir_data('cooler', current_date + 23, 'Júlia (exemplo)', '51999990101', 'Casamentos', 'Tavares', 'Casamento no fim da tarde, uns 120 convidados.');
select public.pedir_data('cooler', current_date + 23, 'Rafael (exemplo)', '51999990102', 'Aniversários & confraternizações', 'Mostardas', 'Aniversário de 30 anos.');
select public.pedir_data('cooler', current_date + 37, 'Bianca (exemplo)', '51999990103', '15 anos', 'Capivari do Sul', null);

-- Festa de teste da câmera (oculta no site): http://localhost:5173/foto/?f=testecam23
insert into public.festas (site_id, dia, hora, titulo, selo, acesso, camera_codigo, moldura, camera_abre, camera_fecha)
values ('cooler', current_date + 200, '22:00', 'Festa de teste da câmera', 'Só no banco local', 'oculto',
        'testecam23', 'assets/molduras/teste.png', now() - interval '1 hour', now() + interval '30 days');
