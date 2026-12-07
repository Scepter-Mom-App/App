import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, Choice, TextField } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { deleteTypedContent, hasConsent, setPersonalization, withdrawHealthConsent } from '../lib/profile';
import { errorDetail } from '../lib/errors';
import { describeMembership, fetchMembership, isMember, openPortal, type Membership } from '../lib/membership';
import { isAdmin } from '../lib/gifts';
import { getVoicePref, setVoicePref, type VoicePref } from '../lib/night';
import { readThemePref, setThemePref, type ThemePref } from '../lib/theme';
import { needsHomeScreen, pushSupported, remindersOn, turnOffReminders, turnOnReminders } from '../lib/reminders';
import { setReminderTime } from '../lib/profile';
import { DeleteAccount } from './DeleteAccount';

const THEME_CHOICES: [ThemePref, string, string?][] = [
  ['auto', 'Automatic', 'Dim from 8 PM to 5 AM, and whenever your phone is in dark mode'],
  ['light', 'Always light'],
  ['dark', 'Always dark'],
];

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
  const [theme, setTheme] = useState<ThemePref>(readThemePref);
  const [reminder, setReminder] = useState<boolean | null>(null);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNote, setReminderNote] = useState('');
  const [time, setTime] = useState(() => (profile?.reminder_time ?? '06:30').slice(0, 5));

  useEffect(() => {
    remindersOn().then(setReminder, () => setReminder(false));
  }, []);

  async function toggleReminder() {
    if (!client || !session || reminderBusy) return;
    setReminderBusy(true);
    setReminderNote('');
    if (reminder) {
      await turnOffReminders(client).catch(() => {});
      setReminder(false);
      setReminderNote('Reminders are off on this phone.');
    } else {
      const r = await turnOnReminders(client, session.user.id);
      setReminder(r === 'on');
      setReminderNote(
        r === 'on'
          ? 'Reminders are on. See you in the morning.'
          : r === 'denied'
            ? 'Your phone didn’t allow notifications. You can allow them for Scepter in your phone’s Settings, then try again.'
            : r === 'unsupported'
              ? 'This browser can’t show reminders. Try adding Scepter to your home screen.'
              : 'We couldn’t turn reminders on just now. Please try again in a moment.',
      );
    }
    setReminderBusy(false);
  }

  async function saveTime(value: string) {
    setTime(value);
    if (!client || !session || !/^\d{2}:\d{2}$/.test(value)) return;
    try {
      setProfile(await setReminderTime(client, session.user.id, value));
      setReminderNote('Reminder time saved.');
    } catch (e) {
      setReminderNote(`We couldn’t save that just now. Please try again. (Details: ${errorDetail(e)})`);
    }
  }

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

      <section className="stack section" aria-labelledby="set-reminder">
        <h2 id="set-reminder" className="choice-group__title">
          Morning reminder
        </h2>
        <TextField label="Reminder time" type="time" value={time} onChange={(e) => void saveTime(e.target.value)} />
        {needsHomeScreen() ? (
          <Link to="/home-screen" state={{ from: '/settings' }} className="btn btn--secondary btn--block">
            Add Scepter to your home screen
          </Link>
        ) : pushSupported() ? (
          <div className="choice-group__list" aria-busy={reminderBusy}>
            <Choice
              label="Remind me on this phone"
              hint="Every morning: “Your prayer for today is ready.”"
              selected={reminder === true}
              onToggle={() => void toggleReminder()}
            />
          </div>
        ) : (
          <p className="fine">This browser can’t show reminders. Adding Scepter to your home screen may help.</p>
        )}
        {reminderNote ? (
          <p className="fine" role="status">
            {reminderNote}
          </p>
        ) : null}
      </section>

      <section className="stack section" aria-labelledby="set-theme">
        <h2 id="set-theme" className="choice-group__title">
          Night theme
        </h2>
        <div className="choice-group__list">
          {THEME_CHOICES.map(([value, label, hint]) => (
            <Choice
              key={value}
              label={label}
              hint={hint}
              selected={theme === value}
              onToggle={() => {
                setThemePref(value);
                setTheme(value);
              }}
            />
          ))}
        </div>
        <p className="fine">Dim colours for bedtime. Saved on this phone only.</p>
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

      <section className="stack section" aria-labelledby="set-about">
        <h2 id="set-about" className="choice-group__title">
          About Scepter
        </h2>
        <p>
          <Link to="/safety">How Scepter keeps you safe</Link> · <Link to="/privacy">Privacy Policy</Link> · <Link to="/terms">Terms</Link>
        </p>
      </section>

      {admin ? (
        <section className="section">
          <Link to="/admin" className="btn btn--secondary btn--block">
            Admin
          </Link>
        </section>
      ) : null}

      <section className="section">
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </section>

      <DeleteAccount
        paying={Boolean(membership && ['active', 'trialing', 'past_due'].includes(membership.stripeStatus))}
        canExport={Boolean(membership && (isMember(membership) || membership.status !== 'none' || membership.codeYear))}
      />
      <p>
        <Link to="/" className="btn btn--quiet">
          Back to today
        </Link>
      </p>
    </div>
  );
}
