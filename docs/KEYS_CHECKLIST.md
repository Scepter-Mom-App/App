# Keys checklist

Every key Scepter needs, where to create it, and exactly where it goes.
**Never paste a SECRET key into this repository or into chat.** Public keys are safe to share.

| Milestone | Key | Public or secret | Where to create it | Where it goes | Done |
|---|---|---|---|---|---|
| 1 | None needed | | | | Yes |
| 2 | Supabase Project URL | Public | Supabase › Project Settings › API (or "Connect") | Send to Claude in chat → `src/config.ts` | |
| 2 | Supabase publishable key (`sb_publishable_…`) | Public | Supabase › Project Settings › API Keys | Send to Claude in chat → `src/config.ts` | |
| 2 | Supabase database password | **Secret** | Chosen when creating the project | GitHub › App repo › Settings › Secrets and variables › Actions › `SUPABASE_DB_PASSWORD` | |
| 2 | Supabase access token | **Secret** | supabase.com › Account › Access Tokens | GitHub › App repo › Settings › Secrets and variables › Actions › `SUPABASE_ACCESS_TOKEN` | |

Never share: the Supabase **secret** key (`sb_secret_…`) or the old **service_role** key.
If one is ever pasted somewhere public, tell Claude straight away so it can be replaced.

Later milestones will add: Anthropic API key (M3), Stripe keys and webhook secret (M5), VAPID keys (M9).
