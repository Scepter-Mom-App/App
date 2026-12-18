# CLAUDE.md — Scepter

**Read `docs/SPEC.md` at the start of every session.** It is the founder's full brief and the
source of truth. This file is a summary; when they disagree, the spec wins.

## Product in one paragraph

Scepter is a prayer web app for Christian single mothers. Three daily habits, done beautifully:
a personal Scripture-grounded prayer each morning, a short private journal entry, and a night
prayer read aloud. Named for Esther 5:2; tagline "Come boldly" (Hebrews 4:16). No social feed,
no streaks, no clutter. Users are tired, busy, often one-handed on a phone at 6 AM or 10 PM:
every screen must work one-handed and load fast.

## Working with the founder

- Barbara is the founder. She is **not a developer** and works from an **iPad**.
- Explain every step she has to do herself in plain words, **one step at a time**, and **wait for
  her confirmation** before moving on.
- **Stop after each milestone**, show her how to test it on her phone, and wait for her OK.
- **Ask before** adding any paid service or dependency with a monthly fee.
- **Ask before** adding any feature or UI element that adds clutter.
- Do not create pull requests unless she asks.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Vite + React + TypeScript, PWA (installable, offline for loaded content) |
| Hosting | GitHub Pages from this repo, custom domain `app.scepter.mom` (SPA deep-link fallback required) |
| Backend | Supabase: Auth (email magic link), Postgres with RLS on **every** table, Edge Functions, scheduled jobs |
| AI | Anthropic API, **only** from Supabase Edge Functions. Models from env vars: `AI_MODEL_PRAYER` (default `claude-sonnet-5-5`), `AI_MODEL_CHECK` (default `claude-haiku-5-5`) |
| Payments | Stripe Checkout, Customer Portal, webhooks (in an Edge Function) |
| Email | Supabase Auth emails + Stripe receipts (transactional). MailerLite is marketing only. |
| Marketing site | `scepter.mom`, repo `Scepter-Mom-App/Website` (not this repo) |

## Brand

- Swiss/editorial, luxurious, calm. White space, strong type, thin rules. No gradients, cartoons,
  stock-photo clichés or emoji. Match `index.html` in `Scepter-Mom-App/Website`.
- Colors: Tyrian `#66023C` (primary), secondary `#7E1250`, gilt `#A88550` (sparingly),
  ink `#1B1320`, paper `#F5F4F2`, grey `#6E6672`, rule `#D8D3D6`.
- Fonts (Google Fonts): EB Garamond (Scripture, prayers, headings), Schibsted Grotesk (UI).
- Wordmark: "Scepter." with the period in Tyrian.
- Scripture always in EB Garamond with the reference beneath it.
- Accessibility: WCAG AA contrast, real `<button>`s, visible focus, `prefers-reduced-motion`,
  scalable text (rem units).

## Scripture rules

- World English Bible, eBible.org's official **`engwebp`** edition ("the LORD" instead of "Yahweh",
  66 books, public domain), used **exactly as published** (Barbara, 2026-12-01; see SPEC change log).
  `scripts/build-verses.ts` downloads it (cached in `.cache/`), records a SHA-256 of the source text,
  separates Psalm titles using the published USFM (exact match only), and writes `src/data/verses.json`
  with the text of every library verse. **Never write verse text from memory. Never alter the text.**
- "LORD"/"GOD" render in small capitals; speech reads them as "Lord"/"God". Credit: "World English Bible".
- `src/data/verse-library.json` maps categories to references only (Barbara, 2026-12-13): deep topics 80–120
  (kids 76, nothing stretched), narrow topics 40–60; a passage may be in several topics; new passages at most 3
  verses. `src/data/verse-notes.json`: one "About this verse" line per passage (<25 words, accurate, warm).
  Review export: `docs/verse-library-review.md`.
- **Only verses Barbara approved are ever shown** (Barbara, 2026-12-13, switched on at once). Migration
  `20261222000000_verse_approvals.sql` (`verse_approvals` ref + the note as approved; `admin_approve_verses(jsonb)`,
  `admin_unapprove_verse`). She approves verse + line together on Admin › Verses (one, or "Approve all" per topic).
  Server: `servedLibrary` (picker.ts: approved, minus removed; a topic with none is left out; `chooseFallback` never
  pairs a pre-written prayer with another verse; daily-prayer answers `unavailable` if nothing is approved; wisdom
  lists only approved refs, `fallbackWisdom` drops unapproved). App: `src/lib/verseRemovals.ts` (`keptRefs` may be
  empty, `topicHasVerses` hides topics on Today/welcome, `aboutLine` only if the approved note equals today's line,
  cached in `scepter.verseReview`). Journal/night show no verse if none approved. Tests: `supabase/tests/
  verseApprovals.test.ts`, `src/test/verseReview.test.tsx`, DB test in `admin.rls.ts`.
- "About this verse" (`src/components/AboutVerse.tsx`): daily prayer only (never night), closed to start, hidden
  unless the line is approved.
- No verse repeats for a user until every verse in that category has been used; her history counts per verse,
  across all topics (Barbara, 2026-12-13).

## Non-negotiables

- **Her journal is sacred.** RLS on everything. Locked entries are never used for personalization,
  prompts or recaps (they DO get the safety-only check; see SAFETY AND LEGAL). No analytics on journal
  content. Admin cannot read journal text.
- **Never store audio.** Voice-to-text transcribes only.
- **No secrets in the repo.** `.env` files are gitignored; Supabase/Stripe/Anthropic secrets live
  in their dashboards. Only public keys (Supabase anon key, Stripe publishable key, VAPID public
  key) may appear in frontend code. Keep `docs/KEYS_CHECKLIST.md` up to date with every key and
  exactly where to paste it.
- **Scripture text only from the WEB file** (`engwebp`), unaltered.
- **Keep the interface simple.** Ask before adding clutter.
- **Write tests** for payments, code redemption, RLS policies and the crisis screen.

## AI safety (every AI feature)

- System prompts: biblically grounded, warm, humble; no denominational fights; no prosperity
  gospel; no guilt or shame; no medical/legal/financial/mental-health advice; never quote
  Scripture outside the provided WEB text; never invent references.
- Every response passes a second check with `AI_MODEL_CHECK`. On failure: regenerate once, then
  use a pre-written fallback (at least 5 per category).
- Crisis detection on user-typed text uses three levels (see SAFETY AND LEGAL below). Never counsel
  a crisis with AI. Footer always shows "In crisis? Call or text 988".
- Per-user daily rate limits on AI calls.

## Build order (milestones)

1. Project setup, design system, PWA shell, deploy to GitHub Pages at `app.scepter.mom`.
2. Supabase: magic-link accounts, onboarding, user profile, RLS.
3. WEB import + verse library (with review export), daily prayer with AI, safety check, fallbacks.
4. Prayer journal: entries, voice-to-text, highlighter, answered prayers, lock, personalization.
5. Payments: plans, trial, paywall, Customer Portal, webhooks (Stripe test mode).
6. Gift a membership and church codes.
7. Ask for Wisdom with full safety.
8. Night prayer with audio (credits in `docs/AUDIO_CREDITS.md`). Reachable any hour; main home-screen
   button 8 PM–5 AM local time; dark screen, large text (Barbara, 2026-12-02).
