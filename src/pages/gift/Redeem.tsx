import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { REDEEM_MESSAGES, clearPendingCode, formatCode, isCompleteCode, readPendingCode, redeemCode, savePendingCode, type RedeemResult } from '../../lib/gifts';
import { fetchMembership } from '../../lib/membership';

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Enter a gift or church code for a free year. Opened from the gift link, the card, or Membership. */
export function Redeem() {
  const { client, ready, session, profile } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(() => formatCode(params.get('code') ?? readPendingCode() ?? ''));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RedeemResult | 'error' | null>(null);
  const [endsAt, setEndsAt] = useState<string | null>(null);

  // A code from the link waits on this phone while she signs in and sets up.
  // Once she's here, signed in and set up, the code is in the box: stop sending her back here.
  useEffect(() => {
    if (!ready) return;
    if (!session || !profile?.onboarded_at) {
      if (isCompleteCode(code)) savePendingCode(code);
    } else clearPendingCode();
  }, [ready, session, profile, code]);

  if (!client) return <Navigate to="/" replace />;
  if (!ready) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  if (!session || !profile?.onboarded_at) {
    return (
      <div className="redeem stack">
        <p className="marker">
          <i>A gift for you</i>
        </p>
        <h1 className="h-serif">A year of Scepter is waiting.</h1>
        <div className="bar" aria-hidden="true" />
        <p className="lede">
          {session ? 'Finish setting up first. Your code will be waiting for you.' : 'Sign in with your email first. If you’re new, the same step creates your account. Your code will be waiting for you.'}
        </p>
        {isCompleteCode(code) ? <p className="redeem__code">{code}</p> : null}
        <Button block onClick={() => navigate('/')}>
          {session ? 'Continue setting up' : 'Sign in to begin'}
        </Button>
      </div>
    );
  }

  async function use(e: FormEvent) {
    e.preventDefault();
    if (!client || !session || !isCompleteCode(code)) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await redeemCode(client, code);
      if (r === 'ok') {
        const m = await fetchMembership(client, session.user.id).catch(() => null);
        setEndsAt(m?.codeYear?.endsAt ?? null);
      }
      setResult(r);
    } catch {
      setResult('error');
    }
    setBusy(false);
  }

  if (result === 'ok') {
    return (
      <div className="redeem stack">
        <p className="marker">
          <i>Welcome</i>
        </p>
        <h1 className="h-serif">Your year of Scepter has begun.</h1>
        <div className="bar" aria-hidden="true" />
        <p className="lede">
          Your daily prayer, journal and night prayer are all yours{endsAt ? ` until ${longDate(endsAt)}` : ' for a year'}. You’ll never be charged.
        </p>
        <Link to="/" className="btn btn--primary btn--block">
          Begin today
        </Link>
      </div>
    );
  }

  return (
    <div className="redeem stack">
      <p className="marker">
        <i>A gift for you</i>
      </p>
      <h1 className="h-serif">Enter your code.</h1>
      <div className="bar" aria-hidden="true" />
      <p className="lede">A gift or church code gives you one year of Scepter. No card needed.</p>
      <form className="stack" onSubmit={use} noValidate>
        <TextField
          label="Your code"
          hint="Ten letters and numbers, like K7QX2-MP4RW."
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="field--code"
          value={code}
          onChange={(e) => {
            setCode(formatCode(e.target.value));
            setResult(null);
          }}
        />
        {result ? (
          <p className={result === 'member' ? 'notice notice--calm' : 'notice'} role={result === 'member' ? 'status' : 'alert'}>
            {result === 'error' ? 'We couldn’t check your code just now. Please check your connection and try again.' : REDEEM_MESSAGES[result]}
          </p>
        ) : null}
        {result === 'member' ? (
          <Link to="/" className="btn btn--secondary btn--block">
            Back to today
          </Link>
        ) : (
          <Button type="submit" block disabled={busy || !isCompleteCode(code)}>
            {busy ? 'Checking…' : 'Use my code'}
          </Button>
        )}
      </form>
    </div>
  );
}
