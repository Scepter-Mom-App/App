import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, Choice } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { deleteTypedContent, hasConsent, setPersonalization, withdrawHealthConsent } from '../lib/profile';
import { errorDetail } from '../lib/errors';
import { describeMembership, fetchMembership, isMember, openPortal, type Membership } from '../lib/membership';
import { isAdmin } from '../lib/gifts';
import { getVoicePref, setVoicePref, type VoicePref } from '../lib/night';

/** Settings. Kept deliberately short; more arrives in later milestones. */
export function Settings() {
  const { client, ready, session, profile, setProfile, signOut } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [consentStatus, setConsentStatus] = useState('');

  const [admin, setAdmin] = useState(false);
  const [voice, setVoice] = useState<VoicePref | null>(getVoicePref);

  useEffect(() => {
    if (!client || !session) return;
    fetchMembership(client, session.user.id).then(setMembership, () => {});
    isAdmin(client).then(setAdmin);
  }, [client, session]);

  if (!client || (ready && (!session || !profile?.onboarded_at))) return <Navigate to="/" replace />;
  if (!ready || !profile || !session) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  async function withdraw(deleteWords: boolean) {
    if (!client || !session) return;
    setSaving(true);
    setConsentStatus('');
    try {
      if (deleteWords) await deleteTypedContent(client, session.user.id);
      setProfile(await withdrawHealthConsent(client, session.user.id));
      setWithdrawing(false);
      setConsentStatus(deleteWords ? 'Done. Your agreement is withdrawn and your journal and typed words are deleted.' : 'Done. Your agreement is withdrawn. Your journal is kept, read only.');
    } catch (e) {
      setConsentStatus(`We couldn’t finish that just now. Please try again. (Details: ${errorDetail(e)})`);
    } finally {
      setSaving(false);
    }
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
        {membership && (isMember(membership) || membership.status !== 'none' || membership.codeYear) ? (
          <>
            <Link to="/journal/export" className="btn btn--secondary btn--block">
              Export my journal
            </Link>
            <p className="fine">A Scepter-styled copy of every entry, ready to save as a PDF. Nothing is sent anywhere.</p>
          </>
        ) : null}
      </section>
      <section className="stack section" aria-labelledby="set-words">
        <h2 id="set-words" className="choice-group__title">
          Your words
        </h2>
        {hasConsent(profile) ? (
          <>
            <p>
              You agreed to how Scepter keeps and uses your journal and the words you type on{' '}
              {new Date(profile.health_consent_at as string).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.
            </p>
            {withdrawing ? (
              <div className="stack" role="group" aria-label="Withdraw your agreement">
                <p className="muted">
                  Without your agreement, you can still choose what’s on your heart and receive prayers, but you can’t write in your journal or type your own words. Would you like your journal and typed words deleted too?
                </p>
                <Button variant="secondary" block disabled={saving} onClick={() => withdraw(true)}>
                  Withdraw and delete my journal and typed words
                </Button>
                <Button variant="secondary" block disabled={saving} onClick={() => withdraw(false)}>
                  Withdraw, but keep my journal to read
                </Button>
                <Button variant="quiet" onClick={() => setWithdrawing(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="quiet" onClick={() => setWithdrawing(true)}>
                Withdraw my agreement
              </Button>
            )}
          </>
        ) : (
          <>
            <p className="muted">You haven’t agreed to how Scepter keeps your journal and the words you type, so those stay closed.</p>
            <Link to="/consent" state={{ returnTo: '/settings' }} className="btn btn--secondary btn--block">
              Read and agree
            </Link>
          </>
        )}
        {consentStatus ? (
          <p className="fine" role="status">
            {consentStatus}
          </p>
        ) : null}
      </section>

      <section className="stack section" aria-labelledby="set-night">
        <h2 id="set-night" className="choice-group__title">
          Night prayer voice
        </h2>
        <div className="choice-group__list">
          {(['her', 'him'] as const).map((v) => (
            <Choice
              key={v}
              label={v === 'her' ? 'Her voice' : 'His voice'}
              selected={voice === v}
              onToggle={() => {
                setVoicePref(v);
                setVoice(v);
              }}
            />
          ))}
        </div>
        <p className="fine">Read aloud by this phone’s own voice. Saved on this phone only.</p>
      </section>

      <section className="stack section" aria-labelledby="set-membership">
        <h2 id="set-membership" className="choice-group__title">
          Membership
        </h2>
        <p>{membership ? describeMembership(membership) : 'One moment…'}</p>
        {membership && membership.stripeStatus !== 'none' && membership.stripeStatus !== 'incomplete_expired' ? (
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
        <p className="fine">
          {membership && !isMember(membership) ? (
            <>
              <Link to="/redeem">Have a gift or church code?</Link> ·{' '}
            </>
          ) : null}
          <Link to="/gift">Give Scepter to a mom</Link>
        </p>
        {billingError ? (
          <p className="notice" role="alert">
            {billingError}
          </p>
        ) : null}
      </section>

      {admin ? (
        <section className="section">
          <Link to="/admin" className="btn btn--secondary btn--block">
            Admin: codes
          </Link>
        </section>
      ) : null}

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
