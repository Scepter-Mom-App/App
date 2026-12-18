# Scepter: incident response plan

Owner: Barbara (founder; the only person running Scepter). Last reviewed: December 18, 2026.
Keep a printed copy somewhere you can reach if your phone or email is the thing that was hacked.

> **First step, always: call Coalition's breach response line before you do anything else.**
> Phone: ______ · Policy number: ______
> Coalition's help is free in the first 72 hours, and Coalition Incident Response has no deductible.
> Don't pay anyone, reply to a ransom demand, or delete anything before you've talked to them.

## The money-safety rule

**Never change bank, payout or Stripe details because of an email, text or call. Always verify by logging in directly
or calling a number I already have.**

This holds even if the message looks like it's from Stripe, the bank, Supabase, the insurer, a church, a lawyer or
someone you know. Open the site yourself (type the address or use your saved bookmark), never through a link in the
message, and call only a number you already had before the message arrived.

## 1. What counts as an incident

Treat any of these as an incident and start this plan:

- **Data leak:** someone who shouldn't have it may have seen member data (emails, names, journal entries, prayers),
  or a secret key was exposed (for example pasted somewhere public).
- **Hacked account:** someone else got into your Gmail, GitHub, Supabase, Stripe, Anthropic, Resend, MailerLite,
  Porkbun or ElevenLabs account, or you clicked a suspicious link and typed a password or code.
- **A breach at a company we use:** Supabase, GitHub, Stripe or Anthropic (or Resend, MailerLite, Porkbun) tells you,
  or announces publicly, that they were breached.
