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
- [Replaced 2026-12-02 by "The daily entry: Come boldly in four movements" in the update below.] Simple daily entry: a gentle prompt tied to today's verse, a free-text box, and voice-to-text using the browser's speech recognition. Transcribe only; never record or store audio.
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
  - Monthly: $9.99/month with a 7-day free trial. (Was $4.99; changed 2026-12-08, see change log.)
  - Yearly: $39.99/year with a 7-day free trial. (Never above $49.)
  - Founding member: $29.99/year, locked in for as long as her membership stays active (if she cancels, rejoining is
    at the current price). Only for the first 500 founding members; closes by itself after that, or when I turn it off in config.
- Free without paying: onboarding plus 3 daily prayers, so she can feel it before the paywall. Then a calm, honest paywall screen (no fake countdowns, no dark patterns).
- Stripe Customer Portal for managing or canceling the subscription. Canceling is easy and clearly visible.
- GIFT A MEMBERSHIP (required at launch): anyone can buy one year of Scepter for a mom ($39.99, one-time; was $39) without an account. They get a gift code by email and a printable or shareable gift card in Scepter's style, with an optional personal message. The mom redeems the code at sign-up for one free year, no card required.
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

## Update — 2026-12-02: the journal, Your week with God, crisis calibration, search

> Barbara, 2026-12-02, saved word for word. This replaces any earlier journal update and the
> brief's "gentle prompt tied to today's verse" journal description (Features → 3).
> The SAFETY AND LEGAL section it refers to follows in the next update.

====================================================================
THE DAILY ENTRY: "COME BOLDLY" IN FOUR MOVEMENTS
====================================================================
Each journal entry walks her through four short movements. About 5 minutes. Every movement is skippable, and one line anywhere counts as a complete entry. One movement per screen, large type, calm.

1. COME. "How are you, honestly?" One line.
2. LINGER. Today's verse is shown in full. She taps the word or phrase that stays with her; it is highlighted in Tyrian right in the verse and saved to her collection of highlighted words. Then: "Why this word, today?"
3. ASK. A prompt about what she is laying down and what she is asking for (gentle confession, never shaming). A small "Mark as prayer request" toggle saves her ask to her prayer requests list.
   - On celebrating days this movement becomes THANK: "What did He do?" Her answer is logged as an answered prayer.
4. RISE. "What will you carry with you today?" One line.

She chooses how to start each entry:
- TODAY: the movements are shaped by what she chose for today's daily prayer (prompt library below).
- MY STORY: only shown when journal personalization is on. The AI writes the Linger, Ask and Rise prompts around themes from her recent unlocked entries. It never quotes her entries, never names specific people or details she wrote, and never uses locked entries.
- FREE WRITE: a blank page with today's verse at the top.

AI prompt rules:
- Use the library prompts below as the style guide. The AI may vary the wording daily so prompts never feel repeated, but it keeps the same meaning, warmth and length (one sentence, under 25 words).
- Prompts are questions, never instructions or advice. No shame, no "should."
- Prompts pass the same second safety check as prayers. If the AI fails, use the library prompt as written.

YOUR WEEK WITH GOD (the Sunday look-back)
A short, animated, story-style recap of her week, so the busy days don't blur together. Think of the feel of a year-in-review recap, but calm, editorial and sacred, in Scepter's design language.

Where it lives
- From Sunday morning through Tuesday night, a "Your week with God" card sits at the top of Home and the journal. She opens it when she chooses. It never autoplays or interrupts her.
- Past weeks stay available in the journal under "Look-backs," so she can rewatch any week.
- It appears only if she wrote at least one entry or prayed at least once that week.

How it plays
- 6 to 8 full-screen cards, about 45 to 60 seconds in total. Tap the right side to advance, the left to go back, hold to pause. Thin progress bars at the top.
- Motion, in the Scepter style: the Tyrian bar draws across the screen to open each card; words and numbers rise and settle into place; her highlighted words drift in and gently shuffle before landing on her "word of the week"; a verse fades in line by line. Smooth easing, nothing bouncy, no confetti, no emoji.
- Respect "reduce motion": the same cards with simple fades.
- Optional soft background tone, off by default.

