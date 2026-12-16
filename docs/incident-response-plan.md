# Scepter: cyber incident response plan

Owner: Barbara (founder; the only person running Scepter). Last reviewed: December 16, 2026.
Keep a printed copy somewhere you can reach if your phone or email is the thing that was hacked.

## 1. What counts as an incident

Treat any of these as an incident and start this plan:

- **Data leak:** someone who shouldn't have it may have seen member data (emails, names, journal entries,
  prayers), or a secret key was exposed (for example pasted somewhere public).
- **Hacked account:** someone else got into your Gmail, GitHub, Supabase, Stripe, Anthropic, Resend, MailerLite
  or Porkbun account, or you clicked a suspicious link and entered a password.
- **A service we use reports a breach:** Supabase, GitHub, Stripe, Anthropic, Resend or MailerLite emails you,
  or announces one publicly.
- **AI harm at scale:** many moms receive harmful, false or upsetting AI writing, or the safety check stops
  working (for example the help screen doesn't appear when it should).
- **Site down:** app.scepter.mom or scepter.mom doesn't load, payments fail, or sign-in emails stop arriving for
  more than an hour.

Not sure? Treat it as an incident. Standing down costs nothing.

## 2. The first hour

1. **Write it down.** Start a note: the time, what you saw, screenshots. Keep adding to it as you go.
2. **Call the insurer's claim line** (contact list below). Many policies want notice within hours and offer a
   breach coach (a lawyer) and technical help. Don't pay anyone or reply to a ransom demand before you talk to them.
3. **Lock down what's affected.** Do only the steps that fit:
   - **Your own accounts:** change the password from a device you trust, check two-step login is on, and sign
     out all other sessions (Gmail, GitHub, Supabase, Stripe all offer this). Start with Gmail: it can reset the rest.
   - **Anthropic key (AI):** Anthropic console › API keys › disable the key. This also turns all AI off: every
     daily prayer then comes from your 65 backup prayers, and the safety check falls back to a fixed list of danger
     phrases. When safe, make a new key and paste it into Supabase › Edge Functions › Secrets as `ANTHROPIC_API_KEY`.
   - **Turn AI off without a leak** (AI harm at scale): in Supabase › Edge Functions › Secrets, delete
     `ANTHROPIC_API_KEY`. Same result as above; add it back to turn AI on again.
   - **Supabase keys:** Supabase › Project Settings › API Keys: make a new secret key and delete the old one (if the project still uses the older
     "service_role" key, rotating it signs every mom out; ask for developer help).
     Project Settings › Database: reset the database password. Account › Access Tokens: delete the token GitHub uses.
     Then update the GitHub secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` (App repo › Settings ›
     Secrets and variables › Actions). The public "publishable" key in the app is meant to be public.
   - **Stripe:** Developers › API keys › roll the secret key; Webhooks › roll the signing secret. Paste the new
     values into Supabase secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`).
   - **Resend and MailerLite:** delete the API key, make a new one, and paste it into Supabase secrets
     (`RESEND_API_KEY`, `MAILERLITE_API_KEY`).
   - **Take the app offline if needed:** App repo › Settings › Pages › Unpublish site. The website (Website repo)
     can be unpublished the same way. Republish when it's fixed.
   - **GitHub:** Settings › Security log; check for unknown sessions, tokens, SSH keys or new collaborators on the
     Scepter-Mom-App organization.
   `docs/KEYS_CHECKLIST.md` lists every key and where it lives.
4. **Contact the company involved** (contact list) and ask what they can see in their logs.
5. **Don't delete anything that might be evidence** (logs, emails, the affected data) unless the insurer or
   breach coach says to.

## 3. Who to notify, and when

