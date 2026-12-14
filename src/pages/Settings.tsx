import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, Choice, TextField } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { MAX_CHILDREN, deleteTypedContent, hasConsent, saveChildrenNames, setPersonalization, withdrawHealthConsent } from '../lib/profile';
import { errorDetail } from '../lib/errors';
import { describeMembership, fetchMembership, isMember, openPortal, type Membership } from '../lib/membership';
import { isAdmin } from '../lib/gifts';
import { getVoicePref, setVoicePref, type VoicePref } from '../lib/night';
import { readThemePref, setThemePref, type ThemePref } from '../lib/theme';
import { DEFAULT_EVENING, DEFAULT_MORNING, needsHomeScreen, notificationsBlocked, pushSupported, remindersOn, saveReminderTime, sendTestReminder, setReminder, type ReminderKind } from '../lib/reminders';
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
  // Reminders: "on" = she wants it AND this phone allows notifications.
  const [phoneOn, setPhoneOn] = useState<boolean | null>(null);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNote, setReminderNote] = useState('');
  // Her phone already said no (at setup or since): tell her up front how to allow it.
  const [blocked, setBlocked] = useState(notificationsBlocked);
  const [times, setTimes] = useState(() => ({
    morning: (profile?.reminder_time ?? DEFAULT_MORNING).slice(0, 5),
    evening: (profile?.evening_reminder_time ?? DEFAULT_EVENING).slice(0, 5),
  }));

  useEffect(() => {
    remindersOn().then(setPhoneOn, () => setPhoneOn(false));
    // She may allow notifications in her phone's Settings and come straight back.
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      setBlocked(notificationsBlocked());
      remindersOn().then(setPhoneOn, () => setPhoneOn(false));
    };
    document.addEventListener('visibilitychange', recheck);
    return () => document.removeEventListener('visibilitychange', recheck);
  }, []);

  const wants = (kind: ReminderKind) => (kind === 'morning' ? profile?.morning_reminder !== false : Boolean(profile?.evening_reminder));
  const isOn = (kind: ReminderKind) => phoneOn === true && wants(kind);

  async function toggleReminder(kind: ReminderKind) {
    if (!client || !session || !profile || reminderBusy) return;
    setReminderBusy(true);
    setReminderNote('');
    const on = !isOn(kind);
    const otherKind: ReminderKind = kind === 'morning' ? 'evening' : 'morning';
    const r = await setReminder(client, session.user.id, kind, on, isOn(otherKind));
    if (r === 'on' || r === 'off') {
      setProfile({ ...profile, [kind === 'morning' ? 'morning_reminder' : 'evening_reminder']: on });
      setPhoneOn(on || isOn(otherKind));
    }
    if (r === 'denied') {
      setPhoneOn(false);
      setBlocked(true);
      // The line above the switches already says what to do.
      setReminderBusy(false);
      return;
    }
    setReminderNote(
      r === 'on'
        ? kind === 'morning'
          ? 'Your morning reminder is on.'
          : 'Your evening reminder is on.'
        : r === 'off'
          ? kind === 'morning'
            ? 'Your morning reminder is off.'
            : 'Your evening reminder is off.'
          : r === 'denied'
            ? 'Your phone didn’t allow notifications, so no reminders will be sent. You can allow them for Scepter in your phone’s Settings, then try again here.'
            : r === 'unsupported'
              ? 'This browser can’t show reminders. Adding Scepter to your home screen may help.'
              : 'That couldn’t be saved just now. Please try again in a moment.',
    );
    setReminderBusy(false);
  }

  async function saveTime(kind: ReminderKind, value: string) {
    setTimes((t) => ({ ...t, [kind]: value }));
    if (!client || !session || !profile || !/^\d{2}:\d{2}$/.test(value)) return;
    if (value >= '22:00') {
      setReminderNote('Reminders are never sent after 10 PM. Please choose an earlier time.');
      return;
    }
    const ok = await saveReminderTime(client, session.user.id, kind, value);
    if (ok) setProfile({ ...profile, [kind === 'morning' ? 'reminder_time' : 'evening_reminder_time']: `${value}:00` });
    setReminderNote(ok ? 'Reminder time saved.' : 'That couldn’t be saved just now. Please try again in a moment.');
  }

  async function test() {
    if (!client || reminderBusy) return;
    setReminderBusy(true);
    setReminderNote('');
    const kind: ReminderKind = isOn('morning') ? 'morning' : 'evening';
    const sent = await sendTestReminder(client, kind);
    setReminderNote(
      sent ? 'A test reminder is on its way. It should arrive in a few seconds.' : 'The test reminder couldn’t be sent just now. Please try again in a moment.',
    );
    setReminderBusy(false);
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

  // Evening reminder: members, trial and gift years (Barbara, 2026-12-07).
  const member = isMember(membership);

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
      console.warn(errorDetail(e));
      setConsentStatus('We couldn’t finish that just now. Please try again.');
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
      console.warn(errorDetail(e));
      setError('We couldn’t save that just now. Please try again.');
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
      <ChildrenSection />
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
          Reminders and notifications
        </h2>
        {needsHomeScreen() ? (
          <>
            <p className="muted">On iPhone and iPad, reminders work once Scepter is on your home screen.</p>
            <Link to="/home-screen" state={{ from: '/settings' }} className="btn btn--secondary btn--block">
              Add Scepter to your home screen
            </Link>
          </>
        ) : pushSupported() ? (
          <>
            {blocked ? (
              <p className="muted" role="status">
                Notifications are turned off for Scepter on this phone. To get reminders, allow them for Scepter in your phone’s
                Settings, then come back and turn a reminder on.
              </p>
            ) : null}
            <div className="choice-group__list" aria-busy={reminderBusy}>
              <Choice label="Morning reminder" hint="“Your prayer for today is ready.”" selected={isOn('morning')} onToggle={() => void toggleReminder('morning')} />
            </div>
            {isOn('morning') ? (
              <TextField label="Morning time" type="time" max="21:59" value={times.morning} onChange={(e) => void saveTime('morning', e.target.value)} />
            ) : null}
            {member ? (
              <>
                <div className="choice-group__list" aria-busy={reminderBusy}>
                  <Choice label="Evening reminder" hint="“Night prayer is ready when you are.”" selected={isOn('evening')} onToggle={() => void toggleReminder('evening')} />
                </div>
                {isOn('evening') ? (
                  <TextField label="Evening time" type="time" max="21:59" value={times.evening} onChange={(e) => void saveTime('evening', e.target.value)} />
                ) : null}
              </>
            ) : (
              <p className="fine">The evening reminder for night prayer comes with membership.</p>
            )}
            <p className="fine">Gentle and optional: at most two a day, never after 10 PM. Turn them off anytime.</p>
            {phoneOn ? (
              <button type="button" className="btn btn--quiet" onClick={() => void test()} disabled={reminderBusy}>
                Send me a test reminder
              </button>
            ) : null}
          </>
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
          <Link to="/note">A note from Barbara</Link> · <Link to="/how-prayers-are-written">How your prayers are written</Link>
        </p>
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

/** Her children's first names (Barbara, 2026-12-11): shown here only to her, used only inside her prayers. */
function ChildrenSection() {
  const { client, session, profile, setProfile } = useAuth();
  const saved = profile?.children_names ?? [];
  const [editing, setEditing] = useState(false);
  const [kids, setKids] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  if (!client || !session || !profile) return null;

  function start() {
    setKids(saved.length ? [...saved] : ['']);
    setNote('');
    setEditing(true);
  }

  async function save() {
    if (!client || !session) return;
    setBusy(true);
    setNote('');
    try {
      setProfile(await saveChildrenNames(client, session.user.id, kids));
      setEditing(false);
      setNote('Saved.');
    } catch (e) {
      console.warn(errorDetail(e));
      setNote('We couldn’t save that just now. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack section" aria-labelledby="set-children">
      <h2 id="set-children" className="choice-group__title">
        Your children
      </h2>
      {editing ? (
        <>
          {kids.map((k, i) => (
            <TextField
              key={i}
              label={kids.length > 1 ? `Child’s first name (${i + 1})` : 'Child’s first name'}
              autoComplete="off"
              autoCapitalize="words"
              maxLength={40}
              value={k}
              onChange={(e) => setKids((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
          {kids.length < MAX_CHILDREN ? (
            <div>
              <button type="button" className="btn btn--quiet" onClick={() => setKids((all) => [...all, ''])}>
                Add another child
              </button>
            </div>
          ) : null}
          <div className="settings__actions">
            <Button onClick={() => void save()} disabled={busy}>
              Save
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
          <p className="fine">To remove a name, clear its box and save.</p>
        </>
      ) : (
        <>
          <p className="body">{saved.length ? saved.join(', ') : 'None added.'}</p>
          <div>
            <Button variant="quiet" onClick={start}>
              {saved.length ? 'Change' : 'Add their names'}
            </Button>
          </div>
        </>
      )}
      {note ? (
        <p className={note === 'Saved.' ? 'fine' : 'notice'} role="status">
          {note}
        </p>
      ) : null}
      <p className="fine">First names only, used only inside your prayers.</p>
    </section>
  );
}
