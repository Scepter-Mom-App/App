import { useAuth } from '../auth/AuthProvider';
import { Home } from './Home';
import { SignIn } from './SignIn';
import { Onboarding } from './onboarding/Onboarding';
import { Today } from './today/Today';
import { Button } from '../components';
import { AgeCheck } from './AgeCheck';
import { Navigate } from 'react-router-dom';
import { readPendingCode } from '../lib/gifts';
import { readPendingPlan } from '../lib/membership';

/** Decides what the front page shows: sign in, onboarding, or her day. */
export function Gate() {
  const { client, ready, session, profile, error } = useAuth();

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
  if (!profile?.onboarded_at) return <Onboarding />;
  // She opened a gift link before signing in: take her back to it now that she's ready.
  if (readPendingCode()) return <Navigate to="/redeem" replace />;
  // She tapped "Join" in an email before signing in: open membership with that plan chosen.
  const plan = readPendingPlan();
  if (plan) return <Navigate to={`/membership?plan=${plan}`} replace />;
  return <Today />;
}
