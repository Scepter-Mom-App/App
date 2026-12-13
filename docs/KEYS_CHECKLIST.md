# Keys checklist

Every key Scepter needs, where to create it, and exactly where it goes.
**Never paste a SECRET key into this repository or into chat.** Public keys are safe to share.

| Milestone | Key | Public or secret | Where to create it | Where it goes | Done |
|---|---|---|---|---|---|
| 1 | None needed | | | | Yes |
| 2 | Supabase Project URL | Public | Supabase › Project Settings › Data API | `src/config.ts` | Yes |
| 2 | Supabase publishable key (`sb_publishable_…`) | Public | Supabase › Project Settings › API Keys | `src/config.ts` | Yes |
| 2 | Supabase database password | **Secret** | Chosen when creating the project | GitHub › App repo › Settings › Secrets and variables › Actions › `SUPABASE_DB_PASSWORD` | Yes |
| 2 | Supabase access token | **Secret** | supabase.com › Account › Access Tokens | GitHub › App repo › Settings › Secrets and variables › Actions › `SUPABASE_ACCESS_TOKEN` | Yes |
| 2 | Resend API key (`re_…`, sending access, scepter.mom) | **Secret** | resend.com › API Keys | Supabase › Authentication › Emails › SMTP Settings › Password | Yes |
| 3 | Anthropic API key (`sk-ant-…`) | **Secret** | console.anthropic.com › API Keys | Supabase › Edge Functions › Secrets › `ANTHROPIC_API_KEY` | Yes |
| 3 | (optional) `AI_MODEL_PRAYER`, `AI_MODEL_CHECK`, `AI_DAILY_LIMIT` | Settings, not secret | — | Supabase › Edge Functions › Secrets (defaults: claude-sonnet-5-5, claude-haiku-5-5, 20) | n/a |
| 5 | Stripe **test** secret key (`sk_test_…`) | **Secret** | Stripe (Test mode) › Developers › API keys | Supabase › Edge Functions › Secrets › `STRIPE_SECRET_KEY` | Yes |
| 5 | Stripe **test** webhook signing secret (`whsec_…`) | **Secret** | Stripe (Test mode) › Developers › Webhooks › endpoint `…/functions/v1/stripe-webhook` | Supabase › Edge Functions › Secrets › `STRIPE_WEBHOOK_SECRET` | Yes |
| 6 | Resend API key (`re_…`), for gift emails | **Secret** | resend.com › API Keys › Create (permission: Sending access, domain scepter.mom) | Supabase › Edge Functions › Secrets › `RESEND_API_KEY` | Yes |
| 6 | MailerLite API key, for the email list ("Members" and "Canceled members" groups) | **Secret** | MailerLite › Integrations › API › Generate new token | Supabase › Edge Functions › Secrets › `MAILERLITE_API_KEY` | No (until Barbara adds it) |
| 9 | Push keys for morning reminders (VAPID) | Made automatically | The `reminders` function creates the pair once and keeps it in table `push_keys` (server only; the private half never leaves the database) | Nothing to paste | Already done |
| 9 | (optional) `PUSH_SUBJECT` | Setting | — | Supabase › Edge Functions › Secrets (default `https://scepter.mom`) | n/a |
| 5 | (optional) `APP_URL` | Setting | — | Supabase › Edge Functions › Secrets (default `https://app.scepter.mom/`; if you set it earlier to the github.io address, change it or delete it) | n/a |
| 5b | (optional) `SITE_URL` | Setting | — | Supabase › Edge Functions › Secrets (default `https://scepter.mom/`: where Stripe sends a church back after paying on /churches) | n/a |

Until the MailerLite key is added, the cancellation email still goes out; only the MailerLite groups wait. The groups "Members" and "Canceled members" are made automatically the first time they're needed.

Until the Resend key is added, gift payments wait: Stripe retries the gift email for up to three days, and the buyer still sees her gift card right after paying.

Morning reminders run every 5 minutes from the database (pg_cron + pg_net, turned on by migration `20261214000000_reminders.sql`). To check: Supabase › Integrations › Cron › job `scepter-morning-reminders`.

Account deletion (`account` function, Milestone 10) uses the same `STRIPE_SECRET_KEY`; no new key.

Admin area (`/admin`): add your account once in Supabase › Table Editor › `admins` › Insert row › `user_id` = your user id (Authentication › Users). Never put an email or id in the code.

Before launch, Stripe live mode needs its own `sk_live_…` key and a new live webhook secret.

Until the Anthropic key is added, every prayer comes from the 65 pre-written fallback prayers.

Never share: the Supabase **secret** key (`sb_secret_…`) or the old **service_role** key.
If one is ever pasted somewhere public, tell Claude straight away so it can be replaced.

Later milestones will add: VAPID keys (M9).
