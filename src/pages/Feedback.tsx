import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Button, Checkbox, TextField } from '../components';
import { SupportLine } from '../components/SupportLine';
import { sendFeedback } from '../lib/emailUpdates';
import type { Level, ReturnState, SupportState } from '../lib/safety';

export const FEEDBACK_MAX = 2000;

/**
 * /feedback?c=…: the one optional question in her cancellation email (Barbara, 2026-12-09). Works without signing in.
 * Anonymous to Barbara unless she ticks "It's okay to write back to me". Like all typed text, it gets the safety-only
 * check: Level 2 pauses for the support screen, Level 1 adds the quiet line.
 */
export function Feedback() {
  const { client } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(location.search).get('c') ?? '';
  const back = Boolean((location.state as Partial<ReturnState> | null)?.safeReturn);
  const [answer, setAnswer] = useState('');
  const [contactOk, setContactOk] = useState(false);
  const [phase, setPhase] = useState<'ask' | 'sending' | 'done' | 'link' | 'failed'>(back ? 'done' : 'ask');
  const [level, setLevel] = useState<Level>(0);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!client || !answer.trim()) return;
    setPhase('sending');
    const r = await sendFeedback(client, token, answer.trim(), contactOk);
    if (!r.ok) {
      setPhase(r.reason);
      return;
    }
    if (r.level === 2) {
      const state: SupportState = { fromCrisis: true, returnTo: `/feedback${location.search}` };
      navigate('/support', { state });
      return;
    }
    setLevel(r.level);
    setPhase('done');
  }

  if (phase === 'done') {
    return (
      <div className="stack">
        <h1 className="h1">Thank you.</h1>
        <p className="body">We read every answer, and yours helps us make Scepter better for every mom.</p>
        {level === 1 ? <SupportLine itemId={`feedback:${token.slice(0, 12)}`} /> : null}
        <p className="body">
          <Link to="/">Open Scepter</Link>
        </p>
      </div>
    );
  }

  if (!token || phase === 'link') {
    return (
      <div className="stack">
        <h1 className="h1">This link has expired.</h1>
        <p className="body">Thank you for thinking of us. If you’d still like to tell us something, reply to the email.</p>
        <p className="body">
          <Link to="/">Open Scepter</Link>
        </p>
      </div>
    );
  }

  return (
    <form className="stack" onSubmit={send}>
      <h1 className="h1">What could we have done better?</h1>
      <p className="body">Only if you’d like to answer. We read every answer.</p>
      <TextField
        multiline
        label="Your answer"
        rows={6}
        maxLength={FEEDBACK_MAX}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
      />
      <div className="choice-group__list">
        <Checkbox label="It’s okay to write back to me" checked={contactOk} onChange={setContactOk} />
      </div>
      <p className="fine">
        {contactOk ? 'We’ll see your email address next to your answer.' : 'Your answer reaches us without your name or email address.'}
      </p>
      {phase === 'failed' ? (
        <p className="notice" role="alert">
          We couldn’t send your answer. Please try again in a moment.
        </p>
      ) : null}
      <Button type="submit" block disabled={phase === 'sending' || !answer.trim()}>
        {phase === 'sending' ? 'Sending…' : 'Send'}
      </Button>
    </form>
  );
}
