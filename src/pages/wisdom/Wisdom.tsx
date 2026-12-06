import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button, TextField } from '../../components';
import { SupportLine } from '../../components/SupportLine';
import { useAuth } from '../../auth/AuthProvider';
import { ConsentInvite } from '../Consent';
import { hasConsent } from '../../lib/profile';
import { fetchMembership, isMember } from '../../lib/membership';
import { QUESTION_MAX, QUESTION_MIN, askWisdom, saveWisdom, withVerses, type WisdomAnswer } from '../../lib/wisdom';
import type { Level, SupportState } from '../../lib/safety';
import { SAMPLE_ANSWER, SAMPLE_QUESTION } from '../../data/wisdomSample';
import { WisdomAnswerView } from './WisdomAnswerView';

type Phase = 'ask' | 'thinking' | 'answer' | 'paywall' | 'limit' | 'error';

/** Ask for Wisdom (Milestone 7). Her question is not kept unless she saves the answer. */
export function Wisdom() {
  const { client, ready, session, profile } = useAuth();
  const navigate = useNavigate();
  const [member, setMember] = useState<boolean | null>(null);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [phase, setPhase] = useState<Phase>('ask');
  const [answer, setAnswer] = useState<WisdomAnswer | null>(null);
  const [level, setLevel] = useState<Level>(0);
  const [saved, setSaved] = useState<'no' | 'saving' | 'yes' | 'failed'>('no');

  useEffect(() => {
    if (!client || !session) return;
    fetchMembership(client, session.user.id).then((m) => setMember(isMember(m)), () => setMember(true));
  }, [client, session]);

  if (!client || (ready && (!session || !profile?.onboarded_at))) return <Navigate to="/" replace />;
  if (!ready || !session) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  async function ask(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    const q = question.trim();
    if (q.length < QUESTION_MIN) return;
    setPhase('thinking');
    setSaved('no');
    const r = await askWisdom(client, q);
    if (r.status === 'crisis') {
      // Level 2: pause for the support screen, member or not. Her words are not kept.
      setQuestion('');
      setPhase('ask');
      const state: SupportState = { fromCrisis: true, returnTo: '/wisdom' };
      navigate('/support', { state });
      return;
    }
    if (r.status === 'consent') {
      setPhase('ask');
      return;
    }
    if (r.status === 'error') {
      setPhase('error');
      return;
    }
    setLevel(r.level);
    setAsked(q);
    if (r.status === 'ok') {
      setAnswer(r.answer);
      setQuestion('');
      setPhase('answer');
    } else {
      setPhase(r.status);
      if (r.status === 'paywall') setMember(false);
    }
  }

  async function save() {
    if (!client || !session || !answer) return;
    setSaved('saving');
    try {
      await saveWisdom(client, session.user.id, asked, answer);
      setSaved('yes');
    } catch {
      setSaved('failed');
    }
  }

  const head = (
    <>
      <p className="marker">
        <i>Ask for wisdom</i>
      </p>
      <h1 className="h-serif">What are you facing?</h1>
      <div className="bar" aria-hidden="true" />
    </>
  );

  if (phase === 'thinking') {
    return (
      <div className="wisdom stack">
        {head}
        <p className="lede" role="status" aria-live="polite">
          Finding Scripture for you…
        </p>
        <p className="muted">Take a slow breath while you wait. This can take up to a minute.</p>
      </div>
    );
  }

  if (phase === 'answer' && answer) {
    return (
      <div className="wisdom stack">
        <p className="marker">
          <i>Ask for wisdom</i>
        </p>
        <p className="wisdom__question">{asked}</p>
        <div className="bar" aria-hidden="true" />
        <WisdomAnswerView answer={answer} />
        {level === 1 ? <SupportLine itemId={`wisdom:${asked.slice(0, 40)}`} /> : null}
        <div className="stack">
          {saved === 'yes' ? (
            <p className="fine" role="status">
              Saved. <Link to="/wisdom/saved">See your saved wisdom</Link>.
            </p>
          ) : (
            <Button variant="secondary" block disabled={saved === 'saving'} onClick={save}>
              {saved === 'saving' ? 'Saving…' : 'Save'}
            </Button>
          )}
          {saved === 'failed' ? (
            <p className="notice" role="alert">
              We couldn’t save this just now. Please try again.
            </p>
          ) : null}
          <Button
            variant="quiet"
            onClick={() => {
              setAnswer(null);
              setPhase('ask');
            }}
          >
            Ask about something else
          </Button>
          <Link to="/" className="btn btn--quiet">
            Back to today
          </Link>
        </div>
      </div>
    );
  }

  const example = (
    <section className="wisdom__example stack" aria-labelledby="wisdom-example">
      <p id="wisdom-example" className="marker">
        <i>An example</i>
      </p>
      <p className="fine">This is a made-up question, to show what an answer looks like.</p>
      <p className="wisdom__question">{SAMPLE_QUESTION}</p>
      <WisdomAnswerView answer={withVerses(SAMPLE_ANSWER, 'fallback')} headingLevel={3} />
    </section>
  );

  return (
    <div className="wisdom stack">
      {head}
      <p className="lede">Bring a decision or a situation to God. You’ll receive Scripture, a few things to weigh, and a prayer.</p>
      {phase === 'paywall' ? (
        <div className="stack wisdom__invite">
          <p className="notice notice--calm" role="status">
            Wisdom answers are part of membership. Your words weren’t kept.
          </p>
          {level === 1 ? <SupportLine itemId={`wisdom:${asked.slice(0, 40)}`} /> : null}
          <Link to="/membership" className="btn btn--primary btn--block">
            See membership
          </Link>
        </div>
      ) : null}
      {phase === 'limit' ? (
        <div className="stack">
          <p className="notice notice--calm" role="status">
            That’s three for today. Take this to God in prayer tonight. You can ask again tomorrow.
          </p>
          {level === 1 ? <SupportLine itemId={`wisdom:${asked.slice(0, 40)}`} /> : null}
        </div>
      ) : null}
      {phase === 'error' ? (
        <p className="notice" role="alert">
          We couldn’t reach Scepter just now. Please check your connection and try again. Your words are still here.
        </p>
      ) : null}
      {hasConsent(profile) ? (
        phase === 'paywall' || phase === 'limit' ? null : (
          <form className="stack" onSubmit={ask} noValidate>
            <TextField
              multiline
              label="Describe the decision or situation"
              hint="A few sentences is plenty. It isn’t kept unless you save the answer."
              maxLength={QUESTION_MAX}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <Button type="submit" block disabled={question.trim().length < QUESTION_MIN}>
              Ask for wisdom
            </Button>
            {member === false ? <p className="fine">Wisdom answers are part of membership.</p> : null}
          </form>
        )
      ) : (
        <ConsentInvite what="Before you type your own words, please read how we care for them." returnTo="/wisdom" />
      )}
      {member === false ? example : null}
      <p className="today__links">
        {member ? (
          <Link to="/wisdom/saved" className="btn btn--quiet">
            Saved wisdom
          </Link>
        ) : null}
        <Link to="/" className="btn btn--quiet">
          Back to today
        </Link>
      </p>
    </div>
  );
}
