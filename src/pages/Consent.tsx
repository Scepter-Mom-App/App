import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button, Checkbox } from '../components';
import { ConsentDetails } from '../components/ConsentDetails';
import { useAuth } from '../auth/AuthProvider';
import { CONSENT_CHECKBOX, CONSENT_TITLE, CONSENT_VERSION } from '../data/consent';
import { giveHealthConsent } from '../lib/profile';
import { errorDetail } from '../lib/errors';

/**
 * The health data consent, on its own page (SAFETY AND LEGAL 2): for moms who didn't agree during
 * onboarding (or joined before it existed). Reached from the journal, today's prayer and Settings.
 */
export function Consent() {
  const { client, ready, session, profile, setProfile } = useAuth();
  const navigate = useNavigate();
  const state = useLocation().state as { returnTo?: string } | null;
  const returnTo = typeof state?.returnTo === 'string' && state.returnTo.startsWith('/') ? state.returnTo : '/settings';
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!client || (ready && (!session || !profile?.onboarded_at))) return <Navigate to="/" replace />;
  if (!ready || !profile || !session) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!agreed) return;
        setBusy(true);
        setError(null);
        try {
          setProfile(await giveHealthConsent(client, session.user.id, CONSENT_VERSION));
          navigate(returnTo, { replace: true });
        } catch (err) {
          console.warn(errorDetail(err));
          setError('We couldn’t save that just now. Please try again.');
          setBusy(false);
        }
      }}
    >
      <h1 className="h-serif">{CONSENT_TITLE}</h1>
      <ConsentDetails />
      <div className="choice-group__list">
        <Checkbox label={CONSENT_CHECKBOX} checked={agreed} onChange={setAgreed} />
      </div>
      {error ? (
        <p className="notice" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" block disabled={busy || !agreed}>
        {busy ? 'Saving…' : 'I agree'}
      </Button>
      <p>
        <Link to={returnTo} className="btn btn--quiet">
          Not now
        </Link>
      </p>
    </form>
  );
}

/** A gentle invitation shown where her own words would go, when she hasn't agreed yet. */
export function ConsentInvite({ what, returnTo }: { what: string; returnTo: string }) {
  return (
    <div className="consent-invite stack">
      <p className="muted">{what}</p>
      <Link to="/consent" state={{ returnTo }} className="btn btn--secondary btn--block">
        Read and agree
      </Link>
    </div>
  );
}
