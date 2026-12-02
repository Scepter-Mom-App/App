# Scepter — Product Specification

> This is the founder's original brief (Barbara, December 1, 2026), saved word for word.
> It is the source of truth for the product. If anything here changes, update this file
> and note the date of the change at the bottom.

---

You are building Scepter, a prayer web app for Christian single mothers. I'm the founder, Barbara. I'm not a developer and I work from an iPad, so explain every step I have to do myself in plain words, one step at a time, and wait for me to confirm before moving on.

FIRST, before writing any app code:
1. Save this entire message to `docs/SPEC.md` in the repo so it survives future sessions.
2. Create a `CLAUDE.md` that summarizes the product, the stack, the rules in "Non-negotiables" below, and the build order, and tells future sessions to read `docs/SPEC.md`.
3. Show me the plan for Milestone 1 and wait for my "go."

====================================================================
WHAT SCEPTER IS
====================================================================
Scepter gives a single mom a personal, Scripture-grounded prayer every day, a private place to journal, and calm at night. It's named for Esther 5:2: the king held out his golden scepter, and she was welcome, seen and heard. Our line is "Come boldly" (Hebrews 4:16).

Keep it simple. Three daily habits, done beautifully: a personal prayer, a short journal entry, a night prayer. No social feed, no streak pressure, no clutter. We add features later based on founding-member feedback.

Audience: Christian single moms, tired, busy, often on a phone at 6 AM or 10 PM. Every screen must work one-handed on a phone and load fast.

====================================================================
STACK (I want to own everything and keep monthly costs low)
====================================================================
- Frontend: Vite + React + TypeScript, built as a PWA (installable to the home screen, works offline for already-loaded content).
- Hosting: GitHub Pages from this repo, on the subdomain `app.scepter.mom`. My marketing site is already at `scepter.mom` (repo `Scepter-Mom-App/Website`). Handle client-side routing so deep links work on GitHub Pages.
- Backend: Supabase (Auth, Postgres with Row Level Security on every table, Edge Functions, scheduled jobs). Nothing secret ever goes in frontend code.
- AI: Anthropic API, called only from Supabase Edge Functions. Model names live in environment variables (`AI_MODEL_PRAYER`, default `claude-sonnet-5-5`; `AI_MODEL_CHECK`, default `claude-haiku-5-5`).
- Payments: Stripe Checkout, Stripe Customer Portal and Stripe webhooks (handled in an Edge Function).
- Email: I use MailerLite for marketing. Transactional emails (login links, gift codes, receipts) go through Supabase Auth emails and Stripe receipts for now.
- Ask me before adding any other paid service or dependency with a monthly fee.

