# Insurance commitments tracker

## Barbara's to-do

Write the date next to each one when it's done.

- [ ] To do (Barbara): turn on two-step login, with an authenticator app (not text messages), on all 8 accounts:
  GitHub, Supabase, Gmail, Stripe, Porkbun, MailerLite, Anthropic, ElevenLabs. Write each date in the table below.
- [ ] To do (Barbara): upgrade Supabase to Pro before launch (daily backups). Date: ______
- [ ] To do (Barbara): file the Wisconsin LLC, then ask Insureon (Holly Burton) to put both policies in the LLC's exact
  name. Date: ______
- [ ] To do (Barbara): sign the Coalition application within 10 days of buying the policy. Date: ______
- [ ] To do (Barbara): set up Coalition Control (free with the policy). Date: ______
- [ ] To do (Barbara): do Google's phishing quiz and log it in `docs/security-training.md`. Date: ______
- [ ] To do (Barbara): fill in the phone and policy numbers in `docs/incident-response-plan.md` (Coalition breach line
  at the top, contact list, Philadelphia's notice deadline), and print a copy. Date: ______
- [ ] To do (Barbara): put two reminders on your calendar: monthly, the security checklist in `docs/quality-control.md`;
  yearly, the incident drill (`docs/incident-response-plan.md`), the phishing quiz and the renewal review below.
  Date: ______

What Barbara told the insurers (Philadelphia errors & omissions with intellectual property coverage; Coalition cyber),
and whether it is true today. Keep every line true; update it whenever something changes and before each renewal.
Last reviewed: December 18, 2026.

| What we told the insurers | Is it true today? | To keep it true |
| --- | --- | --- |
| **Security patches** are checked and applied monthly. | The process is written down (`docs/quality-control.md`, monthly checklist: `npm audit`, update packages with security fixes, run the tests, publish). Supabase, Stripe, GitHub and the other services patch their own systems. | **To do (Barbara):** do the monthly checklist every month and write the date in its log. |
| **Two-step login (MFA)**, with a phone app or device, on GitHub, Supabase, Gmail, Stripe, Porkbun, MailerLite, Anthropic and ElevenLabs. | Not confirmed. | **To do (Barbara):** turn it on for all 8 and write the date below. Use an authenticator app or a passkey, not text messages, where the service offers it. |
| **Card payments** are handled only by Stripe; we never store card numbers. | True. Payment and card changes happen only on Stripe's own hosted pages (Checkout and the Customer Portal); card details go straight to Stripe and never reach Scepter's app, servers or database. Stripe is PCI DSS certified. | Never add a card form of our own. **To do (Barbara):** if Stripe asks for a yearly PCI self-assessment, complete it in the Stripe dashboard. |
| **Email:** Gmail screens malicious attachments and links. | True of Gmail's built-in protection (hello@scepter.mom forwards into the Gmail inbox). | Keep using Gmail; don't turn off its warnings. |
| **Sensitive data is encrypted** (Supabase). | True as Supabase provides it: data is encrypted at rest on Supabase's servers and in transit (HTTPS) everywhere. Scepter does not add its own extra layer of encryption to journal text. Each mom's data is walled off by database rules (RLS), and admins cannot read journal text. | Don't describe it as more than this. |
| **Backups:** Supabase Pro daily backups. | **Not true yet.** The project is on Supabase's Free plan; until it moves to Pro, there are no backups. | **To do (Barbara):** upgrade to Supabase Pro before launch (planned for the week before January 11, 2027), then check Supabase › Database › Backups shows daily backups. |
| **Terms of Service:** no hold harmless clause, no exclusive remedies clause, no guarantees (“as is”), and a limitation of liability capped at what the member paid in the last 12 months or $50. | True of the Terms today (app.scepter.mom/terms): “we provide it ‘as is’”, and “our total responsibility to you is limited to what you paid us in the 12 months before the problem, or $50 if you paid nothing.” No hold harmless (indemnity) or exclusive remedy clause. | **To do (Barbara):** if the UW Law clinic suggests adding any of these, tell the insurers before (or at) renewal. |
| **Data from about 1,000 people, US only.** | About 1,000 is Barbara's estimate for the first year. Prices are in US dollars and the app is in English, but sign-up is **not** blocked for people outside the US. | **To do (Barbara):** check the number on Admin › Overview (“Signed up”) at renewal. Tell the insurers if it grows a lot, or if you start serving people outside the US. |

## Two-step login, account by account

| Account | Two-step login on (date) | Method |
| --- | --- | --- |
| GitHub | | |
| Supabase | | |
| Gmail | | |
| Stripe | | |
| Porkbun | | |
| MailerLite | | |
| Anthropic | | |
| ElevenLabs | | |

## Renewal review (once a year, before renewing)

- [ ] Read each row above. Is every line still true? Fix the practice, or tell the insurer.
- [ ] Two-step login still on for all 8 accounts (sign in to each and check).
- [ ] The monthly checklist was done every month (`docs/quality-control.md` log).
- [ ] Supabase is on Pro and backups are running.
- [ ] Number of people whose data we hold (Admin › Overview), and whether any are outside the US.
- [ ] Any new outside service that holds member data (add it to the Privacy Policy and tell the insurer).
- [ ] Terms of Service changed since last year? Check the liability wording still matches.
- [ ] The once-a-year incident drill was done (`docs/incident-response-plan.md`).
- [ ] The yearly phishing training was done (`docs/security-training.md`).
- [ ] Any incident, claim or complaint during the year (the insurer will ask).

| Renewal date | Reviewed by | Changes reported to insurers |
| --- | --- | --- |
| | | |
