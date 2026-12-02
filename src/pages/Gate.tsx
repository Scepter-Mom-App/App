import { useAuth } from '../auth/AuthProvider';
import { Home } from './Home';
import { SignIn } from './SignIn';
import { Onboarding } from './onboarding/Onboarding';
import { Today } from './today/Today';
import { Button } from '../components';
import { AgeCheck } from './AgeCheck';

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
  return <Today />;
}
