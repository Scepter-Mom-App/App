import { Link } from 'react-router-dom';
import { COMPANY, Email, LegalPage, Section } from './LegalPage';

/**
 * Privacy Policy with a separate Consumer Health Data section (SPEC SAFETY AND LEGAL 6). Draft in plain English
 * for lawyer review. Keep it true to the code: if what we store changes, change this page.
 */
export function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="Your journal is yours. This page says, in plain words, what Scepter keeps, why, who helps us run it, and how you stay in control."
    >
      <Section title="The short version">
        <ul className="legal__list">
          <li>We never sell your data, and we never show ads.</li>
          <li>No person at Scepter reads your journal. There is no analytics on what you write.</li>
          <li>Locked entries are never used to shape your prayers, prompts or look-backs.</li>
          <li>You can save a copy of your journal, and delete everything, anytime in Settings.</li>
        </ul>
      </Section>

      <Section title="What we keep">
        <ul className="legal__list">
          <li>
            <strong>Your account:</strong> your email address, used to sign you in. If you tick “Send me prayers and updates by
            email,” we also add it to our email list (you can unsubscribe from any of those emails).
          </li>
          <li>
            <strong>If you end your membership:</strong> your answer to “What could we have done better?”, if you choose to give one. We
            see it without your name or email address unless you tick “It’s okay to write back to me.”
          </li>
          <li>
            <strong>What you tell us about you:</strong> your first name, your children’s first names if you add them (used only inside your
            prayers), the things on your heart that you choose, your reminder time and your time zone.
          </li>
          <li>
            <strong>Your journal and the words you type:</strong> entries, highlighted words, prayer requests, and wisdom answers you choose to
            save. The sentence you type for a daily prayer is used to write that prayer and is not kept.
          </li>
          <li>
            <strong>Your prayers:</strong> the prayers written for you, and whether you saved, marked answered or rated them.
          </li>
          <li>
            <strong>Your weekly look-back:</strong> the few short lines written for that week.
          </li>
          <li>
            <strong>Membership:</strong> your plan, its status and dates. Stripe handles your card; we never see your full card number.
          </li>
          <li>
            <strong>Morning reminders:</strong> if you turn them on, the address your phone gives us for notifications.
          </li>
          <li>
            <strong>Safety check result:</strong> one number (0, 1 or 2) with each entry or prayer, and a monthly count of how often the help
            screen was shown, with no name or words attached. See <Link to="/safety">How Scepter keeps you safe</Link>.
          </li>
        </ul>
        <p>
          Some preferences, like your night prayer voice, are saved only on your phone. We don’t use advertising trackers or analytics
          tools.
        </p>
      </Section>

      <Section title="Why we use it">
        <p>
          Only to run Scepter for you: to sign you in, write your daily prayer, keep your journal, read the night prayer, send your
          reminder, run your membership, and show you where to find help if you may be in danger.
        </p>
        <p>
          If you turn on personalization, the themes of your unlocked journal entries help shape your prayers, prompts and look-backs. The
          AI never quotes your journal or names people you wrote about. Personalization is off unless you turn it on.
        </p>
      </Section>

      <Section title="Who helps us run Scepter">
        <p>These companies process your information only to provide their service to us:</p>
        <ul className="legal__list">
          <li>
            <strong>Supabase</strong> stores your account and everything you keep in Scepter, and signs you in.
          </li>
          <li>
            <strong>Anthropic</strong> provides the AI that writes your prayers, prompts, wisdom answers and look-backs, and runs the safety
            check. Under its commercial terms, what we send is not used to train its models.
          </li>
          <li>
            <strong>Stripe</strong> handles payments.
          </li>
          <li>
            <strong>Resend</strong> delivers our emails, such as your sign-in code and gift codes.
          </li>
          <li>
            <strong>MailerLite</strong> sends our prayers and updates by email, only if you asked for them. It receives your email address,
            your first name, and whether you are a member. Never your journal, prayers or anything you write.
          </li>
          <li>
            <strong>Apple, Google and your browser’s maker</strong> deliver morning reminders to your phone. The message is encrypted so only
            your phone can read it.
          </li>
          <li>
            <strong>GitHub</strong> hosts the app’s files. It doesn’t receive your journal or prayers.
          </li>
        </ul>
        <p>We may share information if the law requires it, and only as much as it requires.</p>
      </Section>

      <Section title="What Scepter’s team can see">
        <p>
          To keep the app working well, our team can see counts (such as how many members there are) and a sample of AI-written prayers
          with all names removed and nothing showing whose they are. We can never see your journal.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your information while you have an account. When you delete something, it’s removed right away; copies in our encrypted
          backups are overwritten within about 30 days. If you delete your account, everything in it is deleted.
        </p>
      </Section>

      <Section title="You’re in control">
        <ul className="legal__list">
          <li>Turn personalization on or off, and lock any journal entry.</li>
          <li>Save a copy of your journal (Settings → Export my journal).</li>
          <li>Withdraw your agreement for your journal and typed words, and delete them (Settings → Your words).</li>
          <li>Delete your account and everything in it (Settings → Delete account).</li>
          <li>
            Ask us what we hold about you, or to correct it, by writing to <Email />.
          </li>
        </ul>
      </Section>

      <Section id="health" title="Consumer Health Data">
        <p>
          What you write about stress, worry, rest or hard days may count as consumer health data under some state laws (for example,
          Washington’s My Health My Data Act). This section explains how we treat it.
        </p>
        <ul className="legal__list">
          <li>
            <strong>What:</strong> your journal and the words you type, the things on your heart you choose (such as exhaustion, fear or
            loneliness), and the safety check result.
          </li>
          <li>
            <strong>Where it comes from:</strong> only from you.
          </li>
          <li>
            <strong>Why:</strong> to write your prayers, keep your journal, and show you where to find help if you may be in danger. Nothing
            else.
          </li>
          <li>
            <strong>Your agreement:</strong> we ask for it before you first type your own words, separately from these terms. You can
            withdraw it anytime in Settings.
          </li>
          <li>
            <strong>Who receives it:</strong> only Supabase and Anthropic, to provide their service to us, as described above.
          </li>
          <li>
            <strong>Never sold,</strong> never used for advertising, never shared for anyone else’s use.
          </li>
          <li>
            <strong>Your rights:</strong> you can see it (in the app, or by asking us), delete it, and withdraw your agreement. Write to{' '}
            <Email /> for anything you can’t do in the app. We answer within 45 days.
          </li>
        </ul>
      </Section>

      <Section title="Children">
        <p>Scepter is for adults 18 and older. Your children’s first names, if you add them, are used only inside your own prayers.</p>
      </Section>

      <Section title="Keeping it safe">
        <p>
          Everything travels encrypted. Each mom’s information is walled off at the database level so no one else can read it, and our
          team cannot read journal text.
        </p>
      </Section>

      <Section title="Changes and questions">
        <p>
          If we change this policy in an important way, we’ll tell you in the app first. Questions? Write to {COMPANY} at <Email />.
        </p>
      </Section>
    </LegalPage>
  );
}
