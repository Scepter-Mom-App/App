import { useAuth } from '../auth/AuthProvider';
import { Home } from './Home';
import { SignIn } from './SignIn';
import { Welcome } from './welcome/Welcome';
import { Today } from './today/Today';
import { Button } from '../components';
import { AgeCheck } from './AgeCheck';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { REPLAY_PARAM, readWelcome, startReplay } from '../lib/welcome';
import { readPendingCode } from '../lib/gifts';
import { readPendingPlan } from '../lib/membership';
import { recordPendingEmailUpdates } from '../lib/emailUpdates';
import { needsPassword, wantsNewPassword } from '../lib/password';
import { CreatePassword } from './CreatePassword';

/** Decides what the front page shows: sign in, onboarding, or her day. */
export function Gate() {
  const { client, ready, session, profile, error } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [, refresh] = useState(0);
  const replay = new URLSearchParams(location.search).get(REPLAY_PARAM) === 'replay';
  const userId = session?.user.id;
  const setUp = Boolean(profile?.onboarded_at);

  // ?welcome=replay: play the first-time welcome again as a preview (saves nothing), then tidy the address.
  useEffect(() => {
    if (!replay || !userId || !setUp) return;
    startReplay(userId);
    navigate('/', { replace: true });
    refresh((n) => n + 1);
  }, [replay, userId, setUp, navigate]);

  // She ticked "Send me prayers and updates by email" at sign-in: record it now (tried again next open if it fails).
  useEffect(() => {
    if (!client || !userId) return;
    recordPendingEmailUpdates(client).catch(() => {});
  }, [client, userId]);

  // Before Supabase is connected, keep showing the calm placeholder.
  if (!client) return <Home />;

  if (!ready) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }
  if (!session) return <SignIn />;
  // After a reset code: choose a new password. After the first code (or an account made before
  // passwords, Barbara 2026-12-10): create one.
  if (wantsNewPassword()) return <CreatePassword mode="reset" onDone={() => refresh((n) => n + 1)} />;
  if (needsPassword(session)) return <CreatePassword mode="create" onDone={() => refresh((n) => n + 1)} />;
  if (error) {
    return (
      <div className="stack">
        <p className="notice" role="alert">
          {error}
        </p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );
  }
  if (profile && !profile.age_confirmed_at) return <AgeCheck />;
  // Her very first open (and until she finishes it, wherever she left off): the first-time welcome.
  if (!setUp || (userId && readWelcome(userId))) return <Welcome onDone={() => refresh((n) => n + 1)} />;
  // She opened a gift link before signing in: take her back to it now that she's ready.
  if (readPendingCode()) return <Navigate to="/redeem" replace />;
  // She tapped "Join" in an email before signing in: open membership with that plan chosen.
  const plan = readPendingPlan();
  if (plan) return <Navigate to={`/membership?plan=${plan}`} replace />;
  return <Today />;
}