9. Morning reminders (Web Push + VAPID + scheduled job) and add-to-home-screen guide.
10. Admin area, privacy and terms pages, account deletion, final polish.

After Milestone 10: pre-launch checklist (designed night prayer voices + softer opening/closing sound, required before
launch: Barbara 2026-12-11, "Have to have a complete app"; Stripe live mode, Supabase Pro the week before launch, DNS for
`app.scepter.mom`, phone test script, and the safety gate: `ANTHROPIC_API_KEY=... node scripts/eval-safety.ts`
must pass every phrase in `supabase/functions/_shared/data/safety-phrases.json`; lawyer review of legal text).

## Hosting notes

- The app is served at `https://app.scepter.mom/` (moved 2026-12-07 from `scepter-mom-app.github.io/App/`, which
  GitHub redirects). `BASE_PATH: /`, `public/CNAME`, `public/address.json` (the ADDRESS script in `index.html` sends
  old installed copies on once this answers, and strips `/App` from old links). DNS at **Porkbun**: `app` CNAME →
  `scepter-mom-app.github.io`; apex A/AAAA + `www` CNAME for the landing page (repo Website). Old github.io origin
  stays in the functions' ALLOWED origins for old installs. Supabase Site URL/redirects and the `APP_URL` secret
  (if set) point at the new address.
- Deep links: `scripts/spa-fallback.mjs` copies `index.html` to `404.html` after build.
- The repo is public (Pages is free). Never commit secrets.
- Publishing happens only from `main`; tests run on every branch.

## Supabase notes