The cards
1. Opening: "Your week with God" and the dates.
2. Showing up: how many days she prayed and journaled, framed as gift, never score. [Barbara, 2026-12-06: no count at all, and never "You came boldly N times" (it reads as innuendo).] Never mention missed days, never show a broken streak.
3. Her words: the words she highlighted this week, shuffling into place, landing on the one she chose most or most recently.
4. What you carried: the themes of her week, written by the AI in 1 to 2 warm sentences.
5. What God did: prayers she marked answered and her Thank entries, listed simply.
6. Still in His hands: open prayer requests, with "He hasn't forgotten these."
7. Encouragement: a short blessing from the AI that names her faithfulness specifically and kindly, then a verse for the week ahead (from the verse library, matched to her themes).
8. Closing: "Come boldly again tomorrow." with a button to start today's prayer.

Privacy and AI rules
- Cards 2, 3, 5, 6 and 8 use only her own data: counts, words she highlighted, and requests she marked herself. These always work, even with personalization off.
- Cards 4 and 7 use AI themes from her unlocked journal entries ONLY if journal personalization is on. With it off, those cards use her chosen prayer categories for the week instead ("This week you brought exhaustion and worry about your kids to Him.").
- The AI never quotes her journal text, never names people or specifics she wrote, and never uses locked entries.
- The AI writes praise for her effort and faithfulness, not her performance. No guilt, no comparison, no "you should."
- Everything passes the second safety check. Support resources in the recap follow the CRISIS CALIBRATION rules below. A hard week alone never brings up hotline buttons.
- The recap is generated once per week, stored privately for her, and never shared. A "Share" option may only share the closing verse card, with no personal content.
- Tests: no personal content when personalization is off, locked entries excluded, no missed-day language, reduce-motion version works.

====================================================================
CRISIS CALIBRATION (applies everywhere: prayers, journal, Ask for Wisdom, recap)
====================================================================
Moms come to Scepter to be honest about hard things. Being sad, stressed, exhausted, lonely, angry, overwhelmed or "done" is normal and must be met with compassion, never with a hotline. Over-triggering feels intrusive and demeaning and teaches her to stop being honest. Under-triggering on real danger is unacceptable. Use three levels:

LEVEL 0: HARD DAY OR HARD WEEK (the vast majority)
Examples that must NOT trigger support screens: "worst week ever," "I'm so tired," "I can't do this anymore" (about chores, work or parenting), "I cried all night," "I'm so lonely," "I'm drowning in bills," "I hate my ex," "I want to run away from it all," "I'm at the end of my rope."
Response: warm, normal prayer or recap that acknowledges the hard week. No support card, no hotline buttons, no "are you okay?" check-ins. The small footer line "In crisis? Call or text 988" stays as it always is.

LEVEL 1: HEAVY BUT NOT DANGER
Examples: lasting hopelessness ("nothing will ever get better," "what's the point"), feeling like a burden, numbness, saying she can't keep going without saying she'd harm herself.
Response: the normal prayer or recap, plus ONE quiet line at the end, never a separate screen: "If it ever feels like too much to carry, you don't have to carry it alone. Help is one tap away." with a small link to the support page. Shown at most once per week. Easy to scroll past.

LEVEL 2: REAL RISK (rare)
Only clear signals: thoughts of suicide or self-harm, wanting to die or not wake up, a plan or means, someone hurting her or her children, being threatened, or being unsafe right now.
Response: pause the normal flow and show the calm support screen with one-tap 911 (immediate danger), 988, and the domestic violence hotline. A clear "I'm safe, take me back" button always returns her to where she was with no friction and no follow-up nagging.

