# Scepter: quality control program

Owner: Barbara (founder). Last reviewed: December 18, 2026. What we told the insurers: `docs/insurance-commitments.md`.
This page describes what the app does today. Anything not yet in place is marked **To do (Barbara)**.

## 1. Scripture is never written by AI

- Every verse comes word for word from the World English Bible (eBible.org `engwebp`, public domain).
  `scripts/build-verses.ts` downloads the published file, records a SHA-256 fingerprint of it, and copies each
  verse's text into `src/data/verses.json`. Verse text is never typed by hand or written by AI.
- The verse library (`src/data/verse-library.json`) is a list of references chosen by topic. Barbara approved every
  verse and its "About this verse" line on Admin › Verses (December 14, 2026). Only approved verses are ever shown,
  and she can remove one at any time.
- The verse a mom sees under her prayer is taken from the library, not from the AI. The AI writes only the prayer.
  An automatic rule rejects any prayer that contains a Bible reference, or quotes five or more words that are not
  in that day's verse.

## 2. Rules for every AI answer, and a second check

- The AI writes only on our servers (Supabase Edge Functions); the app never talks to it directly.
- Written rules (`supabase/functions/_shared/prompts.ts`) tell it to be grounded in Scripture, warm and humble:
  no prosperity gospel, no guilt or shame, no denominational debates, no medical, legal, financial or
  mental health advice, never speak as a person, never quote Scripture except the verse provided.
- Every draft then goes through:
  1. automatic rule checks (`validate.ts`): length, starts "Lord", ends "Amen.", no references, no banned words;
  2. a second review by a separate AI model, with its own strict rules (prayers, journal prompts, look-backs and
     wisdom answers each have one);
  3. if either fails, one new try; if that also fails, a prayer Barbara wrote and approved (65 backup prayers)
     or a fixed answer is used instead.
- Every AI answer is labelled "Written with AI, grounded in Scripture." Each mom has a daily limit on AI requests.

## 3. Safety check on what moms type

- Everything a mom types (journal entries, locked or not, her prayer sentence, wisdom questions) gets a
  safety-only check. Its only job is to choose Level 0 (a hard day), 1 (heavy, one quiet line pointing to help)
  or 2 (danger: the help screen with 911, 988 and the DV Hotline).
- It decides by meaning, not keywords. A word screen runs first; only possible matches go to the AI to decide.
- Only the level is stored, plus an anonymous monthly count of help screens. The text is never stored or logged
  by the check.
- Before launch, 49 test sentences must all be judged correctly (Admin › Safety test). First run December 14,
  2026: 48 of 49; the rules were fixed and the rerun passed all 49. **To do (Barbara):** run it again the week of launch.

## 4. Feedback and sampling

- **"Not quite" button:** under every daily prayer, a mom can tap "Not quite" and add a note. Admin › Prayers ›
  "Not quite" lists every one from the last 30 days, with names hidden.
- **Admin AI sample:** Admin › Prayers shows 30 AI prayers from the last 7 days, picked at random, with names
  hidden and no way to tell whose they are. Admin can never see journal text.
- **Weekly sampling: To do (Barbara), starting the week of launch.** Each week, Barbara reads the sample and every
  "Not quite", and looks for: anything untrue to Scripture, a promise God hasn't made, guilt or shame, advice
  (medical, legal, money, mental health), a sentence speaking as a person, a wrong or awkward name, or a prayer
  that doesn't fit the topic. Write the date and anything found in the log below.
- **When something is wrong:** remove a verse on Admin › Verses (it stops at once), or ask the developer to
  tighten the written rules; the change is tested and published like any other. To stop all AI writing at once,
  delete `ANTHROPIC_API_KEY` in Supabase › Edge Functions › Secrets: every prayer then comes from the backup
  prayers (the safety check falls back to a fixed list of danger phrases until the key is restored).

| Week of | Checked by | Found | Action |
| --- | --- | --- | --- |
| | | | |

## 5. How changes are tested before they go live

- Work happens on a separate branch. About 1,000 automated tests run on every change: payments, code
  redemption, the help screen, privacy rules on every database table (a test fails if any table lacks them),
  the "never therapy" wording check, colour contrast, and more.
- Publishing happens only from `main`, only on Barbara's go-ahead. GitHub runs every test and the license check
  again; if anything fails, nothing is published. Database changes and server functions are applied by a
  separate GitHub step after their own checks.
- Barbara tests each new feature on her phone or iPad before approving it.

## 6. Code copyright check

- `npm run license-check` (`scripts/license-check.mjs`) lists every outside package the app and its servers use
  (about 520, mostly tiny building blocks) with the license each one declares, and fails if any license is not on
  the allowed list: MIT, ISC, BSD, 0BSD, Apache-2.0, OFL-1.1 (fonts), BlueOak-1.0.0, Unlicense, CC0, Python-2.0.
- Two build tools that never ship inside the app are allowed by name only: lightningcss (MPL-2.0) and
  caniuse-lite (browser data, CC-BY-4.0). Any new package with those licenses fails until it is reviewed.
- It also checks that the server functions use only packages pinned in the app's package list.
- It runs at the start of every build. If it fails, the build fails and nothing is published.
- Fonts, Scripture, images and sound are listed in `docs/third-party-licenses.md`; anything whose license can't be
  checked is marked **To do (Barbara): confirm license**.

## 7. Monthly checklist

Write the date when done.

- [ ] Run `npm audit` (or ask the developer to). Update any package with a security fix, run the tests, publish.
- [ ] Run `npm run license-check`; it should say "passed".
- [ ] Confirm two-step login is still on for GitHub, Supabase, Gmail, Stripe, Porkbun, MailerLite, Anthropic and
  ElevenLabs (see `docs/insurance-commitments.md`).
- [ ] Review the AI sample and every "Not quite" note on Admin › Prayers, and the notes on Admin › Feedback.
- [ ] Look at Admin › Overview for anything unusual (sudden jumps in sign-ups or cancellations).
- [ ] Check the Anthropic usage page for a sudden jump in AI use.
- [ ] Check Supabase, Stripe, GitHub and Anthropic for security emails or notices.
- [ ] Re-check the help numbers on /support (911, 988, DV Hotline 1-800-799-7233 / text START to 88788).
- [ ] **To do (Barbara):** turn on GitHub's free security alerts for the App repository (Dependabot alerts).

| Month | Done by | Notes |
| --- | --- | --- |
| | | |
