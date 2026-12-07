import { useEffect, useState } from 'react';
import { Button, Checkbox } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { confirmAge } from '../lib/profile';
import { errorDetail } from '../lib/errors';

/** Set on this phone when she ticks "I'm 18 or older" on the sign-in screen. */
export const AGE_KEY = 'scepter.age18';
/** Set when she says she isn't 18 yet, so the kind message survives signing out. */
export const UNDER18_KEY = 'scepter.under18';

function storedAge(): boolean {
  try {
    return Boolean(localStorage.getItem(AGE_KEY));
  } catch {
    return false;
  }
}

/** Shown instead of signing up when she isn't 18 yet. Kind, and nothing is created. */
export function NotEighteen({ onBack }: { onBack?: () => void }) {
  return (
    <div className="signin stack">
      <h1 className="h-serif">Scepter is for adults 18 and older.</h1>
      <div className="bar" aria-hidden="true" />
      <p className="lede">Thank you for coming. We can’t create an account for you yet.</p>
      <p className="muted">God sees you and hears you, at every age. A parent, a pastor or a trusted adult at your church would be glad to pray with you.</p>
      {onBack ? (
        <p>
          <Button variant="quiet" onClick={onBack}>
            Go back
          </Button>
        </p>
      ) : null}
    </div>
  );
}

/**
 * For anyone signed in whose age isn't recorded yet (accounts made before this question existed, or
 * a sign-in link opened on another device): asked once.
 */
export function AgeCheck() {
  const { client, session, setProfile, signOut } = useAuth();
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [under18, setUnder18] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // She ticked "I'm 18 or older" on this phone's sign-in screen: record it without asking again.
  const [auto, setAuto] = useState(storedAge);
  useEffect(() => {
    if (!auto || !client || !session) return;
    let cancelled = false;
    confirmAge(client, session.user.id).then(
      (p) => !cancelled && setProfile(p),
      () => !cancelled && setAuto(false),
    );
    return () => {
      cancelled = true;
    };
  }, [auto, client, session, setProfile]);

  if (under18) return <NotEighteen />;
  if (auto) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  return (
    <form
      className="signin stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!client || !session || !adult) return;
        setBusy(true);
        setError(null);
        try {
          setProfile(await confirmAge(client, session.user.id));
        } catch (err) {
          console.warn(errorDetail(err));
          setError('We couldn’t save that just now. Please try again.');
          setBusy(false);
        }
      }}
    >
      <h1 className="h-serif">One quick question.</h1>
      <div className="bar" aria-hidden="true" />
      <p className="lede">Scepter is for adults 18 and older.</p>
      <div className="choice-group__list">
        <Checkbox label="I’m 18 or older" checked={adult} onChange={setAdult} />
      </div>
      {error ? (
        <p className="notice" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" block disabled={busy || !adult}>
        {busy ? 'Saving…' : 'Continue'}
      </Button>
      <p>
        <Button
          variant="quiet"
          onClick={async () => {
            setUnder18(true);
            try {
              sessionStorage.setItem(UNDER18_KEY, '1');
            } catch {
              /* the message simply won't persist */
            }
            await signOut();
          }}
        >
          I’m not 18 yet
        </Button>
      </p>
    </form>
  );
}
