import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, Choice } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { setPersonalization } from '../lib/profile';
import { errorDetail } from '../lib/errors';
import { describeMembership, fetchMembership, isMember, openPortal, type Membership } from '../lib/membership';
import { exportJournal } from '../lib/journalExport';

/** Settings. Kept deliberately short; more arrives in later milestones. */
export function Settings() {
  const { client, ready, session, profile, setProfile, signOut } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!client || !session) return;
    fetchMembership(client, session.user.id).then(setMembership, () => {});
  }, [client, session]);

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
        {/* Members and former members can take their journal with them. */}
        {membership && (isMember(membership) || membership.status !== 'none') ? (
          <>
            <Button
              variant="secondary"
              block
              disabled={exporting}
              onClick={async () => {
                if (!client || !session) return;
                setExporting(true);
                setExportStatus('');
                try {
                  const r = await exportJournal(client, session.user.id);
                  setExportStatus(
                    r === 'empty' ? 'There are no entries to export yet.' : r === 'downloaded' ? 'Your journal was downloaded.' : r === 'shared' ? 'Done.' : '',
                  );
                } catch {
                  setExportStatus('We couldn’t export your journal just now. Please try again.');
                } finally {
                  setExporting(false);
                }
              }}
            >
              {exporting ? 'Preparing…' : 'Export my journal'}
            </Button>
            <p className="fine" role="status" aria-live="polite">
              {exportStatus || 'A text file of every entry, made on your phone. Nothing is sent anywhere.'}
            </p>
          </>
        ) : null}
      </section>
      <section className="stack section" aria-labelledby="set-membership">
        <h2 id="set-membership" className="choice-group__title">
          Membership
        </h2>
        <p>{membership ? describeMembership(membership) : 'One moment…'}</p>
        {membership && membership.status !== 'none' && membership.status !== 'incomplete_expired' ? (
          <Button
            variant="secondary"
            block
            disabled={opening}
            onClick={async () => {
              if (!client) return;
              setOpening(true);
              setBillingError(null);
              try {
                await openPortal(client);
              } catch (e) {
                setBillingError(e instanceof Error ? e.message : 'Please try again.');
                setOpening(false);
              }
            }}
          >
            {opening ? 'Opening…' : 'Manage or cancel membership'}
          </Button>
        ) : null}
        {membership && !isMember(membership) ? (
          <Link to="/membership" className="btn btn--primary btn--block">
            Become a member
          </Link>
        ) : null}
        {billingError ? (
          <p className="notice" role="alert">
            {billingError}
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
