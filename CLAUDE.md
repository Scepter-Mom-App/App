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

- World English Bible (WEB) only, built into `src/data/verses.json` at build time from a
  public-domain source (eBible.org `eng-web`). **Never write verse text from memory.**
- Replace "Yahweh" and "Yah" with "the Lord" ("The Lord" at sentence start).
- `src/data/verse-library.json` maps categories to references only; 40–60 per category;
  `reviewed: false` until Barbara approves each category. Provide a review export.
- No verse repeats for a user until every verse in that category has been used.

## Non-negotiables

- **Her journal is sacred.** RLS on everything. Locked entries never leave the database (never
  sent to AI). No analytics on journal content. Admin cannot read journal text.
- **Never store audio.** Voice-to-text transcribes only.
- **No secrets in the repo.** `.env` files are gitignored; Supabase/Stripe/Anthropic secrets live
  in their dashboards. Only public keys (Supabase anon key, Stripe publishable key, VAPID public
  key) may appear in frontend code. Keep `docs/KEYS_CHECKLIST.md` up to date with every key and
  exactly where to paste it.
- **Scripture text only from the WEB file**, with "the Lord" for "Yahweh."
- **Keep the interface simple.** Ask before adding clutter.
- **Write tests** for payments, code redemption, RLS policies and the crisis screen.

## AI safety (every AI feature)

- System prompts: biblically grounded, warm, humble; no denominational fights; no prosperity
  gospel; no guilt or shame; no medical/legal/financial/mental-health advice; never quote
  Scripture outside the provided WEB text; never invent references.
- Every response passes a second check with `AI_MODEL_CHECK`. On failure: regenerate once, then
  use a pre-written fallback (at least 5 per category).
- Crisis detection on user-typed text → calm support screen (988, DV Hotline 1-800-799-7233, 911).
  Never counsel a crisis with AI. Footer always shows "In crisis? Call or text 988".
- Per-user daily rate limits on AI calls.

## Build order (milestones)

1. Project setup, design system, PWA shell, deploy to GitHub Pages at `app.scepter.mom`.
2. Supabase: magic-link accounts, onboarding, user profile, RLS.
3. WEB import + verse library (with review export), daily prayer with AI, safety check, fallbacks.
4. Prayer journal: entries, voice-to-text, highlighter, answered prayers, lock, personalization.
5. Payments: plans, trial, paywall, Customer Portal, webhooks (Stripe test mode).
6. Gift a membership and church codes.
7. Ask for Wisdom with full safety.
8. Night prayer with audio (credits in `docs/AUDIO_CREDITS.md`).
9. Morning reminders (Web Push + VAPID + scheduled job) and add-to-home-screen guide.
10. Admin area, privacy and terms pages, account deletion, final polish.

After Milestone 10: pre-launch checklist (Stripe live mode, Supabase plan, DNS for
`app.scepter.mom`, phone test script).

## Progress

- 2026-12-01 — Spec and CLAUDE.md created. Milestone 1 plan shown; awaiting Barbara's "go".