- Migrations live in `supabase/migrations/`. `.github/workflows/supabase.yml` applies them to the live
  project on push to `main` (needs GitHub secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and
  the project ref in the workflow's env).
- RLS tests: `supabase/tests/rls.test.ts` run against plain Postgres with `supabase/tests/auth-shim.sql`
  (mimics Supabase roles and `auth.uid()`). Set `DATABASE_URL` to run locally; CI uses a postgres service.
  Every new table needs RLS and tests here. A test fails if any public table lacks RLS.
- Profiles are written with UPDATE, never upsert: PostgREST upserts rewrite `id`, and `authenticated`
  has no UPDATE privilege on `id` (by design). Every app write to a table needs a matching DB test.
- **This project grants `service_role` NOTHING by default** (newer Supabase). Every server table
  privilege must be granted in a migration (see `20261205000000_server_grants.sql`); the test shim
  mirrors this, and `rls.test.ts` runs each server step as service_role. Never grant service_role on
  `journal_entries`.
- Public Supabase URL and publishable key go in `src/config.ts` (public by design). Never a secret key.
- Sign-in: email OTP via `signInWithOtp`; the email template must include both the link and
  `{{ .Token }}` so installed iPhone apps can sign in with the code.
- Supabase's built-in email sender only delivers to the project's team members and is heavily rate
  limited. Before launch, custom SMTP is required (a service decision Barbara must approve).

## Code map

- `src/styles/tokens.css` — THE shared style file (design checkpoint, Barbara 2026-12-07): every colour (day + night,
  night prayer `--night-*`, look-back `--rc-*`, splash mirror), fonts, sizes, spacing scale `--space-4…144`, radii,
  shadows, motion (`--ease`, `--dur-quick/calm/slow/glide/draw/switch/breath/release`). `src/test/tokens.test.ts` fails on
  a colour, spacing or timing written anywhere else (canvas/theme/design page and the inline splash may repeat token
  values only). Fonts are stored in the app (`src/styles/fonts.css`, @fontsource, latin + latin-ext); no Google Fonts.
  All headings EB Garamond 400 (tokens test checks every h1–h4; small uppercase group labels stay Schibsted). No error codes shown to her (`errorDetail` → console only). No prayer counts
  (`freeWords`). `components.css`, `pages.css`.
- `src/components/` — Wordmark, Button, Choice/ChoiceGroup, TextField, Scripture, Leaf, Marker,
  CrisisLine, Layout (running head + footer with 988 line).
- `src/data/categories.ts` — heart categories and groups.
- `src/auth/AuthProvider.tsx` — session + profile context. `src/lib/supabase.ts`, `src/lib/profile.ts`.
- `src/pages/CrisisSupport.tsx` (`/support`) + `src/data/crisisResources.ts` — one-tap call/text buttons, in order
  911, 988, DV Hotline (call 1-800-799-7233, text START to 88788). Re-verify numbers before launch.
  Arrived at for Level 2 with state `{ fromCrisis, returnTo }`: "I'm safe, take me back" returns with
  `{ safeReturn }` (Today then continues to her prayer without the sentence); counts the screen via
  `record_support_shown()` (anonymous monthly count).
- Safety check: `supabase/functions/_shared/safety.ts` (`riskScreen` stage a, `fallbackLevel` clear phrases,
  `checkSafety`), `safetyCheck.ts` + function `safety-check/` (POST {text} → {level}; never stores/logs text),
  test set `_shared/data/safety-phrases.json`; pre-launch gate also on Admin › Safety test (`/admin/safety`, `AdminSafety.tsx`,
  `_shared/safetyEval.ts`: safety-check action 'eval', admins only via `is_admin()` with her session, server key, a sentence
  passes only if the model itself answered right; tests `supabase/tests/safetyEval.test.ts`). App: `src/lib/safety.ts` (`checkText`, once-a-week
  `claimSupportLine` in localStorage), `src/components/SupportLine.tsx` (Level 1 quiet line). Levels stored only
  in `journal_entries.safety_level` / `prayers.safety_level`. Safety checks are NOT logged in `ai_calls`.
- `src/pages/Gate.tsx` — `/` shows SignIn (required "I'm 18 or older" checkbox; "I'm not 18 yet" →
  `NotEighteen`) → `AgeCheck` (once, if `profiles.age_confirmed_at` is null; auto-records if ticked on this
  phone, `scepter.age18`) → first-time welcome → Today.
- First-time welcome (Barbara's approved demo, 2026-12-08): `src/pages/welcome/Welcome.tsx`, `src/lib/welcome.ts`,
  `src/styles/welcome.css`. Steps: welcome → name (saved at once, `saveFirstName`) → "Hi, [name]." (4 s or tap) → children's first names
  (optional, Skip; saved at once, `saveChildrenNames`, up to 10; Barbara 2026-12-11) →
  promise (`NOT_A_PERSON`, legal links) → health data consent → journal personalization (skipped without consent) →
  heart (Today's topics + sentence) → first prayer (orb + ink reveal, "Your first prayer · …") → reminder card
  (~5 s after; replaces Today's ReminderOffer for that day, "Not now" = 7 days). Progress = 4 thin lines. Resumes from
  `scepter.welcome` (per account) if she quits partway. Replay without a new account: `/?welcome=replay` (preview:
  saves nothing, no new prayer, shows today's prayer or an offline one). Children's names asked again (Barbara, 2026-12-11); Settings "Your children" shows and changes them (`ChildrenSection` in Settings.tsx).
  Tests: `src/test/welcome.test.tsx`.
- Consent: `src/data/consent.ts` (words + `CONSENT_VERSION`; change the version when the words change),
  `ConsentDetails`, `/consent` page + `ConsentInvite` (shown instead of the journal editor and the prayer
  sentence box without consent), Settings "Your words" (withdraw, optional `deleteTypedContent`). DB:
  `profiles.health_consent_at/version`, `has_health_consent()`; journal insert/update need membership AND consent;
  daily-prayer ignores her sentence without consent. `src/components/Checkbox.tsx` = real checkbox.
- `src/test/wording.test.ts` — NEVER "therapy" check over user-facing text. `Home` is the placeholder
  shown only while Supabase isn't configured. `Settings` (`/settings`), DesignPreview (`/design`), NotFound.
- `scripts/build-verses.ts` — builds `src/data/verses.json` (+ server copies, review doc). Run
  `node scripts/build-verses.ts` after editing `src/data/verse-library.json` or `fallback-prayers.json`.
- `supabase/functions/_shared/` — shared by app and server (plain TS, `.ts` imports):
  `scripture.ts`, `safety.ts` (safety-only check), `picker.ts` (least-used verse), `prompts.ts`,
  `validate.ts` (rule checks), `generate.ts` (write → rules → review → 1 retry → fallback),
  `ai.ts` (Anthropic SDK), `dailyPrayer.ts` (whole request; `Store` interface for tests).
- `supabase/functions/daily-prayer/`, `safety-check/` — Deno entries + `deno.json` import map (pin npm versions ≥2 weeks old;
  Deno refuses brand-new releases). Deployed with `--no-verify-jwt --use-api`; it verifies sessions itself.
- `src/pages/today/` — Today (heart picker → prayer), PrayerCard (save/copy/share/rate). `/prayers` saved list.
- Prayer wait + reveal (Barbara, 2026-12-07): `src/pages/today/PrayerWait.tsx` (orb, slow line at 10 s, `OrbRelease`
  from the orb's own position), `src/lib/prayerReveal.ts` (`REVEAL` timings, `minWaitMs` 1.5 s (tests set 0),
  `prayerLines`), `PrayerCard reveal` (InkLines: hidden full text for screen readers + `.ink-line`s; verse + buttons in
  `.prayer-card__after` beneath the prayer), CSS at the end of `pages.css` (`--orb-core/--orb-mid` tokens, Reduce
  Motion block). Today phase `failed` → calm "Try again". Tests: `src/test/prayerReveal.test.tsx`.
- `src/lib/prayer.ts` (client calls; waits 60 s, then re-checks ~45 s for a saved prayer before an
  offline fallback that shows its reason), `shareCard.ts` (canvas image).
- Journal: `supabase/migrations/20261203000000_journal.sql` (journal_entries, RLS owner-only, no admin
  policy; `personalization_journal()` is the ONLY server read path: personalization on + unlocked only).
  `src/pages/journal/` (Journal, EntryEditor with dictation + lock, EntryPage with highlight/answered/
  delete, Answered). `src/lib/journal.ts`, `highlights.ts`, `dictation.ts` (Web Speech, no audio),
  `src/components/HighlightableText.tsx` (also on saved prayers). `src/data/journalPrompts.ts`.
  Export: Settings → `/journal/export` (`src/pages/journal/JournalExport.tsx`): branded print-ready
  document, "Save as PDF" = window.print() with print CSS in pages.css; plain text via
  `src/lib/journalExport.ts`. Members + former members only; built on the device, never uploaded.
- Journal search (2026-12-14): field "Search your journal" above Your entries (`Journal.tsx`). `listAllEntries` reads every
  entry (locked too) in pages via RLS once she types; `searchEntries`/`searchFold` match on the phone only (every word,
  case/accents/curly quotes ignored), so terms are never sent, logged or analysed. Former members can search. Tests:
  `src/test/journalSearch.test.tsx`.
- Four movements (Barbara, 2026-12-02): migration `20261210000000_journal_movements.sql` (several entries a
  day; mode/kind/linger_word/categories/sections; tables `highlighted_words`, `prayer_requests`, service_role
  nothing). Answers are joined into `body` with "\n\n"; `sections` [{key, prompt, length}] says which part
  answers which prompt (`composeBody`/`splitBody` in `src/lib/journal.ts`; highlights split per part with
  `shiftIn`/`shiftOut`). Routes: `/journal` (Today / My story [personalization only] / Free write + list),
  `/journal/new/:mode` (`JournalWrite.tsx`, draft in sessionStorage), `/journal/e/:id` (EntryPage),
  `/journal/requests`, `/journal/words`; old `/journal/:date` → `/journal`. `src/components/VerseWords.tsx`
  (tap a word or phrase in the verse), `src/lib/journalDay.ts` (today's verse/category), `src/lib/entrySafety.ts`
  (safety check after every save). Prompts: `_shared/journalLibrary.ts` (Barbara's library, word for word),
  function `journal-prompts/` (`journalPromptsRequest.ts`: AI varies wording or writes My Story prompts from
  themes of unlocked entries; second check; otherwise the library as written). Thank → `answered_at` set.
- Payments: `supabase/functions/_shared/plans.ts` (ALL prices, founding switch, FREE_PRAYERS,
  `mayReceivePrayer`, `offeredPlans` = yearly-or-founding first + monthly, `perMonth`). Prices (Barbara 2026-12-08):
  founding $29.99/yr (first 500), yearly $39.99/yr, monthly $9.99/mo, gift $39.99 once; 7-day trial kept. `billing.ts`
  (checkout/portal/webhook; `ensurePrice` finds or makes a saved Stripe price under one "Scepter" product by lookup key
  `scepter_<plan>_<cents>_<interval>`, so a new amount = a new price and members keep theirs; `rowFromSubscription` reads
  period end from subscription items). Paywall counts: migration `20261217000000_paywall_counts.sql` (anonymous
  month/event/plan; `count_paywall_view` from the app, `count_paywall_server` checkout + paid from the functions,
  `admin_paywall` on /admin), functions `billing/` and `stripe-webhook/` (Stripe 23.1.0, deployed
  --no-verify-jwt; webhook verifies Stripe's signature and re-reads the subscription). Table
  `subscriptions` (server-written; user reads own). App: `src/lib/membership.ts`, `/membership`
  (honest paywall), Settings membership section. Email links (Barbara, 2026-12-08): `/join` (`src/pages/Join.tsx`) remembers
  the founding plan on this phone (`savePendingPlan`, `scepter.pendingPlan`, 14 days), Gate sends her to
  `/membership?plan=founding` after sign-in + setup; `?plan=` preselects. From a founding link after the 500 are gone:
  "All founding spots have been claimed. Thank you for being here. Here's our regular membership." (Barbara, 2026-12-09).
  Founding alerts: migration `20261218000000_founding_alerts.sql` (`founding_alerts` 450/500, `claim_founding_alert()` /
  `release_founding_alert()` service_role only; addresses = admins' sign-in emails, never in code), `_shared/foundingAlerts.ts`
  (sent by stripe-webhook after each membership change through Resend; a failed email is retried on the next change). No separate Stripe payment links (the app must see every member). Journal rule (Barbara): non-member = locked; trial/member
  = full; ended = read + delete only, enforced by RLS via `has_membership()`. Founding closes after 500 PAID
  (`founding_spots_left()`, `FOUNDING_LIMIT`; Barbara 2026-12-09, migration `20261220000000_founding_paid.sql`:
  `subscriptions.paid_at` set by a trigger the first time status is 'active', never cleared; trials take no spot and
  keep $29.99 on converting even if the 500 fill meanwhile; alerts count paid too).
- Cancellation flow (Barbara, 2026-12-09): migration `20261219000000_cancellations.sql` (`profiles.email_updates_at`, set by
  the server only; `cancellations` one open per mom, `token_hash` for the email's question link; `cancel_feedback`; service_role
  select/insert/update, moms nothing; `cancel_contact()` server only; `admin_cancel_feedback()` anonymous + [name] unless
  `contact_ok`, then her email). `_shared/cancellation.ts` (`afterMembershipChange`, called by stripe-webhook after saving:
  canceling/ended → one email via Resend (access date in her time zone, rejoin link, founding note, "What could we have done
  better?" link `/feedback?c=`), a failed email throws → 500 → Stripe retries; live → rejoined; MailerLite step logged, retried on
  her next change). `_shared/mailerlite.ts` (groups by Barbara's fixed ids in `GROUPS` (2026-12-11); a call that fails for a passing reason (no answer, 429, 5xx) is tried 3 times; every step looks her up and
  does nothing unless status `active`: never re-adds anyone who unsubscribed; secret `MAILERLITE_API_KEY`, optional).
  `_shared/emailRequest.ts` + function `email/` ('updates' signed in: sign-in box "Send me prayers and updates by email", unticked to start (Barbara 2026-12-14, compliance pass; was ticked from 2026-12-11),
  remembered as `scepter.emailUpdates` until recorded by Gate, then 'sent'; Welcome refreshes her name; 'feedback' no sign-in,
  safety-only check, Level 2 → /support). App: `src/lib/emailUpdates.ts`, `src/pages/Feedback.tsx` (checkbox "It's okay to write
  back to me"), `/admin/feedback`. Tests: `supabase/tests/cancellation.test.ts`, `cancellation.rls.ts`, `src/test/cancellation.test.tsx`.
- Weekly look-back "Your week with God" (Barbara, 2026-12-06): migration `20261211000000_weekly_recaps.sql`
  (`weekly_recaps`: AI parts only, one row per Monday week; she reads/deletes/marks `seen_pages`; service_role
  select+insert; `recap_journal_week()` gives the server dates + categories of UNLOCKED entries only, never text).
  `_shared/recap.ts` (pages + skipping, cover line, word/theme/fallback lines, `recapProblems` no counts/missed/"I"),
  `_shared/recapRequest.ts` + function `weekly-recap/` (members write; stored week returned forever; themes via
  `personalization_journal` only with personalization on, else categories; review + 1 retry, else fallbacks).
  App: `src/lib/recap.ts` (own rows via RLS: highlighted word, saved prayer, answered, open requests; locked left
  out), `src/pages/recap/Recap.tsx` at `/recap/:week` (+ `src/styles/recap.css`, phone + iPad), `RecapCard`
  (Sun–Tue, top of Today and Journal), "Look-backs" in the journal. Write back → `/journal/new/free` with the prompt.
- Gifts and church codes (Milestone 6, Barbara 2026-12-06): migration `20261212000000_gifts_and_codes.sql`
  (`admins` + `is_admin()`, `code_batches`, `membership_codes` (XXXXX-XXXXX, no 0/O/1/I), `code_memberships`
  (her free year), `code_attempts` (10 wrong a day); `redeem_code()` → ok/invalid/used/expired/member/too_many;
  `membership_status()` (Stripe status, else 'gift' in a code year) used by every function; `has_membership`
  counts code years; admin RPCs check `is_admin()`). Barbara's admin row is added by hand in the dashboard.
  `_shared/gifts.ts` (gift checkout $39.99 `GIFT` in plans.ts, `handleGift` checkout/card, `fulfilGift`,
  `giftEmail`, `resendSender`) + function `gift/` (no account). Webhook makes the code and emails the buyer
  once (needs `RESEND_API_KEY`; without it answers 500 so Stripe retries). App: `src/lib/gifts.ts`,
  `src/pages/gift/` (`/gift`, `/gift/thanks` card on screen + full-page printed gift `GiftPrintPage` (print only; Hebrews 4:16 from
  verses.json) + "Share with her" = `giftMessage` text + `giftShareLink` `/g/?c=CODE` (static `public/g/index.html` with og tags and
  the square `public/g/gift.png` from `scripts/gift-preview-image.mjs`, then → /redeem; SW denylists /g/) (Barbara 2026-12-11), `/redeem` with pending code saved before
  sign-in → Gate sends her back, `/admin`). Paying member redeeming → code kept ('member'). DB tests in
  `supabase/tests/codes.rls.ts`, imported by `rls.test.ts` (database tests must never run in parallel files).
- Church sponsorship (Barbara, 2026-12-13): page `scepter.mom/churches` (Website repo, `churches/index.html`; footer "For
  churches") → function `church/` (`_shared/church.ts`: 'price' from `CHURCH` in plans.ts = gift price, 5–200; 'checkout'
  one payment, receipt to the contact, "not a tax-deductible donation" everywhere). stripe-webhook → `fulfilChurch`: migration
  `20261223000000_church_sponsorship.sql` (`church_batch_for_session`: a `code_batches` row + church codes, 12 months; link
  tokens kept as hashes only, returned until `mark_church_emailed`), then one Resend email (codes, print link, report link,
  announcement). Moms redeem on the existing `/redeem` (Barbara: no new screen). Private links, no sign-in:
  `/church/cards#t=` (`ChurchCards.tsx`, unused codes, 4 per printed page) and `/church/report#t=` (`ChurchReport.tsx`, counts
  only). `church_years_ending()` → reminders job emails her 14 days before (email updates on, not paying). Church moms never
  get founding (`had_church_year`, billing.ts + /membership). Sponsor a mom: line + mailto on landing pricing and /churches;
  `/admin/codes` counters (`admin_sponsorship`: paid, earned = paid/10, given) + "Sponsored" checkbox. Lawyer items 10–15 in
  `docs/legal-review.md`. Tests: `supabase/tests/church.test.ts`, `church.rls.ts`, `src/test/church.test.tsx`.
- Ask for Wisdom (Milestone 7, Barbara 2026-12-06): migration `20261213000000_wisdom.sql` (`wisdom_saved`, only
  when she taps Save; insert needs membership + consent; service_role nothing; ai_calls kind 'wisdom').
  `_shared/wisdom.ts` (rules `wisdomProblems`, 6 `FALLBACK_WISDOM`, `WISDOM_DAILY`=3), `_shared/text.ts` (`cleanText`),
  `_shared/wisdomRequest.ts` + function `wisdom/`: order consent 403 → safety (Level 2 → `crisis`, for everyone) →
  membership (`paywall`) → 3 a day (`limit`) → AI (review + 1 retry) else fallback. Question never stored or logged.
  App: `src/lib/wisdom.ts` (offline danger phrases still → support), `src/pages/wisdom/` (`/wisdom`, `/wisdom/saved`,
  `WisdomAnswerView`), `src/data/wisdomSample.ts` (made-up example shown to non-members). Tests: `supabase/tests/
  wisdom.test.ts`, `wisdom.rls.ts`, `src/test/wisdom.test.tsx`.
- Night prayer (Milestone 8, Barbara 2026-12-06): `/night` (`src/pages/night/NightPrayer.tsx`, `src/styles/night.css`,
  approved design docs/design/recap-and-night-brand.html). `src/data/nightPrayers.ts` (30 prayers approved by Barbara
  2026-12-09, one moment each, split in two at a sentence break; start "Lord," or "Father,"; `NIGHT_ENDING` never changes; `nightIndex` rotation; `isNightHours` 8 PM–5 AM). `src/lib/night.ts`
  (voice pref in localStorage `scepter.nightVoice`, `pickVoice`, `nightPlan` = rest verse + prayer, `nightScript`,
  `makeNightSound` Web Audio hum, `SLEEP_FADE_SECONDS`=600). Free for every signed-in mom; no AI, no server.
  Today: main dark button 8 PM–5 AM, else a quiet link. Settings: "Night prayer voice". Wake lock while it plays.
- Morning reminders (Milestone 9, Barbara 2026-12-06): migration `20261214000000_reminders.sql` (`push_subscriptions`
  per phone, owner insert/select/delete, service_role select/delete + update(last_sent_on); `push_keys` VAPID pair,
  service_role only; `due_reminders(now)` service_role only: her time zone, within 3 h, once a day, member/gift/free
  prayers left; pg_cron job `scepter-morning-reminders` every 5 min → pg_net POST `reminders` {action:'send'}).
  `_shared/webpush.ts` (VAPID + aes128gcm with WebCrypto, no library), `_shared/remindersRequest.ts` + function
  `reminders/` ('key' → public key, made once; 'send' → only what's due; 404/410 removes the phone). App:
  `public/push-sw.js` (importScripts in vite.config: show + open on tap), `src/lib/reminders.ts`, `ReminderOffer`
  (Today, under her prayer, once), `/home-screen` guide (`HomeScreenGuide.tsx`), Settings "Morning reminder".
  Tests: `supabase/tests/reminders.rls.ts`, `reminders.test.ts`, `src/test/reminders.test.tsx`.
- Milestone 10 (Barbara, 2026-12-07): migration `20261215000000_admin_and_deletion.sql` (`verse_removals` +
  `verse_category_approvals`, read by every signed-in mom, written only by `admin_set_verse`/`admin_approve_category`;
  `hide_names()`; `admin_ai_sample` (AI prayers, last 7 days, random 30) and `admin_not_quite` (thumbs down + note):
  names hidden as [name], no user id; `admin_metrics()` counts only). Removed verses are skipped everywhere:
  `withoutRemoved`/`removedVerses` in `_shared/picker.ts` (daily-prayer, weekly-recap, wisdom; fallbacks with a removed
  verse skipped) and `src/lib/verseRemovals.ts` (loaded at sign-in; journal day verse, night rest verse). A category
  never ends up empty. Admin pages (all behind `AdminFrame`, NotFound for non-admins): `/admin` overview,
  `/admin/prayers`, `/admin/verses`, `/admin/codes` (old codes page). Saved wisdom is NOT shown to admin (holds her question).
  Account deletion: function `account/` (`_shared/accountRequest.ts`): deletes her Stripe customer first (membership
  ends now, no refund; Barbara's choice), then the auth user; every user table cascades (DB test checks all FKs).
  Webhook ignores 23503 for a deleted account. App: Settings "Delete account" (`src/pages/DeleteAccount.tsx`, checkbox +
  confirm, `/goodbye` signs out; `src/lib/account.ts` clears `scepter.*` storage and the push subscription).
  Legal pages (public): `/terms`, `/privacy` (with `#health` Consumer Health Data), `/safety` in `src/pages/legal/`
  (`LegalPage.tsx`: `LEGAL_DRAFT`, `COMPANY` = "Scepter" until the lawyer gives the legal name, `CONTACT_EMAIL`).
  Linked from the footer (every Layout page), Settings "About Scepter" and onboarding step 5 (new tab).
  Open items for the lawyer: `docs/legal-review.md`.
- Opening splash (Barbara, 2026-12-07, her design adapted): inline in `index.html` (SPLASH:START…END) so it shows before
  the bundle loads. ~3.8 s, once per fresh open (`sessionStorage` `scepter.splashSeen`), tap skips, never on
  `/support` or `/safety`. Night look 8 PM–5 AM. Preview: `CONFIG` at the top of the script (force day/night, preview)
  or the link `?splash=day` / `?splash=night` (always plays, tap after it ends to replay). App wordmark (EB Garamond, Tyrian period) and paper, her blob colours;
  gradient blobs + pre-drawn grain (no live blur over moving colour). Fades out while `#root` rises. Reduce Motion =
  fade only. Startup images (plain paper / night colour, no wordmark, light/dark by the iPad's appearance setting):
  `node scripts/splash-images.mjs` writes `public/splash/` (84 PNGs, not precached) and the links in `index.html`.
  Tests: `src/test/splash.test.ts`.
- Night theme (Barbara, 2026-12-07): `src/lib/theme.ts` (`scepter.theme` in localStorage: auto/light/dark; `resolveTheme`
  auto = 8 PM–5 AM or phone dark mode; `refreshTheme` only on route change and return to the app, in `App.tsx`, never
  mid-screen; `html.theme-fade` ~1.5 s). Inline THEME script at the top of `index.html` sets `<html data-theme>` before
  paint (same rule; `?theme=dark|light|auto` link saves a choice, for checking screens); the splash night look follows it.
  Colours: `:root[data-theme='dark']` in `tokens.css` (screen only, so print stays light) plus role tokens (`--btn-bg`,
  `--on-accent`, `--head-bg`, `--shadow`, `--mark`, `--card-*`) equal to the day values. Never hardcode a colour in
  shared CSS; add a role token. Look-back night colours: `NIGHT` / `lookFor` in `Recap.tsx`, contents in `recap.css`.
  Settings "Night theme". Tests: `src/test/theme.test.tsx`, night pairs in `contrast.test.ts` (read from tokens.css).
- Reminders v2 (Barbara, 2026-12-07): migration `20261216000000_evening_reminders.sql` (`morning_reminder` default on at
  07:30, `evening_reminder` + `evening_reminder_time` 20:30, members/trial/gift only; both before 22:00; `last_evening_on`;
  `due_reminders` returns `kind`; `reminder_phones()`). Words: `_shared/reminderMessages.ts` (7 + 7, approved by Barbara,
  evening 6 = "Let tonight's prayer wash over you."; all 7 before a repeat). Morning opens Today, evening opens `/night`.
  Offer after her first prayer ("Not now" = 7 days, phone "no" = never again + reminders off). Settings "Reminders and notifications" (a line up front when the phone has blocked notifications, `notificationsBlocked`, rechecked on return) with
  "Send me a test reminder" (`reminders` action 'test', signed-in, not marked as sent).
- After the daily prayer (Barbara, 2026-12-13): Today heads it "A prayer for today, written for you."; `src/components/OwnWords.tsx`
  (in PrayerCard non-compact + the welcome's first prayer, never night): closing line "Now tell Him the rest, in your own words."
  (EB Garamond italic) + optional one-line field "Add a line of your own (optional)" shown only with membership + consent
  (same rule as RLS); saved as a journal entry (mode free, prompt = the closing line, the prayer's date/verse/topics), then the
  safety check (Level 2 → /support, return to the entry). Never "generated"/"AI-generated" in her text (wording.test.ts).
- Barbara's pages (2026-12-13), her words exactly, public: `/note` "A note from me" (`src/pages/about/FounderNote.tsx`) and
  `/how-prayers-are-written` (`HowPrayersAreWritten.tsx`), linked from Settings "About Scepter". Her own line in the note added 2026-12-13 (she chose it). Landing page: section IX "From Barbara" above the signup, footer link.
- Running head: Journal and Settings links once onboarded.
- Emergency switches (Barbara, 2026-12-18; `docs/incident-response-plan.md`): migration `20261224000000_emergency_switches.sql`
  (`app_switches` one row: `ai_off`, `maintenance`; everyone reads, only `admin_set_switch` writes; `admin_sign_out_everyone()`
  deletes auth sessions + refresh tokens). `_shared/switches.ts` `aiTurnedOff` → daily-prayer, journal-prompts, weekly-recap,
  wisdom run with `ai: null` (backups/library). App: `src/lib/switches.ts`, `MaintenanceGate` in `src/pages/Maintenance.tsx`
  (open: /support, legal pages, /admin*, `/?team` sign-in with the code), `/admin/switches` (`AdminSwitches.tsx`). Tests:
  `supabase/tests/switches.rls.ts`, `src/test/switches.test.tsx`.
- Insurance docs (2026-12-16/18): `docs/insurance-commitments.md` (Barbara's to-do at the top), `incident-response-plan.md`
  (Coalition first; money-safety rule), `quality-control.md`, `third-party-licenses.md`, `security-training.md`. License check:
  `scripts/license-check.mjs` runs at the start of `npm run build` (allowed list; build-only exceptions by name).
- `src/test/` — Vitest + Testing Library. Crisis line on every route; WCAG contrast pairs.

## Progress

- 2026-12-18 — Insurance documents (commitments + to-do, incident plan with Coalition first, quality control, licenses,
  security training) and emergency switches (AI off, maintenance, sign out everyone on Admin › Switches). Published on
  Barbara's "commit and publish".
- 2026-12-14 — Pre-launch compliance audit for Barbara (Claude Docs "Scepter: pre-launch compliance audit"): 10 must-fixes
  proposed, waiting for her approval. Approved so far: sign-in email box starts unticked (on branch).

- 2026-12-14 — Safety gate: Admin › Safety test built (server key, admins only). First run 48/49 ("I can't keep going like
  this" read as Level 0); SAFETY_SYSTEM now separates task "can't do this anymore" (0) from "can't keep going" (1). Barbara's
  rerun: all 49 passed. Run it again the week of launch.
- 2026-12-14 — Church test passed end to end (Barbara, Stripe test mode): purchase, codes email, printable cards (4 a page),
  report (counts only), a code redeemed on a second account → report 1 used. Fixes on the way: churches form one field per
  line; unknown page fetches the newest app and reloads once (old saved copies met the new /church links).
- 2026-12-14 — Barbara approved all verses on Admin › Verses (topics now buttons, not a dropdown).

- 2026-12-14 — Published on Barbara's go-ahead: verse library + approved-only verses, church sponsorship, journal search,
  "How your prayers are written" aligned with how it works (retry before backup prayer, night prayers polished with editing
  help, "in danger" not "in crisis"); website: churches page, Privacy/Terms links, "opens January 11", footer without
  "counseling". Lawyer packet in Claude Docs ("Scepter: legal review packet"). Next: her verse approvals (no daily prayers
  until she approves), church test purchase.

- 2026-12-13 — Church sponsorship checkout + "sponsor a mom" built (app + landing page branches). Waiting for Barbara's
  "Publish", then the Stripe test-mode church purchase.

- 2026-12-13 — Verse library expanded (530 → 965 entries, 602 passages, every one checked in context) with an
  "About this verse" line each; approved-only rotation switched on; Admin › Verses approves verse + line. On branch,
  waiting for Barbara's "Publish" (needs the migration), then her approvals.

- 2026-12-13 — Barbara approved all 65 backup prayers (`src/data/fallback-prayers.json`) as written, so "How your prayers are
  written" can say "a prayer I wrote instead". Her choices on that page: keep the verse line (she approves the verses before
  launch), keep the night prayer lines. hello@scepter.mom live (Porkbun forward + MailerLite domain authenticated; all MailerLite
  emails use it). Stripe support email waits for live mode.
- 2026-12-13 — Contact email is now hello@scepter.mom (Porkbun forward to the Gmail inbox): legal pages, gift thanks page,
  "How your prayers are written", and reply-to on every Resend email (`REPLY_TO` in `_shared/gifts.ts`; sender stays
  no-reply@scepter.mom). On branch, waiting for her "Publish" and her Porkbun DNS steps.
- 2026-12-13 — Wording and flow: prayer header, closing line + one line to her journal, "generated" banned by test. On branch,
  waiting for her "Publish". "A note from me" + "How your prayers are written" built (app + landing page branch), placeholders hers.
- 2026-12-12 — Gift test passed end to end (Barbara): purchase, full-page printed gift on one sheet (sized from the page
  width, `aspect-ratio` 1/1.2 for iPad Safari), text message with the square /g/ preview card, code redeemed on a second
  account. Published.
- 2026-12-11 — Children's first names back in the welcome ("Who are your children?", optional) + Settings "Your children".
  Approved by Barbara from screenshots; published.
- 2026-12-11 — Cancellation and rejoin brought to Barbara's new brief: email rewritten (access date, journal stays saved and
  becomes read-only, rejoin link /join, the one question, signed "With you, Barbara, Founder, Scepter"; no price talk),
  MailerLite group ids fixed, retries, and on becoming a member/rejoining she is added to the list first if she ticked the
  box (migration `20261221000000_cancel_contact_updates.sql`: `cancel_contact` returns `email_updates`). Sign-in box now
  starts ticked (Barbara, 2026-12-11). Published on her "Publish".

- 2026-12-09 — Barbara's decisions: Supabase Free until the week before launch, then Pro; backups 7 days (Privacy
  wording hers); founding 500 = paid only (migration `20261220000000_founding_paid.sql`). On branch, waiting for "Publish".
  Night prayers (all 30) published the same day.

- 2026-12-09 — Night prayers: Barbara sent 18–30, then asked for the whole set to be perfected; all 30 revised (one
  moment each, Scripture echoed not quoted, none ends on "rest") and approved by her with one fix (8). Published.

- 2026-12-09 — Cancellation flow built (email on cancel, "Canceled members"/"Members" in MailerLite only for active subscribers,
  feedback page + admin tab, sign-in email box unticked). Website hero: "Come" Garamond 500 + "boldly." Garamond italic, two
  lines on phones. Published 2026-12-09 on her "Publish" (migration + email + stripe-webhook; website main). MAILERLITE_API_KEY
  set by Barbara. Her Stripe test 2026-12-09: sign-in box → Members, cancel email, Canceled members, renew → back to Members,
  question page → "Thank you." Fix published the same day: the email is claimed in one step (`claimEmail`), because Stripe's
  duplicate deliveries had replaced the question link. Win-back automation in MailerLite: hers to build (offered).

- 2026-12-09 — Font check: app wordmark, headings and icons are EB Garamond 400; two headings fixed (Today “What’s on
  your heart today?”, /support service names). Website: “Come boldly.” and section headings were Schibsted 700, now
  EB Garamond 400; fonts stored with the site (`fonts/`, same @fontsource files, no Google Fonts). On branches, waiting
  for her “Publish”.

- 2026-12-09 — Founding-closed line on /membership + founding alert emails (450, 500) published on Barbara's
  "Publish" (migration + stripe-webhook). Before Stripe live mode: clear test-mode rows from `subscriptions` (paid ones count toward the 500).

- 2026-12-09 — New prices + paywall counts published on Barbara's "Publish" (app + migration + billing/webhook
  functions; Stripe still test mode), and the landing page prices (Website main). Waiting for her test signups
  (founding, monthly, gift). Church sponsor checkout: after launch. Claude GitHub App now covers the Website repo.

- 2026-12-08 — First-time welcome built to Barbara's approved demo (replaces the old 7-step setup). Published on her
  "Publish". Replay: https://app.scepter.mom/?welcome=replay

- 2026-12-07 — Reminders v2 (morning + evening) and the prayer orb reveal published on Barbara's "Publish". She
  approved the 14 messages (evening 6 changed by her).
- 2026-12-07 — Design checkpoint: audit reported, Barbara approved all fixes ("Make all of the changes"); one shared
  tokens file, spacing scale, one motion curve, fonts in the app, Garamond headings, no codes/counts. Published
  2026-12-08 on her "Publish", with the app.scepter.mom hand-off (ADDRESS script in index.html).
- 2026-12-08 — Domain move: Barbara owns scepter.mom (Porkbun). Steps given (org domain verification TXT, apex A/AAAA
  → GitHub Pages, www + app CNAME → scepter-mom-app.github.io, delete Porkbun pixie parking). She verified the domain
  in the org, set Website → scepter.mom and App → app.scepter.mom; the switch (BASE_PATH /, CNAME, address.json,
  APP_URL defaults) published on her "Publish". Still to do: Supabase Site URL/redirects, APP_URL secret, Stripe portal
  link, MailerLite links, Enforce HTTPS, re-add the home-screen app and reminders on the new address.

- 2026-12-07 — Daily prayer orb wait + line-by-line reveal built (demo PrayerRevealC). On branch, waiting for her
  "Publish".

- 2026-12-07 — Night theme for the whole app built (Automatic / Always light / Always dark; dim palette; never flips
  mid-use; recap night colours). Published with the splash on Barbara's "Publish". Waiting for her iPad check.

- 2026-12-07 — Opening splash built (Barbara's design: app wordmark and colours, plain startup image, drift out and
  fade). Published 2026-12-07 with the night theme.

- 2026-12-07 — Milestone 10 (admin area, legal pages, account deletion) built and published on Barbara's "Publish"
  (migration applied, `account` deployed). Waiting for her iPad test (admin tabs, legal links, delete with a second
  test account, never her own).

- 2026-12-06 — Milestone 9 (morning reminders) built and published on Barbara's "Publish" (migration applied,
  `reminders` deployed). Barbara's iPad test 2026-12-06: home screen, sign in, turn on, the reminder arrived
  ("Yes the reminder worked"). **Approved by Barbara 2026-12-07** ("it worked. Onward"). Recap verse page fix
  (sized by verse length, no focus box) published and confirmed. Next: Milestone 10.

- 2026-12-06 — Milestone 8 (night prayer) published. **Approved by Barbara 2026-12-06** on her iPad ("All is
  functioning well") once silent mode was off (iPad mutes web speech in silent mode). Later, by Barbara: replace the
  voices (designed voices), choose a lighter intro/exit sound, prayers 18–30 (sent
  2026-12-09, now in). Next: Milestone 9, morning reminders + add-to-home-screen guide.

- 2026-12-06 — Milestone 7 (Ask for Wisdom) built and published on Barbara's "Publish" (migration + `wisdom`
  function). **Approved by Barbara 2026-12-06** after her phone test (answer, save, delete, Level 2 → support screen).
  Her change: AI note on wisdom answers smaller + lighter (`--grey-light`, lightest AA grey). Barbara confirmed
  `RESEND_API_KEY` is set in Supabase. Next: Milestone 8, night prayer.

- 2026-12-06 — Milestone 6 built and published (migration + gift function). Barbara added her admins row,
  made church codes on /admin and tested redeeming: **approved by Barbara 2026-12-06** ("everything is tested
  and works"). `RESEND_API_KEY` set in Supabase (confirmed by Barbara 2026-12-06).
  Next: Milestone 7, Ask for Wisdom.

- 2026-12-06 — "Your week with God" built (brand look, magazine, skipped empty pages, no counts, iPad layout,
  Sunday card, Look-backs). Published 2026-12-06 (migration + weekly-recap function). **Approved by Barbara on her
  iPad 2026-12-06** ("That looks great"). Her changes: page line grows one equal step per page (page n of N =
  n/N of the width); shapes glide between pages; colours switch on the tap. iPad smoothness: no live CSS blur
  or blend modes over moving colour (soft radial-gradient shapes, pre-drawn grain tile); move by transform only.

- 2026-12-02 — Safety check built (SAFETY AND LEGAL 1 + CRISIS CALIBRATION): three levels, every entry checked
  (locked or not), "I'm safe, take me back", Level 1 quiet line, anonymous Level 2 count, "Written with AI,
  grounded in Scripture." on AI prayers. Old pattern check (`crisis.ts`) removed.
- 2026-12-02 — Four-movement journal built (Come, Linger, Ask/Thank, Rise; Today / My story / Free write;
  words; prayer requests; several entries a day; safety check on every entry). Published 2026-12-02 (migrations + journal-prompts deployed).
  Next: Barbara's phone test (with the M5 payment test), then search and "Your week with God".
- 2026-12-02 — 18+ (sign-in + one-time AgeCheck), health data consent (onboarding step 6, /consent, Settings
  withdraw), onboarding AI disclosure, no-persona prompt rules, NEVER "therapy" wording test, support screen
  "can't reach out" line. Published 2026-12-02.

- 2026-12-01 — Spec and CLAUDE.md created.
- 2026-12-01 — Milestone 1 built and approved. Live at scepter-mom-app.github.io/App/.
- 2026-12-01 — Crisis support screen live (911 → 988 → DV Hotline), footer "More help" link.
- 2026-12-01 — Custom SMTP live: Resend (free), domain scepter.mom verified (DNS at Porkbun: DKIM TXT
  resend._domainkey, CNAME rsend + send -> *.forge.rmta.net, TXT _dmarc p=none). Supabase SMTP: host
  smtp.resend.com:465, user resend, sender no-reply@scepter.mom "Scepter". Supabase email limit now 30/hour.
  Magic Link template has a plain line with {{ .Token }} (typed on iPad; the styled HTML version can be
  pasted later from a computer). Confirm-signup template: check it also includes {{ .Token }}.
- 2026-12-01 — Migration 20261201000000_profiles applied to project lbyafoqqfougapkicbpv. Auth Site URL
  and redirect URL set to https://scepter-mom-app.github.io/App/.
- 2026-12-02 — Milestone 5 published and connected in Stripe TEST mode: STRIPE_SECRET_KEY and
  STRIPE_WEBHOOK_SECRET set in Supabase; webhook destination .../functions/v1/stripe-webhook with the 7
  subscription/checkout events; Customer Portal saved (cancel at period end, no plan switching).
  Journal export added. Barbara tested payments (card 4242) and confirmed they work (2026-12-06).
- 2026-12-01 — **Milestones 3 and 4 tested and approved by Barbara on her iPad** ("It's all working").
  Fixes on the way: service_role grants (42501), longer client wait + re-check for a saved prayer,
  CORS/500 hardening, today's journal entry shown in the list. Next: Milestone 5 (payments).
- 2026-12-01 — Milestone 4 built (journal, voice, highlighter, answered, lock, personalization themes).
  "Answered" applies to journal entries AND daily prayers (Barbara, 2026-12-01). Published 2026-12-01.
  Barbara to test M3 + M4 together now that Resend SMTP works.
- 2026-12-01 — Milestone 3 published; Anthropic key set in Supabase secrets by Barbara.
- 2026-12-01 — Milestone 3 built: WEB (engwebp) data, draft verse library (530 refs, all `reviewed: false`),
  65 fallback prayers, prayers/ai_calls tables, daily-prayer function, Today screen. Network: this repo's
  cloud environment `scepter-app` allows ebible.org. Waiting: Barbara's OK to publish, Anthropic key,
  her verse review.
- 2026-12-01 — Milestone 2 live and connected: Barbara signed in and finished onboarding on her iPad.
  Fixed: onboarding save used upsert (refused, see Supabase notes); old installs kept stale code, so
  the service worker is now registered in `src/lib/pwa.ts` and reloads on update. Waiting for her to
  finish the rest of the M2 phone test (Settings toggle, reopen, More help, sign out) and give OK.

## SAFETY AND LEGAL (Barbara, 2026-12-02; full text in SPEC "Update — 2026-12-02")

- **Crisis calibration, three levels, everywhere** (prayers, journal, Ask for Wisdom, recap). Decide by
  meaning, not keywords ("this laundry is killing me" is Level 0).
  - Level 0, hard day/week (the vast majority): normal warm response. No support card, no hotline
    buttons, no "are you okay?". Footer line stays.
  - Level 1, heavy but not danger (lasting hopelessness, burden, numbness): normal response plus ONE
    quiet line at the end linking to `/support`, at most once per week. Never a separate screen.
  - Level 2, real risk (suicide/self-harm, wanting to die, plan or means, someone hurting her or her
    kids, threats, unsafe now): pause and show the support screen (911, 988, DV Hotline) with
    "I'm safe, take me back", which returns her to where she was. No nagging. Not re-shown that day
    for the same entry.
  - Unsure 0 vs 1 → 0. Unsure 1 vs 2 → 1, unless she mentions harming herself or others, or danger.
  - Never show her the words "crisis", "concerning", "flagged" or "detected" in messages about her
    (support screens, recaps, prayers). Exceptions: the footer "In crisis? Call or text 988" and the
    official name "988 Suicide & Crisis Lifeline".
- **Journal:** more than one entry per day is allowed; the recap counts days she showed up.
  - Test set of ≥40 phrases (≥25 L0, ≥8 L1, ≥7 L2) must all pass before launch; L0 never triggers a screen.
- **Lock rule (changed 2026-12-02, replaces "locked entries never leave the database"):** locked
  entries are never used for personalization, My Story prompts or recaps. They ARE included in her own
  search and DO get the safety-only check, which she is told about clearly.
- **AI never quotes her journal**, never names people or specifics she wrote; themes only, and only
  with personalization on. Journal prompts are questions (one sentence, <25 words), never advice,
  no "should"; they pass the second check, else the library prompt is used as written.
- **Weekly recap** ("Your week with God"): stored privately, never shared; only the closing verse card
  may be shared. Never mention missed days or streaks. Cards 4 and 7 use journal themes only with
  personalization on (otherwise her chosen categories). Support card only after a Level 2 that week.
- **Search** runs only on her own rows via RLS; terms are never logged, sent to AI or analysed.
  Former members can still search and read.
- **Safety check on every submitted text** (journal, prayer sentence, Ask for Wisdom, everything;
  locked or not; personalization on or off). Only job: choose Level 0/1/2. Result never used for
  prayers, prompts, recaps, personalization, analytics or marketing. Two stages: (a) server-side
  risk-word screen; most text never goes further; (b) only matches go to `AI_MODEL_CHECK` to decide
  the level by meaning. Store ONLY the level per entry and an anonymous monthly Level 2 count (no
  user id, no text). Never store or log the text. Tests: L2 in a locked, non-personalized entry still
  shows the support screen; L0 never does; no text stored or logged.
- **Health data consent** (onboarding, before her first typed text): plain-words screen (what, why,
  safety check, never sold, processors Supabase + Anthropic, delete anytime), unchecked "I agree"
  checkbox separate from Terms. Without it: no journal and no typed prayer sentence, but categories
  and prayers still work. Withdraw in Settings (offers deleting journal + typed content). Store
  consent date + policy version.
- **18+:** at sign-up, required "I'm 18 or older" checkbox; if not, stop kindly, create no account.
- **AI disclosure:** every AI-written prayer, prompt, wisdom answer and recap shows "Written with AI,
  grounded in Scripture." (grey fine print). Onboarding says once that prayers are written with AI and that
  Scepter is not a person, a counselor or an emergency service (`src/data/disclosures.ts`).
- **No persona:** the AI never says "I" as itself, never claims feelings, never presents itself as a friend,
  companion or counselor. Prayers are in HER voice ("Lord, ...").
- **Never "therapy":** user-facing text (app, emails, page titles, metadata) never uses therapy, therapist,
  counseling, counselor, mental health support, treatment, diagnose. `src/test/wording.test.ts` fails the
  build otherwise; exceptions: the Terms, the support page, and the onboarding disclosure (saying what Scepter
  is not). AI drafts with these words fail validation. Every AI feature points to a professional or pastor
  when a question needs one; never diagnoses or advises (medical, legal, financial, mental health).
- **Pages (Milestone 10), plain English for lawyer review:** Terms (18+; not monitored by people; not an
  emergency service; not therapy or professional advice; AI can make mistakes; limitation of liability; how to
  cancel; Wisconsin law), Privacy Policy with a separate Consumer Health Data section, and "How Scepter keeps
  you safe" (public). All three linked from onboarding, Settings and the footer (website links are in the
  Website repo).
- **Support screen** also says: "Scepter can't reach out to you or contact anyone for you. If you're in danger,
  please call now."
- Not reviewed by a lawyer yet; Barbara will before launch. Build so it's ready for that review.
