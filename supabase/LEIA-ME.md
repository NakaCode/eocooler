# Agenda, painel e parceiros: o banco (Supabase)

O site continua estático no GitHub Pages. A agenda (dias livres/ocupados, fila de pedidos),
as festas da casa e os parceiros vêm de um banco Supabase **na conta da Garatu Labz**.
A dona do site entra no painel (`/admin/`) com e-mail e senha do próprio painel. Não é preciso
nenhuma conta dela em outro serviço (Google, Instagram etc.).

| Arquivo | O que é |
|---|---|
| `migrations/20261203000000_agenda.sql` | tabelas, regras da fila (24 h, ordem de chegada), permissões e funções |
| `migrations/20261203010000_parceiros.sql` | parceiros + balde de logos no Storage |
| `migrations/20261211000000_camera.sql` | câmera da festa: horários, código do QR, balde privado `fotos` e quem pode enviar |
| `migrations/20261211010000_camera_painel.sql` | aba Fotos do painel: lista das festas com câmera, ligar e desligar a câmera |
| `migrations/20261211020000_limpeza_fotos.sql` | limpeza automática: quais pastas de fotos já venceram (só a chave secreta chama) |
| `migrations/20261212000000_camera_ajustes.sql` | ajustes da câmera: miniatura só da foto que chegou, orçamento de espaço por festa (`sites.fotos_mb`, 400 MB) e festa com fotos não pode ser apagada |
| `seed.sql` | o site "cooler" + as festas que estavam em `js/dados.js` (pode rodar no projeto de verdade) |
| `seed-local.sql` | conta de teste e pedidos de exemplo, **só para o banco local** |
| `tests/agenda.sql` | 55 testes das regras (rodam numa transação desfeita) |
| `tests/camera.sql` | testes da câmera da festa (idem) |
| `templates/codigo.html` | e-mail com o código de entrada do painel |
| `config.toml` | só para o Supabase **local** (portas 553xx) |

## Colocar no ar (uma vez)

1. Em supabase.com, crie um projeto (região **South America (São Paulo)**). Guarde a senha do banco num lugar seu.
2. Aplique as migrações. Pelo terminal, na pasta do site:
   ```
   npx supabase login
   npx supabase link --project-ref <id-do-projeto>
   npx supabase db push
   ```
   (Ou cole os dois arquivos de `migrations/`, em ordem, no SQL Editor do painel do Supabase.)
3. No SQL Editor, rode o `seed.sql` uma vez (cria o site "cooler" e importa as festas).
4. **Authentication → Sign In / Providers → Email**: deixe "Allow new users to sign up" **desligado**.
5. **Authentication → Emails → Magic Link**: troque o assunto por `Seu código de acesso: {{ .Token }}`
   e o corpo pelo conteúdo de `templates/codigo.html`. Esse código serve para o primeiro acesso e para
   "esqueci a senha" (o painel usa o código de 6 dígitos, não o link). Em **Sign In / Providers → Email**,
   deixe a senha mínima em 8 caracteres.
6. **Authentication → Emails → SMTP**: configure um envio próprio (por exemplo Resend, com um domínio seu).
   O envio que já vem no Supabase é só para testes e tem limite muito baixo.
7. **Authentication → URL Configuration**: Site URL = `https://nakacode.github.io/eocooler/admin/`.
8. Cadastre a dona: **Authentication → Users → Add user** (e-mail dela, "auto confirm").
   Pode já definir uma senha e passar para ela, ou deixar sem: no primeiro acesso ela entra com
   código por e-mail e o painel pede para criar a senha. Depois, no SQL Editor:
   ```sql
   insert into public.membros (site_id, user_id)
   select 'cooler', id from auth.users where email = 'email-da-dona@exemplo.com';
   ```
9. Em `js/banco.js`, preencha `PRODUCAO` com a **Project URL** e a **Publishable key** (Settings → API Keys).
   Nunca use a secret/service_role no site.
10. Suba o site (push na main). Pronto: agenda, painel e parceiros funcionando.

> Plano gratuito: o Supabase pausa projetos parados há 7 dias. O workflow
> `.github/workflows/manter-banco.yml` consulta o banco uma vez por dia para evitar isso
> (crie os segredos `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no repositório).

## Câmera da festa

O convidado abre `foto/?f=<código>` pelo QR do telão, tira a foto com a moldura e ela vai para o balde
privado `fotos` (só a dona vê). Para ligar a câmera de uma festa, no SQL Editor:
```sql
update public.festas
   set camera_codigo = coalesce(camera_codigo, interno.novo_codigo()),
       moldura       = 'assets/molduras/<arquivo>.webp',
       camera_abre   = '2026-12-12 21:00-03',
       camera_fecha  = '2026-12-13 14:00-03'
 where site_id = 'cooler' and dia = '2026-12-12'
returning camera_codigo;
```
O slide do QR para o telão sai em `foto/telao.html?f=<código>`. Desligar: `camera_abre = null, camera_fecha = null`.

## Outro cliente no mesmo banco

Cada site é uma linha em `sites` e cada dona uma linha em `membros`. Para um site novo:
`insert into public.sites (id, nome) values ('nome-do-site', 'Nome');`, cadastre a dona como no passo 8
e use `SITE = "nome-do-site"` no `banco.js` daquele site.

## Desenvolver localmente

Precisa do Docker. Na pasta do site:
```
npx supabase start          # sobe o banco local (portas 55321+), já com o seed
npx supabase db reset       # recria do zero
docker exec -i supabase_db_cooler psql -U postgres -v ON_ERROR_STOP=1 -f - < supabase/tests/agenda.sql
```
Em `localhost` o site usa o banco local sozinho. O painel local já tem uma conta de teste
(e-mail e senha no começo de `seed-local.sql`). O código por e-mail chega no Mailpit: http://127.0.0.1:55324

## Limpeza automática das fotos

Todo dia o GitHub Actions (`.github/workflows/manter-banco.yml`) roda `scripts/limpar-fotos.mjs`,
que apaga as fotos das festas que passaram de `sites.fotos_dias` (15 dias) e das festas apagadas.
Precisa de dois segredos do repositório (Settings → Secrets and variables → Actions):

- `SUPABASE_URL`: o endereço do projeto (`https://<projeto>.supabase.co`);
- `SUPABASE_SECRET_KEY`: a chave **secreta** (Supabase → Project Settings → API Keys → Secret keys).
  Essa chave só fica nos segredos do GitHub: nunca no site nem no código.

Sem os segredos a limpeza é pulada (aparece um aviso no Actions) e nada quebra.
Para testar na hora: Actions → "Manter banco acordado" → Run workflow.
