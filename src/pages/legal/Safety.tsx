import { Link } from 'react-router-dom';
import { CRISIS_RESOURCES } from '../../data/crisisResources';
import { LegalPage, Section } from './LegalPage';

/**
 * "How Scepter keeps you safe" (SPEC SAFETY AND LEGAL 6): public, plain words. Describes the three levels,
 * the help resources and the safety check, and that Scepter is not an emergency service.
 */
export function Safety() {
  return (
    <LegalPage
      title="How Scepter keeps you safe"
      intro="Scepter is a place to pray, not a place to be watched. Here is exactly what happens with what you write, and where help is if you need it."
    >
      <Section title="If you are in danger, please call now">
        <p>
          Scepter is not an emergency service. Scepter can’t reach out to you or contact anyone for you. If you’re in danger, please call
          now.
        </p>
        <ul className="legal__list">
          {CRISIS_RESOURCES.map((r) => (
            <li key={r.id}>
              <strong>{r.name}:</strong> {r.description}{' '}
              {r.actions.map((a, i) => (
                <span key={a.href}>
                  {i ? ' · ' : ''}
                  <a href={a.href}>{a.label}</a>
                </span>
              ))}
            </li>
          ))}
        </ul>
        <p>
          The line “Call or text 988” is at the foot of every screen, and <Link to="/support">More help</Link> is always one tap away.
        </p>
      </Section>

      <Section title="A quiet safety check">
        <p>
          Everything you type in Scepter (journal entries, locked or not, the sentence for your prayer, and your questions) goes through an
          automatic safety check. Its only job is to decide whether to show you where to find help. No person reads it.
        </p>
        <p>It understands meaning, not just words: “this laundry is killing me” is an ordinary hard day.</p>
        <ul className="legal__list">
          <li>
            <strong>A hard day</strong> (almost always): nothing changes. Your prayer and your journal carry on as usual.
          </li>
          <li>
            <strong>A heavy season:</strong> one quiet line at the end, pointing to help. At most once a week, never a separate screen.
          </li>
          <li>
            <strong>Real danger</strong>, such as thoughts of ending your life or someone hurting you or your children: Scepter pauses and
            shows the help screen, with a button that says “I’m safe, take me back”, which returns you to where you were.
          </li>
        </ul>
      </Section>

      <Section title="What is kept">
        <p>
          Only the result: one number with the entry or prayer. We also keep a monthly count of how often the help screen was shown, with
          no name and no words. The safety check never stores or logs what you wrote, and its result is never used for your prayers,
          prompts, look-backs, analytics or marketing.
        </p>
      </Section>

      <Section title="Prayers you can trust">
        <p>
          Every AI-written prayer and answer is grounded in Scripture and checked a second time before you see it. Scepter never gives
          medical, legal, financial or mental health advice, and when a question needs a professional or a pastor, it says so. Scepter is
          not a person, and never pretends to be one.
        </p>
      </Section>

      <p className="fine">
        Read more in our <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Terms</Link>.
      </p>
    </LegalPage>
  );
}
