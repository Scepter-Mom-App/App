import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, Choice } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { setPersonalization } from '../lib/profile';
import { errorDetail } from '../lib/errors';

/** Settings. Kept deliberately short; more arrives in later milestones. */
export function Settings() {
  const { client, ready, session, profile, setProfile, signOut } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!client || (ready && (!session || !profile?.onboarded_at))) return <Navigate to="/" replace />;
  if (!ready || !profile || !session) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  async function toggle() {
    if (!client || !session || !profile) return;
    setSaving(true);
    setError(null);
    try {
      setProfile(await setPersonalization(client, session.user.id, !profile.personalization_enabled));
    } catch (e) {
      setError(`We couldn’t save that just now. Please try again. (Details: ${errorDetail(e)})`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="settings stack">
      <h1 className="h2">Settings</h1>
      <section className="stack" aria-labelledby="set-personal">
        <h2 id="set-personal" className="choice-group__title">
          Your journal
        </h2>
        <div className="choice-group__list" aria-busy={saving}>
          <Choice
            label="Shape my prayers with my journal"
            hint="Broad themes only. Never quoted, and locked entries are never used."
            selected={profile.personalization_enabled}
            onToggle={toggle}
          />
        </div>
        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}
      </section>
      <section className="section">
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </section>
      <p>
        <Link to="/" className="btn btn--quiet">
          Back to today
        </Link>
      </p>
    </div>
  );
}
