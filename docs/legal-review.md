# Legal review: open items for Barbara's lawyer

The Terms (`/terms`), Privacy Policy (`/privacy`) and "How Scepter keeps you safe" (`/safety`) are plain-English
drafts (Milestone 10, 2026-12-07). Each page shows "Draft, awaiting legal review" until `LEGAL_DRAFT` in
`src/pages/legal/LegalPage.tsx` is set to `false`.

Please confirm or fill in:

1. **Legal name of the business.** The pages say "Scepter" (`COMPANY` in `LegalPage.tsx`). Barbara, 2026-12-07:
   "Scepter" for now; the lawyer fills in the registered name (and an address, if required).
2. **Refunds.** Terms: no refunds for part of a month or year; deleting the account ends a paid membership the same
   day with no refund (Barbara's choice, 2026-12-07). Gifts: "write to us if something went wrong". Check state
   auto-renewal laws (renewal reminders, cancellation disclosures).
3. **Limitation of liability.** Drafted as: what she paid in the last 12 months, or $50. Governing law Wisconsin.
4. **Consumer Health Data section.** Washington My Health My Data Act and similar laws (Nevada, Connecticut):
   separate consent (onboarding step 6, `src/data/consent.ts`), right to delete and withdraw, 45-day answer time,
   processors named (Supabase, Anthropic). Confirm whether a separate standalone Consumer Health Data Privacy Policy
   page is required (it is currently a section with the anchor `/privacy#health`).
5. **Backups.** Barbara's decision (2026-12-09): Supabase Pro keeps daily backups for 7 days, so the policy says
   "Deleted data is permanently removed from our backups within 7 days." Pro starts the week before launch.
6. **AI training.** The policy says Anthropic does not train on what we send "under its commercial terms". Confirm
   against Anthropic's current commercial terms.
7. **Admin access.** The policy says the team sees counts and a sample of AI prayers with names hidden and no
   account shown, never journal text (`admin_ai_sample`, `admin_not_quite` in
   `supabase/migrations/20261215000000_admin_and_deletion.sql`).
8. **Promise wording in onboarding** ("No one at Scepter can read it. Not even us.") and the consent screen.
9. **Crisis numbers** on `/support` and `/safety`: re-verify before launch.

## Church sponsorship and "sponsor a mom" (added 2026-12-13)

10. **Not a donation.** Scepter is an LLC, not a nonprofit. scepter.mom/churches, Stripe Checkout (product description,
    receipt description, text by the Pay button) and the church's email all say: "This is a purchase from Scepter, a
    company. It is not a tax-deductible donation." Confirm the wording, and whether the Terms need a section for
    organizations buying memberships (who the customer is, refunds for unused codes, what happens to codes after 12
    months: they stop working; years already started continue).
11. **Church codes.** Usable for 12 months from purchase; each gives one mom one free year, no card. Add to the Terms
    alongside gifts.
12. **Church contact's details** (Privacy). We keep the church name, the contact's name and email with the batch, to
    send the codes and answer questions. Stripe keeps the payment and sends the receipt. Add to the Privacy Policy.
13. **What the church can see** (Privacy). Only how many codes are used and how many remain, through a private link.
    Never which moms redeemed, never any details. The announcement promises moms "no one at church will see what you
    write or pray". Confirm the Privacy Policy says this.
14. **Year-ending email to church moms.** 14 days before a church-sponsored year ends, one email inviting her to
    continue at the regular price, only if she said yes to email updates. No auto-charge, no card on file.
15. **"For every 10 memberships, we sponsor one for a mom who can't afford it right now."** On the landing page (near
    pricing) and scepter.mom/churches. Check that this promise is described accurately (what counts as a membership:
    members who have paid, gifts, and memberships churches bought; sponsored = a free one-year code Barbara gives on
    request), and any rules on charitable-sounding claims by a for-profit company (some states regulate
    "commercial co-venture" or cause-marketing language). "Need one? Request a sponsored membership" opens an email to
    hello@scepter.mom; requests are handled by hand.

## Insurance follow-ups (added 2026-12-16, updated 2026-12-18)

For the cyber (Coalition) and errors & omissions (Philadelphia) policies, and for the UW Law clinic to look over.
These documents describe only what Scepter really does today; anything Barbara still has to do is marked
"To do (Barbara)".

| Document | What it is |
| --- | --- |
| `docs/insurance-commitments.md` | What we told the insurers, whether each is true today, how to keep it true; Barbara's to-do list; two-step login table; yearly renewal review |
| `docs/incident-response-plan.md` | What to do in a breach or outage: call Coalition first, the first hour (emergency switches, replacing keys), who to notify (Wisconsin § 134.98, Consumer Health Data promise), contacts, member email, yearly drill. Includes the money-safety rule |
| `docs/quality-control.md` | How AI writing, Scripture and the safety check are checked; monthly checklist (security updates, two-step login, AI sample) |
| `docs/third-party-licenses.md` | Fonts, Scripture, sounds, images, words and the code license check |
| `docs/security-training.md` | Yearly phishing training log |

Questions for the clinic:

- [ ] Does the FTC Health Breach Notification Rule apply to Scepter? Do Washington's My Health My Data Act or other
  states' health data rules change who must be told after a breach, and how fast?
- [ ] Does the member email in `docs/incident-response-plan.md` meet what notice laws require?
- [ ] Do Anthropic's commercial terms give Scepter ownership of AI-written prayers and answers?
- [ ] Do the Terms' "as is" and liability cap match what was told to the insurers (`docs/insurance-commitments.md`)?

Barbara's items (dates go in `docs/insurance-commitments.md`): two-step login on 8 accounts; Supabase Pro; Wisconsin
LLC and both policies in its name; sign the Coalition application within 10 days; Coalition Control; phishing quiz;
fill in the incident plan's numbers; calendar reminders (monthly checklist, yearly drill and renewal).
