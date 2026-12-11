import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Checkbox, TextField } from '../components';
import { AGE_KEY, NotEighteen, UNDER18_KEY } from './AgeCheck';
import { emailUpdatesBoxStart, rememberEmailUpdates } from '../lib/emailUpdates';
import { useAuth } from '../auth/AuthProvider';
import { authRedirectUrl } from '../lib/supabase';

type Stage = 'email' | 'sent';

/** Problems from a sign-in link that didn't work (expired, or opened in another browser). */
function linkProblem(search: string): string | null {
  const params = new URLSearchParams(search);
  if (params.get('error_description') || params.get('error')) {
    return 'That sign-in link has expired or was already used. Enter your email and we’ll send a fresh one.';
  }
  if (params.get('code')) {
    return 'That link opened in a different app or browser than the one you started in. Enter your email to get a new code, and type it here instead.';
  }
  return null;
}

export function SignIn() {
  const { client } = useAuth();
  const [stage, setStage] = useState<Stage>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(() => linkProblem(window.location.search));
  // SAFETY AND LEGAL 3: "Scepter is for adults 18 and older." Required before any account is created.
  const [adult, setAdult] = useState(false);
  // Barbara, 2026-12-11: ticked to start with; a no she gave on this phone is remembered.
  const [updates, setUpdates] = useState(emailUpdatesBoxStart);
  const [under18, setUnder18] = useState(() => {
    try {
      return sessionStorage.getItem(UNDER18_KEY) === '1';
    } catch {
      return false;
    }
  });

  async function sendLink(e?: FormEvent) {
    e?.preventDefault();
    if (!client || !adult) return;
    try {
      localStorage.setItem(AGE_KEY, new Date().toISOString());
    } catch {
      /* she'll be asked once more after signing in */
    }
    rememberEmailUpdates(updates);
    setBusy(true);
    setMessage(null);
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: true },
    });
    setBusy(false);
    if (error) {
      setMessage(
        error.status === 429
          ? 'We’ve sent a few sign-in emails already. Please wait a little while, then try again. Only the newest email’s link will work.'
          : 'We couldn’t send the email. Please check the address and try again.',
      );
      return;
    }
    setStage('sent');
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage(null);
    const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setMessage('That code didn’t work. It may have expired. Check the newest email, or send a new one.');
    // On success, AuthProvider notices the new session and moves her on.
  }

  if (stage === 'sent') {
    return (
      <div className="signin stack">
        <p className="marker">
          <i>Check your email</i>
        </p>
        <h1 className="h-serif">We sent a link and a code to {email.trim()}.</h1>
        <p className="muted">
          Tap the link in the email, or type the code here. If you added Scepter to your home screen, the code is
          the easier way.
        </p>
        <form className="stack" onSubmit={verifyCode} noValidate>
          <TextField
            label="Code from the email"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          {message ? (
            <p className="notice" role="alert">
              {message}
            </p>
          ) : null}
          <Button type="submit" block disabled={busy || code.trim().length < 6}>
            {busy ? 'Checking…' : 'Sign in'}
          </Button>
        </form>
        <div className="signin__alt">
          <Button variant="quiet" onClick={() => sendLink()} disabled={busy}>
            Send a new email
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              setStage('email');
              setCode('');
              setMessage(null);
            }}
          >
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  if (under18) {
    return (
      <NotEighteen
        onBack={() => {
          try {
            sessionStorage.removeItem(UNDER18_KEY);
          } catch {
            /* fine */
          }
          setUnder18(false);
        }}
      />
    );
  }

  return (
    <div className="signin stack">
      <p className="marker">
        <i>Welcome</i>
      </p>
      <h1 className="h1 come-boldly">
        Come <em>boldly.</em>
      </h1>
      <div className="bar" aria-hidden="true" />
      <p className="lede">Sign in with your email. No password to remember.</p>
      <form className="stack" onSubmit={sendLink} noValidate>
        <TextField
          label="Your email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div>
          <p className="muted">Scepter is for adults 18 and older.</p>
          <div className="choice-group__list">
            <Checkbox label="I’m 18 or older" checked={adult} onChange={setAdult} />
            <Checkbox label="Send me prayers and updates by email" checked={updates} onChange={setUpdates} />
          </div>
        </div>
        {message ? (
          <p className="notice" role="alert">
            {message}
          </p>
        ) : null}
        <Button type="submit" block disabled={busy || !adult || !/^\S+@\S+\.\S+$/.test(email.trim())}>
          {busy ? 'Sending…' : 'Email me a sign-in link'}
        </Button>
      </form>
      <p className="fine">New here? The same link creates your account.</p>
      <p className="fine">
        Have a gift or church code? Sign in first, then <Link to="/redeem">enter it here</Link>. Or <Link to="/gift">give Scepter to a mom</Link>.
      </p>
      <p>
        <Button variant="quiet" onClick={() => setUnder18(true)}>
          I’m not 18 yet
        </Button>
      </p>
    </div>
  );
}