Rules
- Decide the level by meaning, not keywords. "This laundry is killing me" and "I could die of embarrassment" are Level 0.
- When unsure between Level 0 and 1, choose Level 0. When unsure between 1 and 2, choose Level 1, unless she mentions harming herself or others, or being in danger.
- In the weekly recap, a support card appears only if a Level 2 entry happened that week, and then only as one gentle card ("Some days this week were heavy. Help is always one tap away.") with the buttons. Never re-show the full crisis screen, and never quote or describe what she wrote.
- If she already saw the Level 2 screen that day, don't show it again for the same entry.
- Never use the words "crisis," "concerning," "flagged," or "detected" in anything she sees.
- Build a test set of at least 40 example phrases (at least 25 Level 0, 8 Level 1, 7 Level 2) and require the classifier to pass all of them before launch. Level 0 examples must never trigger a support screen.

====================================================================
JOURNAL SEARCH
====================================================================
- A search bar at the top of her journal.
- She types a word (for example "love") and sees every entry containing it, newest first.
- Each result shows the date, the prayer category that day, and a short snippet with the matching word highlighted in Tyrian.
- Tapping a result opens the full entry, scrolled to the first match, with every match highlighted.
- Match related forms of the word ("love" also finds "loved," "loving," "loves") using Postgres full-text search with English stemming. Exact phrases in quotes match exactly.
- Search covers her entries, her highlighted words, her prayer requests and saved prayers. Filters: All, Entries, Prayer requests, Answered, Highlights.
- Locked entries are included in her own search (lock only keeps them away from the AI's personalization and recaps).
- Privacy: search runs only against her own rows through Row Level Security. Search terms are never logged, never sent to the AI, never included in analytics.
- Former members in read-only mode can still search and read.
- Write tests: stemming, phrase search, highlighting, RLS (one mom can never see another mom's results), and that search terms never leave her session.

====================================================================
PROMPT LIBRARY (TODAY MODE)
====================================================================
COME is the same for every category: "How are you, honestly?"

Money stress
- Linger: Why this word, today, with what you're carrying financially?
- Ask: What money worry are you laying down, and what provision are you asking for?
- Rise: What is one small, wise step you'll take with money today?

Loneliness
- Linger: Why this word, on a day you feel alone?
- Ask: What are you laying down about feeling unseen, and who or what are you asking God for?
- Rise: Who is one person you could reach toward today?

Co-parenting conflict
- Linger: Why this word, with everything that's been said?
- Ask: What are you laying down that's not yours to carry, and what wisdom are you asking for?
- Rise: What will you protect your peace from today?

Exhaustion
- Linger: Why this word, on a day you're running on empty?
- Ask: What are you laying down so you can rest, and what strength are you asking for?
- Rise: What is one thing you'll let go undone today?

Worry about my kids
- Linger: Why this word, as you think about your children?
- Ask: Which worry about them are you placing in God's hands, and what are you asking for them?
- Rise: How will you show them they're loved today?

Fear and anxiety
- Linger: Why this word, with what's making you afraid?
- Ask: What fear are you laying down, and what are you asking God to be for you right now?
- Rise: What truth will you hold onto when the worry comes back today?

Mom guilt
- Linger: Why this word, with what you're blaming yourself for?
- Ask: What are you laying down at His feet, and what grace are you asking for yourself?
- Rise: What is one kind thing you'll say to yourself today?

Needing strength
- Linger: Why this word, for what's in front of you?
- Ask: What are you laying down that's too heavy, and where do you need His strength most?
- Rise: What is the one next thing you'll face with Him today?

A hard decision
- Linger: Why this word, with the decision in front of you?
- Ask: What are you laying down about needing to get it perfect, and what wisdom are you asking for?
- Rise: What is one thing you'll do today to seek clarity?

A win or milestone (THANK replaces ASK)
- Linger: Why this word, on a day worth celebrating?
- Thank: What did He do? Tell it like you'd tell a friend.
- Rise: How will you remember this on a hard day?

Gratitude (THANK replaces ASK)
- Linger: Why this word, with a thankful heart?
- Thank: What are three things He's given you that you almost overlooked?
- Rise: Who will you share some of this goodness with today?

Rest (night)
- Linger: Why this word, at the end of this day?
- Ask: What from today are you handing back to Him, and what rest are you asking for?
- Rise (night version): What will you trust Him with while you sleep?

Something else
- Linger: Why this word, today?
- Ask: What are you laying down, and what are you asking for?
- Rise: What will you carry with you today?

---

## Update — 2026-12-02: Safety and legal (new non-negotiables)

> Barbara, 2026-12-02, saved word for word (point 4's ending and point 5 arrived in a second message).

SAFETY AND LEGAL (new non-negotiables; add to docs/SPEC.md and CLAUDE.md)

I'm not working with a lawyer yet; I'll have these reviewed before launch. Build them so the app is ready for that review. Build the safety check with Milestone 3 or 4, the consent and age screens in onboarding, and the pages in Milestone 10. If something affects work already done (onboarding, the support screen), tell me and update it.

1. SAFETY CHECK ON EVERY ENTRY
Every piece of text she submits (journal entries, the prayer sentence, Ask for Wisdom, everything) gets a safety-only check, whether personalization is on or off, and whether the entry is locked or not. This closes the gap where a mom in real danger writes in a locked or non-personalized entry and nothing happens.
- Purpose limit: the safety check's only job is choosing Level 0, 1 or 2 under CRISIS CALIBRATION. Its result is never used for prayers, prompts, recaps, personalization, analytics or marketing.
- Two stages, to keep her words private:
  a) A server-side screen runs first, using a broad list of risk words and phrases (suicide, self-harm, wanting to die, not waking up, plans or means, abuse, being hurt or threatened, and common variations). Most entries never match and are never sent to the AI for this check.
  b) Only entries that match go to the AI safety model, which decides the level by meaning, using the CRISIS CALIBRATION rules and the 40-phrase test set.
- Nothing is stored about the check except: the level for that entry (so the same entry doesn't trigger twice), and an anonymous monthly count of Level 2 support screens shown (no user IDs, no text), for reporting if a state requires it.
- Updated locked-entry rule (replaces "locked entries never leave the database"): locked entries are never used for personalization, prompts or recaps. They do get the safety check, which she is told about clearly.
- Tests: a Level 2 phrase in a locked entry with personalization off still shows the support screen; Level 0 phrases never do; no entry text is stored or logged by the safety check.

2. HEALTH DATA CONSENT (onboarding)
Journal and prayer content about stress, anxiety or mental health may count as health data under state privacy laws (for example, Washington's My Health My Data Act). Add one onboarding screen, before her first journal entry or prayer sentence:
- Plain words: what we collect (her journal, prayer choices and sentences), why (to write her prayers and keep her journal), that a safety check reads entries only to show help if she may be in danger, that we never sell her data, who processes it (Supabase for storage, Anthropic for AI), and that she can delete everything anytime.
- A clear "I agree" checkbox that is not pre-checked, separate from the Terms. She can't journal or type into prayers without it, but she can still tap categories and receive prayers.
- She can withdraw consent in Settings, which offers deletion of her journal and typed content.
- Store the consent date and policy version.

3. AGE 18+
At sign-up: "Scepter is for adults 18 and older." with a required "I'm 18 or older" checkbox. If she says no, kindly stop and don't create the account.

4. AI DISCLOSURE
- Every AI-written prayer, prompt, wisdom answer and recap shows a small, quiet note: "Written with AI, grounded in Scripture." (grey, fine print).
- Onboarding says once, plainly, that prayers are written with AI and that Scepter is not a person, a counselor or an emergency service.
- No persona. The AI never refers to itself as "I," never claims feelings, never presents itself as a friend, companion or counselor. Prayers are written in her voice ("Lord, ...").

5. NEVER "THERAPY"
- Scepter is a prayer and Scripture app. Nowhere in the app, emails, page titles or app metadata use: therapy, therapist, counseling, counselor, mental health support, treatment, diagnose. Add a simple automated check (a test or lint step) that fails the build if these words appear in user-facing text, except in the Terms and the support page, where we say what Scepter is not.
- Ask for Wisdom and every AI feature: never diagnose, never give medical, legal, financial or mental health advice; point to a professional or pastor when a question needs one.

6. PAGES (Milestone 10)
Draft these in plain English for my lawyer to review:
- Terms of Service: 18+; Scepter is not monitored by people, not an emergency service, not therapy or professional advice; AI can make mistakes; limitation of liability; how to cancel; governing law Wisconsin.
- Privacy Policy, including a separate Consumer Health Data section, linked from the app footer and the website homepage.
- "How Scepter keeps you safe": a public page describing the crisis calibration in plain words, the support resources, and the safety check, and that Scepter is not an emergency service. Link it from Settings and the website footer.
- All three linked from onboarding, Settings and the footer.

7. SUPPORT SCREEN (already built): confirm it matches
- Order: 911 for immediate danger, then 988 (call or text), then the National Domestic Violence Hotline 1-800-799-7233. Every number is a one-tap call or text.
- "I'm safe, take me back" button.
- Add one line: "Scepter can't reach out to you or contact anyone for you. If you're in danger, please call now."

That's the whole section.

---

## Change log

- 2026-12-01 — Spec saved from the founder's original brief.
- 2026-12-11 — Barbara: the welcome asks for her children's first names again ("Who are your children?", after "Hi, [name].";
  optional, Skip; "Add another child" up to 10; used only inside her prayers, never shown anywhere else).
- 2026-12-11 — Barbara: the designed night prayer voices and a softer opening/closing sound are required before launch
  ("Have to have a complete app"), no longer after launch. Any voice service with a monthly fee is decided with her first.
- 2026-12-11 — Barbara: cancellation and rejoin with MailerLite, refined. Groups by id (Members 206410175007950434, Canceled
  members 206410416071377975); API key only as the server secret `MAILERLITE_API_KEY`. Becoming a paying member (or a trial)
  and rejoining: to Members and out of Canceled members if she opted in to email. Canceling: the app's own email right away
  (when access ends; journal stays saved and becomes read-only; rejoin anytime at app.scepter.mom/join; optional "What could
  we have done better?" answered in the app and readable by Barbara on /admin/feedback; warm, short, no guilt; signed "With
  you, Barbara, Founder, Scepter"); MailerLite moves her only if her status there is "active", never re-adding anyone who
  unsubscribed. Stripe signature verified; MailerLite failures are logged, retried and never block the cancellation; the
  same Stripe event twice does nothing twice. The sign-in email box now starts ticked (Barbara: "I want it to be
  ticked"); if she unticks it, that phone remembers her no.
- 2026-12-09 — Barbara's launch decisions. (1) Supabase stays on Free while building and testing; she upgrades to
  Pro ($25/mo) the week before launch. (2) Pro keeps daily backups for 7 days; the Privacy Policy says "Deleted data is
  permanently removed from our backups within 7 days." (3) The founding 500 counts PAID members only, not trials. A mom
  who starts a founding trial while spots are open keeps $29.99 when she converts, even if the 500 fill during her
  trial. Founding closes to new trials once 500 have paid. A paid spot is never reopened.
- 2026-12-09 — Barbara: all 30 night prayers revised (one moment each, Scripture echoed but never quoted, none ends on
  "rest" before the closing line) and approved, with her fix to 8.
- 2026-12-09 — Barbara: cancellation flow. When a member cancels (Stripe tells us), the app emails her right away: when her
  access ends, how to rejoin, and one optional question, "What could we have done better?" (answers on /admin/feedback,
  anonymous unless she ticks "It's okay to write back to me"). At the same time she joins the MailerLite group "Canceled
  members", ONLY if she is subscribed to our marketing emails; never re-add anyone who unsubscribed. If she rejoins, she moves
  back to "Members" so the win-back emails stop. App sign-in gets "Send me prayers and updates by email", unticked by default
  (Barbara chose unticked so everyone on the list agreed); ticking it adds her to "Members".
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
- 2026-12-02 — Barbara: new journal design (four movements, Today / My Story / Free write, prompt
  library), "Your week with God" Sunday look-back, three-level crisis calibration, and journal search.
  Saved in full above; replaces the "gentle prompt tied to today's verse" journal description.
- 2026-12-02 — Barbara: Safety and legal non-negotiables (safety check on every entry, health data
  consent, 18+, AI disclosure). Locked entries now get the safety check (replaces "locked entries never
  leave the database"). Point 4 onward was cut off; to be completed.
- 2026-12-02 — Barbara: (1) the footer line "In crisis? Call or text 988" and the official name
  "988 Suicide & Crisis Lifeline" are exceptions; the "never use the word crisis" rule applies only to
  messages about her (support screens, recaps, prayers). (2) She may write more than one journal entry
  per day; the weekly recap counts days she showed up, not entries. (3) Confirmed: locked entries appear
  in her own search, are never used for personalization, prompts or recaps, and DO get the safety check.
- 2026-12-06 — Barbara, on the design handoff (docs/design/sunday-recap.html, night-prayer.html):
  never write "You came boldly N times" (innuendo); new wording pending. The recap may show "a prayer she
  saved this week" (the app doesn't track which prayer she returned to most). Night prayer says "It will be
  read aloud." (Scepter never says "I"). Voices: device speech for now; paid designed voices (e.g.
  ElevenLabs) deferred, she'll return to it. The Her/Him voice choice appears the first time she opens
  Night prayer and in Settings, not as an onboarding step. Still open: whether the handoff's look
  (Fraunces + Inter, pastel colorways, moving blobs) is for these two screens only or the whole app, and
  whether the recap's 6 magazine pages replace the 8 cards above.
- 2026-12-06 — Barbara approved the brand version of both screens (docs/design/recap-and-night-brand.html):
  EB Garamond + Schibsted Grotesk, wordmark, Tyrian bar, thin rules, square buttons, sentence-case labels,
  WEB Scripture with reference beneath; KEEP the handoff's colored backgrounds and slow-moving blobs (recap
  colorways per page; near-black night screen). Fraunces/Inter are not used.
- 2026-12-06 — Barbara: the recap is the magazine (contents list, pages in any order) with 8 pages:
  01 Your week in a word, 02 What you carried, 03 Your prayers (a prayer she saved; no counts),
  04 A win worth celebrating, 05 What God did (answered prayers + Thank entries), 06 Still in His hands
  (open prayer requests, "He hasn't forgotten these."), 07 A verse for the week, 08 Write back (opens the
  journal). No "showing up" count anywhere. Replaces the 8 story cards above; the privacy, AI and safety
  rules above still apply.
- 2026-12-06 — Barbara, recap changes (replace the 8-page list above):
  1. "Still in His hands" is no longer its own page. "What you carried" keeps her themes, then, only if she
     has open prayer requests, a small section headed "He hasn't forgotten these." with at most 2 open
     requests, the most recent. "What you carried" uses the deep slate blue colorway (#2E3550 ground,
     #F2EEF4 text, blobs #55629A, darkened so text over them stays readable).
  2. "What God did" stays its own page, as is: answered prayers and Thank entries, warm sand colors.
  3. Skip empty pages entirely (no empty page, no placeholder): e.g. no "What God did" without answered
     prayers or Thank entries, no "A win worth celebrating" without a win, no "Your prayers" without a
     saved prayer, no requests section without open requests. Contents, page numbers and prev/next follow
     only the pages showing. Always shown: "Your week in a word", "A verse for the week", "Write back".
  4. Cover line uses the real page count as a word: "Your week, in six short pages. Read them in any order."
  5. No prayer count anywhere. Page "Your prayers" = "Every prayer, heard." + a prayer she saved.
  Pages, in order: Your week in a word, What you carried, Your prayers, A win worth celebrating,
  What God did, A verse for the week, Write back (3 to 7 pages).
- 2026-12-06 — Barbara, iPad and preview controls (docs/design/recap-and-night-brand.html):
  * Phone layout of both screens stays exactly as approved. From 768px wide (iPad portrait and landscape):
    recap contents in two columns (cover left, "In this issue" right, vertically centred) in landscape, and one
    centred ~640px column with a bigger word and roomier list in portrait; recap pages in a centred ~640px
    column with larger type, bigger prev/next and Contents, and blobs scaled to the whole screen (still gliding);
    night prayer centred with a larger breathing circle, text and Begin button, dim blobs covering the screen,
    just as dark. Safe areas respected; Split View and Slide Over fall back to the phone layout and scroll.
  * The "Sample: a full week / a quiet week" buttons and the "Sunday recap / Night prayer" switch are for the
    preview only, behind a PREVIEW flag. They must never appear in the real app.
  * Checked: "What you carried" in a full week shows at most the 2 most recent open requests under "He hasn't
    forgotten these." on slate blue (text 10.5:1 on the ground, 5.1:1 over the blobs); in a quiet week the
    section is absent.
- 2026-12-06 — Milestone 6, Barbara's choices: gift codes are emailed to the buyer through Resend (free
  plan, key `RESEND_API_KEY` in Supabase secrets), from no-reply@scepter.mom with replies to
  hello@scepter.mom (was the Gmail address until 2026-12-13). If a mom who already has a membership enters a code, the code is kept unused
  and she's told kindly she can pass it on or use it after her membership ends; billing is unchanged.
  Church codes are made on a small admin page (`/admin`) that only admin accounts can open: church name,
  number of codes (1–500), last day the codes can be used; the page shows each church's codes and how
  many are used, and copies the unused ones with their links. A redeemed code gives one free year; a
  church code's end date stops unused codes only, not years already started. Gift price $39 (`GIFT` in
  plans.ts). Wrong codes: 10 tries a day.
- 2026-12-06 — Milestone 7 (Ask for Wisdom), Barbara's choices: a quiet "Ask for wisdom" link on Today
  (`/wisdom`). Answers are for members (gift and church years count). "Show, don't just invite": non-members
  see one made-up example answer, clearly labelled "An example", and asking shows a calm invitation to
  membership; her words aren't kept. "Safety comes before the paywall": every question gets the safety check
  first, for everyone; Level 2 shows the support screen before any invitation or limit; Level 1 adds the quiet
  line. Answers (2–3 library verses in WEB text, 2–4 things to weigh, a short prayer in her voice, an optional
  note pointing to a professional or pastor) are kept only if she taps Save (`/wisdom/saved`, delete anytime;
  removed with "delete my typed words"). 3 answers a day. The question is never stored unless she saves it.
- 2026-12-06 — Milestone 8 (night prayer), Barbara's choices: a pre-written set of 30 night prayers in her
  voice rotates each night (every prayer once before any repeats; before 5 AM counts as the evening before),
  with a rest verse from the library in WEB text; no AI. Background sound is the soft hum and chimes from the
  approved design, made by the phone (no files, no licenses; see docs/AUDIO_CREDITS.md). After "I can rest now.
  God is in charge." the hum fades to silence over 10 minutes, with nothing to set. Free for every signed-in mom,
  member or not. Voice: her or his, asked the first time and changeable in Settings (saved on that phone).
- 2026-12-06 — Barbara, night prayer phone test: (1) on her iPad the hum played but the voice was silent; fixed
  by starting the voice first in her tap, retrying with the device's default voice if her chosen voice fails,
  skipping novelty voices, and a quiet note on screen if the device still won't read aloud. (2) No fourth
  "breathe in": the circle now follows the voice, exactly three breaths. (3) The opening and closing sound
  feels dark; she will choose a new one later (until then the current hum and chimes stay).
- 2026-12-06 — Milestone 9 (morning reminders), Barbara's choices: offered once, on Today, right after her first
  prayer ("Get a gentle reminder each morning?" Turn on / Not now; Not now = not offered again on that phone);
  always in Settings ("Morning reminder": time + on/off for this phone). The add-to-home-screen guide appears only
  when she turns reminders on in Safari on iPhone/iPad (and from Settings). Every day at her time, no day picker.
  Message: "Your prayer for today is ready, [name]." Sent only to moms who can receive a prayer that day (member,
  gift year or free prayers left), so it never leads to a paywall; not sent if more than 3 hours late.
- 2026-12-07 — Milestone 10, Barbara's choices: deleting an account with a paid membership cancels it the same day
  with no refund (she is told before confirming). Verse review happens in the admin area with Remove / Put back per
  verse and Approve per category; changes apply at once everywhere. The admin prayer sample and the "Not quite" feed
  hide her first name and her children's names ([name]) and never show whose prayer it is; saved wisdom answers are
  not shown (they hold her question). The Terms and Privacy Policy name "Scepter" as the business until the lawyer
  supplies the legal name (see docs/legal-review.md).
- 2026-12-07 — Opening splash (Barbara's design file): about 4 seconds on a fresh open only, tap to skip, day look by
  default and night look 8 PM–5 AM, Reduce Motion fade-only. Her choices: the app's own wordmark and colours (EB
  Garamond, paper, Tyrian period) rather than Fraunces and the warmer cream; plain startup image with no wordmark (so
  "Scepter." forms only once); the blobs drift out and fade into Today, with no blobs added to Today.
- 2026-12-07 — Night theme for the whole app (Barbara): Settings "Night theme" = Automatic (default: 8 PM–5 AM, or
  whenever the phone is in dark mode), Always light, Always dark (saved on the phone). Truly dim: near-black like night
  prayer, soft cream text (never white), muted rose accents, deep wine buttons, no light areas. Every screen, including
  the splash (now follows the theme, so it hands off into a dark Today) and pop-ups; night prayer unchanged; daytime
  unchanged. Never flips mid-use: decided on open, re-checked only on the next screen change or return to the app,
  with a ~1.5 s fade. Dark startup image when the phone is in dark mode. Look-back at night: each page in a deep shade
  of its own colour (Barbara's values). All night text passes WCAG AA. Printing stays on white paper.
- 2026-12-07 — Daily prayer wait and reveal (Barbara; approved demo PrayerRevealC): after "Pray with me", a soft
  Tyrian-pink glowing orb at once (3 s breath), "Writing your prayer…" (italic EB Garamond) and "Take a slow breath
  while you wait."; at least ~1.5 s; after ~10 s "Still writing… thank you for your patience." Then the orb opens
  outward and fades (1.8 s) while the prayer settles in line by line (7px blur, 10px lower, clear → focus over 1.2 s,
  0.42 s apart; split by sentence, long sentences at a comma), then the verse beneath it and the buttons fade in.
  Night theme: deep wine orb. Reduce Motion: still orb, prayer fades in as one block. If it can't be written: a calm
  message and "Try again", never an error code (the prepared prayer still shows when offline). No new screens.
- 2026-12-08 — New prices (Barbara): founding $29.99/year (first 500, kept while the membership stays active; rejoining
  after cancelling is at the current price), yearly $39.99/year, monthly $9.99/month, gift $39.99 once. The 7-day free
  trial stays; the free tier (3 prayers) is unchanged; no free memberships. Paywall: one yearly plan first as the best
  value ("$39.99/year, about $3.33 a month", or the founding price while it's open), monthly below. Stripe: one
  "Scepter" product with a saved price per plan (made automatically, found by lookup key). Anonymous paywall counts
  (saw the prices / opened checkout / finished checkout, yearly vs monthly) on /admin. "Sponsor moms in your church"
  checkout: after launch.