====================================================================
BRAND AND DESIGN
====================================================================
Match my landing page: `index.html` in the `Scepter-Mom-App/Website` repo (I'll add read access, or paste it if you need it). Swiss/editorial, luxurious, calm. Lots of white space, strong typography, thin rules, no cartoons, no gradients, no stock-photo clichés, no emoji.

- Colors: Tyrian #66023C (primary), secondary #7E1250, gilt #A88550 (sparingly), ink #1B1320, paper #F5F4F2, grey #6E6672, rule #D8D3D6.
- Fonts: EB Garamond (Scripture, prayers, headings), Schibsted Grotesk (interface text). Load from Google Fonts.
- Wordmark: "Scepter." with the period in Tyrian.
- Scripture is always set in EB Garamond with its reference beneath it.
- Accessible: WCAG AA contrast, real buttons, visible focus, respects reduced motion, text sizes that scale.

====================================================================
SCRIPTURE RULES
====================================================================
- Translation: World English Bible (WEB), which is public domain. Download the WEB text from a public-domain source (for example eBible.org's `eng-web` files) and build `src/data/verses.json` from it at build time. Never write verse text from memory.
- Everywhere the WEB says "Yahweh," show "the Lord" (fix capitalization at the start of a sentence: "The Lord"). Do the same for "Yah."
- Verse library: `src/data/verse-library.json` maps categories to verse references only (text is pulled from verses.json). Aim for 40 to 60 references per category. Categories:
  - Carrying: money stress, loneliness, co-parenting conflict, exhaustion, worry about my kids, fear and anxiety, mom guilt, needing strength, a hard decision
  - Celebrating: a win or milestone, gratitude
  - Always available: rest (for night), something else (general comfort)
- Draft the library, then export it as a simple list grouped by category so I can review and cut verses before launch. Mark it `reviewed: false` until I approve each category.
- Never repeat a verse for the same user until every verse in that category has been used.

====================================================================
FEATURES (build in this order; see Milestones)
====================================================================
1. ACCOUNTS AND ONBOARDING
- Sign in with email magic link (no passwords). Optional Sign in with Apple and Google later.
- Onboarding, short and warm, one question per screen:
  1. Her first name.
  2. "What's on your heart today?" The categories above as large tappable choices, grouped under Carrying and Celebrating. Multi-select allowed.
  3. Optional: her children's first names (used only in prayers, never shown elsewhere). She can skip.
  4. Reminder time for her morning prayer (default 6:30 AM, her local time zone).
  5. Privacy promise screen: her journal is private, we never sell data, and she controls personalization.

2. THE DAILY PRAYER (the heart of the app)
- Home screen each morning: "Good morning, [name]," then today's prayer.
- She taps what's on her heart today (pre-filled from yesterday) and can optionally type one sentence.
- The app picks an unused verse from her categories, then the AI writes a short personal prayer around it (120 to 180 words), in first person ("Lord, ..."), warm, plain-spoken and hopeful, using her children's names when she provided them. It ends with "Amen."
- Layout: the verse with its reference; the prayer; one small "step for today" (one sentence, practical and doable).
- She can save a prayer to her collection, copy it or share it as a styled image card.
- Thumbs up or down plus an optional note on every prayer (feeds the quality review).
- Celebration days feel celebratory: thankful, joyful, giving God the glory.
- If the AI is slow or down, show a pre-written fallback prayer for that category (store at least 5 per category).

3. PRAYER JOURNAL
- Simple daily entry: a gentle prompt tied to today's verse, a free-text box, and voice-to-text using the browser's speech recognition. Transcribe only; never record or store audio.
- Highlighter: she can highlight lines in her entries and in saved prayers.
- "Answered" marker: she can mark a past prayer request as answered and add a note. An "Answered prayers" view shows them over time.
- Per-entry lock: a locked entry is never sent to the AI for any reason.
- Personalization is OFF by default. If she turns it on, the AI may use high-level themes from her unlocked entries (for example "she's been worried about work"). It never quotes her entries back, and never mentions specific details she wrote.
- Entries are private to her through Row Level Security. Not even the admin view can read journal text.

4. ASK FOR WISDOM
- She describes a decision or situation. The response has three parts: 2 to 3 relevant verses (from the library or WEB text), "things to weigh" (gentle, balanced, biblical perspective), and a short prayer.
- Never gives legal, medical, financial or mental-health advice. Points to a professional when the question needs one.
- Never tells her what God's specific will is for her life, never claims prophecy, never shames.

5. NIGHT PRAYER
- One tap from the home screen in the evening. It's read aloud so she doesn't need to look at the screen (use the browser's speech synthesis, pick the calmest available voice; allow me to swap in pre-recorded audio later).
- Sequence: soft background sound (royalty-free, from Pixabay or CC0 on Freesound; list the files and licenses in `docs/AUDIO_CREDITS.md`), guided breathing (about 1 minute), a rest verse, a short prayer, and it ALWAYS ends with: "I can rest now. God is in charge."
- The screen dims to near-black while it plays. A sleep timer fades out the sound.

6. REMINDERS
- A gentle morning push notification at her chosen time ("Your prayer for today is ready, [name]."). Use Web Push with VAPID keys and a Supabase scheduled job.
- On iPhone, push only works after she adds Scepter to her home screen, so show a friendly one-time guide for doing that.

7. PAYMENTS AND MEMBERSHIP
- Plans (all prices in one config file so I can change them):
  - Monthly: $4.99/month with a 7-day free trial.
  - Yearly: $39/year with a 7-day free trial. (I may raise this to $49. Never above that.)
  - Founding member: $30/year, locked in for as long as she stays a member. Available only until I turn it off in config.
- Free without paying: onboarding plus 3 daily prayers, so she can feel it before the paywall. Then a calm, honest paywall screen (no fake countdowns, no dark patterns).
- Stripe Customer Portal for managing or canceling the subscription. Canceling is easy and clearly visible.
- GIFT A MEMBERSHIP (required at launch): anyone can buy one year of Scepter for a mom ($39, one-time) without an account. They get a gift code by email and a printable or shareable gift card in Scepter's style, with an optional personal message. The mom redeems the code at sign-up for one free year, no card required.
- CHURCH SPONSORSHIPS (simple version at launch): from the admin area I can create a batch of codes for a church (church name, number of codes, expiry). Redeeming works like a gift. Track redemptions per church.

8. SAFETY (applies to every AI feature)
- System prompts enforce: biblically grounded, warm, humble, no denominational fights, no prosperity-gospel promises ("God will make you rich"), no guilt or shame, no medical/legal/financial advice, never quotes Scripture that isn't in the WEB text we provide, and never invents verse references.
- Every AI response passes a second check (the `AI_MODEL_CHECK` model) for tone, theology red flags, invented references and harmful content. On failure: regenerate once, then use the fallback prayer.
- Crisis detection on anything she types (prayer sentence, Ask for Wisdom, and journal entries only if personalization is on and the entry is unlocked). If there are signs of self-harm, suicide, abuse or immediate danger, stop the normal flow and show a calm support screen: call or text 988 (Suicide & Crisis Lifeline), the National Domestic Violence Hotline 1-800-799-7233, and 911 for emergencies. Never try to counsel her through a crisis with AI.
- A small "In crisis? Call or text 988" line in the app footer at all times.
- Rate limits on AI calls per user per day to control cost and abuse.

9. ADMIN (just for me, protected by an admin role)
- Weekly sample of AI outputs (prayers and wisdom responses, never journal text) with their ratings, so I can review quality.
- Thumbs-down feed with notes.
- Verse library review: approve or remove verses per category.
- Gift and church code management with redemption counts.
- Simple metrics: sign-ups, trial starts, paying members by plan, cancellations, gifts sold.

10. LEGAL AND PRIVACY PAGES
- Draft a plain-English Privacy Policy and Terms of Service for me to review with a lawyer. Include: what we collect, that journals are private, that we never sell data, that AI generates prayers, that it isn't professional advice, data deletion, and a contact email: scepter.mom.app@gmail.com.
- Account deletion in Settings, which removes all of her data.

====================================================================
NON-NEGOTIABLES
====================================================================
- Her journal is sacred. RLS on everything, locked entries never leave the database, no analytics on journal content.
- Never store audio.
- No secrets in the repo. Use `.env` files that are gitignored, and Supabase/Stripe/Anthropic secrets set in their dashboards. Give me a checklist of every key I need to create and exactly where to paste it.
- Scripture text only from the WEB file, with "the Lord" instead of "Yahweh."
- Keep the interface simple. If a feature adds clutter, ask me first.
- Write tests for payments, code redemption, RLS policies and the crisis screen.

====================================================================
MILESTONES (stop after each one, show me how to test it on my phone, and wait for my OK)
====================================================================
1. Project setup, design system (colors, fonts, wordmark, core components), PWA shell, deploy to GitHub Pages at app.scepter.mom.
2. Supabase connected: magic-link accounts, onboarding, user profile, RLS.
3. WEB text import and verse library (with my review export), then the daily prayer with the AI, the safety check and fallbacks.
4. Prayer journal: entries, voice-to-text, highlighter, answered prayers, lock, personalization toggle.
5. Payments: plans, trial, paywall, Customer Portal, webhooks. Test fully in Stripe test mode.
6. Gift a membership and church codes.
7. Ask for Wisdom with full safety.
8. Night prayer with audio.
9. Morning reminders and the add-to-home-screen guide.
10. Admin area, privacy and terms pages, account deletion, final design polish.

After Milestone 10, give me a pre-launch checklist: switching Stripe to live mode, the Supabase plan I need, DNS for app.scepter.mom, and a test script I can follow on my phone.

---

## Change log

- 2026-12-01 — Spec saved from the founder's original brief.
- 2026-12-01 — Barbara: onboarding gets a 6th screen after the privacy promise asking her to turn on
  journal personalization, with a one-tap "Yes, turn it on" (and an equally visible "Not now").
  Personalization is still off unless she says yes. She can change it anytime in Settings
  (a minimal Settings page now exists, linked from the running head).
- 2026-12-01 — Sign-in emails contain both a magic link and a 6-digit code, because links from email
  open in Safari rather than the installed home-screen app on iPhone.
- 2026-12-01 — Barbara: on the crisis support screen, every number is a one-tap button to call or
  text: Call/Text 988, Call 1-800-799-7233 / Text START to 88788 (the DV Hotline's text line), and
  Call/Text 911 (with a note that text-to-911 isn't available everywhere). The screen lives at
  `/support` and the footer adds a "More help" link to it.
- 2026-12-01 — Barbara: crisis screen order is 911 first (immediate danger), then 988, then the DV Hotline. Keep the footer "More help" link.
- 2026-12-01 — Barbara: Scripture comes from eBible.org's official World English Bible edition that
  uses "the LORD" for the divine name (`engwebp`: 66 books, public domain), used exactly as
  published, so it can be credited as the World English Bible. This replaces downloading `eng-web`
  and changing "Yahweh" to "the Lord" (eBible asks that changed text not be called the WEB).
  "LORD"/"GOD" are displayed in small capitals, and read aloud as "Lord"/"God".
- 2026-12-01 — Barbara: daily prayers can also be marked "Answered" with an optional note. The
  "Answered prayers" view shows answered journal entries and answered daily prayers together, newest first.
- 2026-12-02 — Milestone 5 decisions (Claude, for Barbara's review): the founding plan also has the
  7-day trial; a free trial is offered once per person; after the 3 free prayers only new daily prayers
  need membership (superseded the same day: see the journal rule below); prices use Stripe price_data from
  `supabase/functions/_shared/plans.ts`, so nothing has to be created in the Stripe dashboard.
- 2026-12-02 — Barbara: the journal is for members. Not yet a member: journal locked (invitation to
  join). Trial or paying member: full journal. Membership ended: read and delete entries only (enforced
  in the database). Founding offer ($30/year) closes automatically after 500 founding members
  (cancellations do not reopen places); the plans file switch can still close it early.
- 2026-12-02 — Barbara, for Milestone 8 (night prayer): reachable at any hour; from 8 PM to 5 AM (her
  local time) it is the main button on the home screen, so a mom who wakes at 2 AM sees it first. The
  night prayer screen stays dark with large text, since she'll be half asleep.
- 2026-12-02 — Barbara: Settings has "Export my journal", available to members and former members
  (read-only). It builds a plain-text file of every entry on her phone (nothing is uploaded) and opens
  the share sheet, or downloads it.
- 2026-12-02 — Barbara: the journal export is Scepter-branded. "Export my journal" opens
  /journal/export, a print-ready page (wordmark, Tyrian bar, EB Garamond, highlights, answered notes);
  "Save as PDF" uses the phone's print screen. The plain text file remains as a second option.
- 2026-12-02 — Barbara approved (to build in a new session): AI-personalized journal prompts.
  Level 1 (everyone): a fresh daily prompt shaped by today's chosen categories and her optional typed
  sentence. Level 2 (only if "Shape my prayers with my journal" is on): also uses the same broad journal
  themes as prayers (personalization_journal(): unlocked entries only), never quoting or naming specifics.
  Same safeguards as prayers: AI_MODEL_CHECK review, crisis words -> support screen, fallback to the
  hand-written prompts in src/data/journalPrompts.ts. Her typed sentence is never stored.
