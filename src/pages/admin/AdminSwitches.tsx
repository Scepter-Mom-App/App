import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Button, Checkbox } from '../../components';
import { fetchSwitches, setSwitch, signOutEveryone, type SwitchName, type Switches } from '../../lib/switches';
import { AdminFrame } from './AdminFrame';

/**
 * /admin/switches (Barbara, 2026-12-18): the emergency switches from docs/incident-response-plan.md.
 * AI writing off (backup prayers and the library are used instead), maintenance (everyone sees "We'll be back soon";
 * help, legal pages and admin stay open), and sign out everyone.
 */
export function AdminSwitches() {
  return (
    <AdminFrame title="Switches">
      <SwitchesPanel />
    </AdminFrame>
  );
}

const ROWS: { name: SwitchName; title: string; on: string; off: string; turnOn: string; turnOff: string }[] = [
  {
    name: 'ai_off',
    title: 'AI writing',
    on: 'Off. Moms get backup prayers you approved, and journal prompts from your library. Nothing is sent to the AI to be written.',
    off: 'On, as usual.',
    turnOn: 'Turn AI writing off',
    turnOff: 'Turn AI writing back on',
  },
  {
    name: 'maintenance',
    title: 'Maintenance',
    on: 'On. Everyone sees “We’ll be back soon.” Help, the legal pages and these admin pages stay open. To sign in while it’s on, go to app.scepter.mom/?team and type the code from the email.',
    off: 'Off, as usual.',
    turnOn: 'Close the app for maintenance',
    turnOff: 'Open the app again',
  },
];

function SwitchesPanel() {
  const { client } = useAuth();
  const [state, setState] = useState<Switches | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<SwitchName | 'signout' | null>(null);
  const [error, setError] = useState(false);
  const [sure, setSure] = useState(false);
  const [ended, setEnded] = useState<number | null>(null);

  useEffect(() => {
    if (!client) return;
    fetchSwitches(client).then((s) => (s ? setState(s) : setLoadFailed(true)));
  }, [client]);

  async function flip(name: SwitchName) {
    if (!client || !state) return;
    setBusy(name);
    setError(false);
    try {
      await setSwitch(client, name, !state[name]);
      setState({ ...state, [name]: !state[name] });
    } catch {
      setError(true);
    }
    setBusy(null);
  }

  async function signOut() {
    if (!client) return;
    setBusy('signout');
    setError(false);
    try {
      setEnded(await signOutEveryone(client));
      setSure(false);
    } catch {
      setError(true);
    }
    setBusy(null);
  }

  if (loadFailed) {
    return (
      <p className="notice" role="alert">
        The switches couldn’t be read just now. Please try again in a moment, or use Supabase’s Table Editor (table app_switches).
      </p>
    );
  }
  if (!state) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }
  // ai_off is "on" when AI writing is off; maintenance is "on" when the app is closed.
  return (
    <>
      <p className="muted">For emergencies only. Each switch works within a minute, the next time a mom opens or returns to the app.</p>
      {error ? (
        <p className="notice" role="alert">
          That didn’t go through. Please try again in a moment.
        </p>
      ) : null}
      {ROWS.map((row) => (
        <section key={row.name} className="stack section" aria-labelledby={`switch-${row.name}`}>
          <h2 id={`switch-${row.name}`} className="h-serif">
            {row.title}
          </h2>
          <p className="body">{state[row.name] ? row.on : row.off}</p>
          <Button variant={state[row.name] ? 'primary' : 'secondary'} block disabled={busy !== null} onClick={() => void flip(row.name)}>
            {busy === row.name ? 'One moment…' : state[row.name] ? row.turnOff : row.turnOn}
          </Button>
        </section>
      ))}
      <section className="stack section" aria-labelledby="switch-signout">
        <h2 id="switch-signout" className="h-serif">
          Sign out everyone
        </h2>
        <p className="body">
          Ends every sign-in on every phone, yours too. Everyone signs in again with an email code. A phone that already has the app open
          may keep working for up to an hour.
        </p>
        <Checkbox label="I understand everyone, including me, will need to sign in again." checked={sure} onChange={setSure} />
        <Button variant="secondary" block disabled={!sure || busy !== null} onClick={() => void signOut()}>
          {busy === 'signout' ? 'One moment…' : 'Sign out everyone'}
        </Button>
        {ended !== null ? (
          <p className="body" role="status">
            Done. Every sign-in has ended.
          </p>
        ) : null}
      </section>
    </>
  );
}
