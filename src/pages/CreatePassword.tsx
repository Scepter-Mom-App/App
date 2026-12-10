import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, Checkbox, TextField } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { PASSWORD_MIN, savePassword } from '../lib/password';

type Mode = 'create' | 'reset' | 'change';

const WORDS: Record<Mode, { marker: string; title: string; lede: string; button: string }> = {
  create: {
    marker: 'One more step',
    title: 'Create your password.',
    lede: 'Next time, you’ll sign in with your email and this password.',
    button: 'Save my password',
  },
  reset: {
    marker: 'New password',
    title: 'Choose a new password.',
    lede: 'You’ll use it the next time you sign in.',
    button: 'Save my new password',
  },
  change: {
    marker: 'Settings',
    title: 'Change your password.',
    lede: 'You’ll use it the next time you sign in.',
    button: 'Save my new password',
  },
};

/** Create (after the first code), choose after a reset code, or change from Settings. */
export function CreatePassword({ mode, onDone }: { mode: Mode; onDone?: () => void }) {
  const { client } = useAuth();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const words = WORDS[mode];

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage(null);
    const result = await savePassword(client, password);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (mode === 'change') setSaved(true);
    onDone?.();
  }

  if (saved) {
    return (
      <div className="signin stack">
        <h1 className="h-serif">Your new password is saved.</h1>
        <p>
          <Link to="/settings" className="btn btn--quiet">
            Back to settings
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="signin stack">
      <p className="marker">
        <i>{words.marker}</i>
      </p>
      <h1 className="h-serif">{words.title}</h1>
      <p className="muted">{words.lede}</p>
      <form className="stack" onSubmit={save} noValidate>
        <TextField
          label={mode === 'create' ? 'Password' : 'New password'}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck={false}
          hint={`At least ${PASSWORD_MIN} characters.`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Checkbox label="Show password" checked={show} onChange={setShow} />
        {message ? (
          <p className="notice" role="alert">
            {message}
          </p>
        ) : null}
        <Button type="submit" block disabled={busy || password.length < PASSWORD_MIN}>
          {busy ? 'Saving…' : words.button}
        </Button>
      </form>
      {mode === 'change' ? (
        <p>
          <Link to="/settings" className="btn btn--quiet">
            Back to settings
          </Link>
        </p>
      ) : null}
    </div>
  );
}

/** /settings/password */
export function ChangePassword() {
  const { ready, session } = useAuth();
  if (ready && !session) return <Navigate to="/" replace />;
  return <CreatePassword mode="change" />;
}