| Who | When | How |
| --- | --- | --- |
| **Insurer** | Right away, within the first hour if you can. Check the policy for its deadline: ______ | Claim line below |
| **Affected members** | As soon as you know who and what, and no later than the shortest legal deadline that applies (Wisconsin: 45 days, below). Ask the breach coach first. | Email (template below), from hello@scepter.mom |
| **Wisconsin rule** | Wis. Stat. § 134.98: within a reasonable time, **no more than 45 days** after learning of it, if "personal information" was taken. If 1,000 or more people are affected, the consumer credit reporting agencies must be told too. ([statute](https://law.justia.com/codes/wisconsin/chapter-134/section-134-98/), [Wisconsin DATCP guide](https://datcp.wi.gov/Pages/Publications/IDTheftDataBreach607.aspx)) | Mail, or the way we normally contact her (email) |
| **Other states** | Members live in many states, and each state's own rule applies to its residents. | Ask the breach coach |
| **Consumer Health Data** | Our Privacy Policy treats journal entries and chosen topics as consumer health data and promises they are never shared. A leak of them means telling those members promptly. | Email |
| **Police / FBI (ic3.gov)** | For hacking, ransom demands or fraud, if the breach coach advises. | |

What counts as "personal information" in Wisconsin's law is narrow (a name plus items like a Social Security,
driver's license or bank account number with its code). Scepter doesn't store those: Stripe holds card details,
and there are no passwords. A journal leak may not legally require notice in Wisconsin, but **we tell members
anyway**: their journal is sacred.

**Ask the lawyer:** whether the FTC's Health Breach Notification Rule (health apps; FTC and members within 60 days)
applies to Scepter, and how Washington's My Health My Data Act and other states' rules on health information affect
notice. I couldn't confirm either.

## 4. Contact list (fill in)

| Who | Phone / link | Account or policy number |
| --- | --- | --- |
| Insurer claim line | ______ | Policy: ______ |
| Insurer breach coach (if any) | ______ | |
| Supabase support | supabase.com/dashboard/support (Pro plan: priority email) | Project ref: lbyafoqqfougapkicbpv |
| GitHub support | support.github.com | Organization: Scepter-Mom-App |
| Stripe support | dashboard.stripe.com › Help (chat or phone) | ______ |
| Anthropic support | support.anthropic.com | ______ |
| Resend support | resend.com/help | |
| MailerLite support | dashboard.mailerlite.com › Support | |
| Porkbun (domain) | porkbun.com/support | |
| Lawyer | ______ | |
| Developer help | ______ | |

## 5. Member notification email (template)

Fill in the brackets with the breach coach before sending. Keep it plain and honest; don't guess.

> **Subject:** Something happened with your Scepter account
>
> Hi [first name],
>
> I want to tell you, plainly, about something that happened at Scepter.
>
> **What happened:** On [date], [what happened, in one or two sentences]. We found out on [date].
>
> **What it involved:** [exactly which information: for example, your email address and first name / your journal
> entries from [dates]]. It did **not** involve [what was not affected: for example, your card details, which
> Scepter never holds].
>
> **What we've done:** [steps taken: for example, closed the gap, changed every key, asked [company] to investigate].
>
> **What you can do:** [only real steps: for example, watch for emails pretending to be from Scepter; we will never
> ask you for a password or a code by email].
>
> I'm so sorry. Your journal and your trust are why Scepter exists. If you have any questions, reply to this email or
> write to hello@scepter.mom, and I'll answer you myself.
>
> With you,
> Barbara
> Founder, Scepter
>
> [LLC legal name] · [mailing address]

## 6. Once-a-year drill (about 30 minutes)

Pick one scenario (rotate each year): your Gmail is hacked; Supabase reports a breach; the AI writes something
harmful to many moms; the app is down on a Monday morning. Then walk through this plan with it:

- [ ] Can I find this plan (printed copy too)?
- [ ] Is every phone number and link in the contact list still right?
- [ ] Do I know how to disable the Anthropic key and turn AI off? (Look at the screens; don't actually do it.)
- [ ] Do I know where to roll the Supabase and Stripe keys, and where each one is pasted?
- [ ] Do I know how to unpublish the site on GitHub Pages?
- [ ] Is two-step login still on for Gmail, GitHub, Supabase and Stripe?
- [ ] Does the insurer's deadline in section 3 match the current policy?
- [ ] Is the member email template still accurate?
- [ ] What would I change in this plan? (Change it now.)

| Date | Scenario | What I changed |
| --- | --- | --- |
| | | |
