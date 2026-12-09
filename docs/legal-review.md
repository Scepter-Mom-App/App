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
