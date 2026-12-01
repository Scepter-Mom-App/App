import { useAuth } from '../auth/AuthProvider';
import { greetingFor } from '../lib/greeting';

/** Signed-in home. The daily prayer arrives here in Milestone 3. */
export function Today() {
  const { profile } = useAuth();
  return (
    <div className="today stack">
      <h1 className="h-serif today__greeting">
        {greetingFor()}, {profile?.first_name}.
      </h1>
      <div className="bar" aria-hidden="true" />
      <p className="lede">Your daily prayer will be waiting here soon.</p>
      <p className="muted">Thank you for being one of the first. We’re preparing it with care.</p>
    </div>
  );
}
