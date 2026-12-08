import { Link } from 'react-router-dom';
import { FOUNDING_LIMIT, FREE_PRAYERS, GIFT, PLANS, formatPrice } from '../../../supabase/functions/_shared/plans.ts';
import { COMPANY, Email, LegalPage, Section } from './LegalPage';

/**
 * Terms of Service (SPEC SAFETY AND LEGAL 6). Draft in plain English for lawyer review.
 * The only page besides the support page and the onboarding disclosure that may say what Scepter is not
 * (therapy, counseling, treatment): see src/test/wording.test.ts.
 */
export function Terms() {
  const { monthly, yearly, founding } = PLANS;
  return (
    <LegalPage title="Terms of Service" intro={`These are the terms for using Scepter. We’ve kept them as plain as we can. By creating an account, you agree to them.`}>
      <Section title="Who we are">
        <p>
          Scepter is a prayer app for Christian moms, provided by {COMPANY} (“we” and “us”). You can reach us anytime at <Email />.
        </p>
      </Section>

      <Section title="You must be 18 or older">
        <p>Scepter is for adults. You confirm that you are at least 18 years old when you create an account.</p>
      </Section>

      <Section title="What Scepter is, and what it is not">
        <p>Scepter is a prayer and Scripture app: daily prayers, a private journal, a night prayer and a weekly look-back.</p>
        <ul className="legal__list">
          <li>
            <strong>Not an emergency service.</strong> Scepter can’t reach out to you or contact anyone for you. If you or your children
            are in danger, call 911. If you are thinking about harming yourself, call or text 988. <Link to="/support">More help</Link>.
          </li>
          <li>
            <strong>Not monitored by people.</strong> No person watches what you write. An automatic safety check only decides whether to
            show you where to find help (see <Link to="/safety">How Scepter keeps you safe</Link>).
          </li>
          <li>
            <strong>Not therapy, counseling or professional advice.</strong> Scepter does not give medical, mental health, legal or
            financial advice, and is not a treatment for any condition. For those, please talk to a doctor, a licensed professional or
            your pastor.
          </li>
        </ul>
      </Section>

      <Section title="Prayers written with AI">
        <p>
          Your prayers, journal prompts, wisdom answers and weekly look-backs are written with AI, grounded in Scripture. AI can make
          mistakes. Please read with care and use your own judgment. Scripture in Scepter is the World English Bible, which is in the
          public domain, shown exactly as published.
        </p>
      </Section>

      <Section title="Your account">
        <p>
          You sign in with your email address. Please keep access to your email safe: anyone who can read your email can sign in to your
          account.
        </p>
      </Section>

      <Section title="Membership and payment">
        <p>
          Everyone can receive {FREE_PRAYERS} daily prayers and the night prayer for free. A membership opens everything else. Prices are in
          US dollars:
        </p>
        <ul className="legal__list">
          <li>
            {monthly.name}: {formatPrice(monthly.amountCents)} a month.
          </li>
          <li>
            {yearly.name}: {formatPrice(yearly.amountCents)} a year.
          </li>
          {founding.available ? (
            <li>
              {founding.name} (first {FOUNDING_LIMIT} members): {formatPrice(founding.amountCents)} a year. Your founding price stays{' '}
              {formatPrice(founding.amountCents)}/year as long as your membership stays active. If you cancel, rejoining is at the current
              price.
            </li>
          ) : null}
        </ul>
        <p>
          New members get a {monthly.trialDays}-day free trial, once. If you don’t cancel during the trial, your membership starts and your
          card is charged. Memberships renew automatically each month or year until you cancel. Payments are handled by Stripe; we never
          see your full card number.
        </p>
        <p>
          <strong>Cancel anytime</strong> in Settings → “Manage or cancel membership”. You keep your membership until the end of the period
          you paid for, and you won’t be charged again. We don’t give refunds for part of a month or year.
        </p>
        <p>If you delete your account, your membership ends that day, with no refund for the time left.</p>
        <p>
          If prices change, the new price applies only to new memberships. You keep the price you signed up at for as long as your
          membership stays active.
        </p>
      </Section>

      <Section title="Gifts and church codes">
        <p>
          A gift ({formatPrice(GIFT.amountCents)}, paid once) or a church code gives one year of membership, with no card needed and no
          automatic renewal. Codes have no cash value. A church code can be used until the date the church was given. If something went
          wrong with a gift, write to us at <Email />.
        </p>
      </Section>

      <Section title="Your words are yours">
        <p>
          What you write in Scepter belongs to you. You give us permission only to store it and use it to run Scepter for you, as our{' '}
          <Link to="/privacy">Privacy Policy</Link> explains. We never sell it.
        </p>
      </Section>

      <Section title="Please use Scepter kindly">
        <p>
          Don’t try to break, overload or get into parts of Scepter that aren’t yours, or use it to harm anyone. We may pause or close an
          account that does.
        </p>
      </Section>

      <Section title="Ending">
        <p>
          You can delete your account anytime in Settings. That removes your account and everything in it. We may stop offering Scepter;
          if we do, we’ll tell you ahead of time so you can save your journal.
        </p>
      </Section>

      <Section title="No guarantees">
        <p>
          We work hard to keep Scepter running well, but we provide it “as is”, without promises that it will always be available or free
          of mistakes.
        </p>
      </Section>

      <Section title="Limits on our responsibility">
        <p>
          As far as the law allows, we are not responsible for indirect or unexpected losses from using Scepter, and our total
          responsibility to you is limited to what you paid us in the 12 months before the problem, or $50 if you paid nothing. Some places
          don’t allow these limits, so they may not all apply to you.
        </p>
      </Section>

      <Section title="The law that applies">
        <p>These terms are governed by the laws of the State of Wisconsin, in the United States.</p>
      </Section>

      <Section title="Changes">
        <p>
          If we change these terms in an important way, we’ll tell you in the app before the change takes effect. Using Scepter after that
          means you accept the new terms.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Write to us anytime at <Email />.
        </p>
      </Section>
    </LegalPage>
  );
}