- **Harmful AI writing at scale:** many moms receive harmful, false or upsetting AI writing, or the safety check stops
  working (for example the help screen doesn't appear when it should).
- **The site goes down:** app.scepter.mom or scepter.mom doesn't load, payments fail, or sign-in emails stop arriving
  for more than an hour.
- **A fake "change your bank details" request:** an email, text or call asks you to change bank, payout or Stripe
  details, pay an invoice to a new account, or "confirm" a login. Don't act on it (see the money-safety rule above).
  If you already did, or you typed a password or code, it's a hacked account: start at the top.

Not sure? Treat it as an incident. Standing down costs nothing.

## 2. The first hour

1. **Call Coalition's breach response line** (top of this page). Tell them what you saw. They will guide the rest;
   when their advice differs from this plan, follow theirs.
2. **Write it down.** Start a note: the time, what you saw, screenshots. Keep adding to it as you go.
3. **Use the emergency switches** on Admin › Switches (app.scepter.mom/admin/switches). Use only the ones that fit:
   - **Turn AI writing off.** Moms get your approved backup prayers and journal prompts from your library instead;
     nothing is sent to the AI to be written. Use it for harmful AI writing, or if the Anthropic account is affected.
   - **Close the app for maintenance.** Everyone sees "We'll be back soon." The help screen, the legal pages and the
     admin pages stay open. While it's on, sign in at **app.scepter.mom/?team** and type the code from the email
     (the link in the email would land on the "back soon" page).
   - **Sign out everyone.** Ends every sign-in on every phone, yours too. A phone that already has the app open may
     keep working for up to an hour.
   If the admin page won't open: Supabase › Table Editor › `app_switches` › change `ai_off` or `maintenance` to true.
   Last resort for taking the app offline: App repo › Settings › Pages › Unpublish site (republish when it's fixed).
4. **Replace the keys that matter most.** If Coalition wants to look at things first, wait for their go-ahead.
   - **Supabase server key:** Supabase › Project Settings › API Keys: make a new secret key and delete the old one.
     (If the project still uses the older "service_role" key, replacing it signs every mom out; ask for developer
     help.) Also: Project Settings › Database › reset the database password; Account › Access Tokens › delete the
     token GitHub uses. Then update the GitHub secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` (App repo ›
     Settings › Secrets and variables › Actions).
   - **Anthropic key:** Anthropic console › API keys › disable the key. AI is then off everywhere (the same as the
     switch). When it's safe, make a new key and paste it into Supabase › Edge Functions › Secrets as
     `ANTHROPIC_API_KEY`.
   - **Only if affected:** Stripe (Developers › API keys › roll the secret key; Webhooks › roll the signing secret;
     paste into Supabase secrets `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`). Resend and MailerLite (new key, paste
     into `RESEND_API_KEY`, `MAILERLITE_API_KEY`).
   `docs/KEYS_CHECKLIST.md` lists every key and where it lives. The public "publishable" key in the app is meant to be
   public; it doesn't need changing.
5. **Your own accounts**, if one was hacked: change the password from a device you trust, check two-step login is on,
   and sign out all other sessions. Start with Gmail: it can reset the rest. On GitHub, check Settings › Security log
   and the Scepter-Mom-App organization for unknown sessions, tokens or new people.
6. **Contact the company involved** (contact list) and ask what they can see in their logs.
7. **Don't delete anything that might be evidence** (logs, emails, the affected data) unless Coalition says to.

## 3. Who to notify, and when

| Who | When | How |
| --- | --- | --- |
| **Coalition** (cyber policy) | First, before anything else. | Breach response line, top of this page |
| **Philadelphia Insurance** (errors & omissions policy) | If a member, church or anyone else may claim Scepter's mistake harmed them (for example harmful AI writing, a wrong charge, a copyright complaint), or Coalition says the incident may also be an E&O matter. Check the policy for its notice deadline: ______ | Claims line in the contact list |
| **Insureon** (Holly Burton, your agent) | After Coalition and Philadelphia, so she knows; she can help with either claim. | Contact list |
| **Affected members** | As soon as you know who and what, and no later than the shortest legal deadline that applies (Wisconsin: 45 days, below). Ask Coalition's breach team first. | Email (template below), from hello@scepter.mom |
| **Wisconsin's rule** | Wis. Stat. § 134.98: within a reasonable time, **no more than 45 days** after learning of it, if "personal information" was taken. If 1,000 or more people must be told, the consumer reporting agencies must be told too. ([statute](https://law.justia.com/codes/wisconsin/chapter-134/section-134-98/), [Wisconsin DATCP guide](https://datcp.wi.gov/Pages/Publications/IDTheftDataBreach607.aspx)) | Mail, or the way we normally contact her (email) |
| **Other states** | Members live in many states, and each state's own rule applies to its residents. | Ask Coalition's breach team |
| **Consumer Health Data** | Our Privacy Policy (section "Consumer Health Data") treats journal entries and chosen topics as consumer health data and promises they are never sold or shared. A leak of them means telling those members promptly, whatever the law requires. | Email |
| **Police / FBI (ic3.gov)** | For hacking, ransom demands or fraud (including a fake bank-details request that cost money), if Coalition advises. | |

What counts as "personal information" in Wisconsin's law is narrow (a name plus items like a Social Security,
driver's license or bank account number with its code). Scepter doesn't store those: Stripe holds card details, and
there are no passwords. A journal leak may not legally require notice in Wisconsin, but **we tell members anyway**:
their journal is sacred.

**Ask the lawyer:** whether the FTC's Health Breach Notification Rule (health apps; FTC and members within 60 days)
applies to Scepter, and how Washington's My Health My Data Act and other states' rules on health information affect
notice. I couldn't confirm either.

## 4. Contact list (fill in)

| Who | Phone / link | Account or policy number |
| --- | --- | --- |
| **Coalition breach response line** | ______ | Policy: ______ |
| Coalition Control (online) | ______ (the link is in Coalition's welcome email) | |
| **Philadelphia Insurance claims** | ______ | Policy: ______ |
| Insureon agent: Holly Burton | Phone: ______ · Email: ______ | |
| Supabase support | supabase.com/dashboard/support (Pro plan: priority email) | Project ref: lbyafoqqfougapkicbpv |
| GitHub support | support.github.com | Organization: Scepter-Mom-App |
| Stripe support | dashboard.stripe.com › Help (chat or phone) | Account: ______ |
| Anthropic support | support.anthropic.com | Organization: ______ |
| Resend support | resend.com/help | |
| MailerLite support | dashboard.mailerlite.com › Support | |
| Porkbun (domain) | porkbun.com/support | |
| Lawyer | ______ | |
| Developer help | ______ | |

## 5. Member email (template)

Fill in the brackets with Coalition's breach team before sending. Keep it calm, honest and short; don't guess.

> **Subject:** Something happened at Scepter
>
> Hi [first name],
>
> I want to tell you plainly about something that happened at Scepter.
>
> On [date], [what happened, in one sentence]. It involved [exactly which information, for example your email
> address and first name]. It did not involve [what was not affected, for example your card details, which Scepter
> never holds].
>
> We have [what we did, for example closed the gap and replaced every key], and we're working with security experts.
>
> [Only if there is a real step: Please watch for emails pretending to be from Scepter. We will never ask you for a
> password or a code by email.]
>
> I'm so sorry. If you have any questions, reply to this email and I'll answer you myself.
>
> With you,
> Barbara
> Founder, Scepter
>
> [LLC legal name] · [mailing address]

## 6. Once-a-year tabletop drill (30 minutes)

Sit down with this plan and a timer. Pick one scenario (rotate each year): your Gmail is hacked; Supabase reports a
breach; the AI writes something harmful to many moms; the app is down on a Monday morning; a "Stripe" email asks you to
update your payout bank. Talk it through step by step, out loud, without actually changing anything.

- [ ] Can I find this plan, and the printed copy?
- [ ] Is Coalition's breach line at the top, and is the number still right? (Check it against the policy.)
- [ ] Is every phone number and link in the contact list still right?
- [ ] Can I open Admin › Switches and say what each switch would do? (Look; don't flip them.)
- [ ] Do I know where to replace the Supabase server key and the Anthropic key, and where each one is pasted?
- [ ] Do I know how to sign in at app.scepter.mom/?team during maintenance?
- [ ] Is two-step login still on for all 8 accounts (`docs/insurance-commitments.md`)?
- [ ] Do the Philadelphia notice deadline and the policy numbers match the current policies?
- [ ] Would I follow the money-safety rule with the fake bank-details scenario?
- [ ] Is the member email still accurate?
- [ ] What would I change in this plan? (Change it now.)

| Date | Scenario | What went well | What I changed |
| --- | --- | --- | --- |
| | | | |
