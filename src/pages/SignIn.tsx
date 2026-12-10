import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Checkbox, TextField } from '../components';
import { AGE_KEY, NotEighteen, UNDER18_KEY } from './AgeCheck';
import { readEmailUpdates, rememberEmailUpdates } from '../lib/emailUpdates';
import { useAuth } from '../auth/AuthProvider';
import { authRedirectUrl } from '../lib/supabase';
import { setWantsNewPassword } from '../lib/password';

/**
 * Sign-in (Barbara, 2026-12-10): email + password. A new account starts with a 6-digit code by
 * email, then she creates a password (CreatePassword, shown by Gate). "Forgot your password?"
 * sends a code, then she chooses a new one.
 */
type Mode = 'signin' | 'create' | 'reset' | 'code';

/** An old sign-in link that didn't work (expired, or opened in another browser). */
function linkProblem(search: string): string | null {
  const params = new URLSearchParams(search);
  if (params.get('error_description') || params.get('error') || params.get('code')) {
    return 'That link has expired. Please sign in here instead.';
  }
  return null;
}

/** Someone has signed up on this phone before: open on "Sign in" rather than "Create your account". */
function knownHere(): boolean {
  try {
    return Boolean(localStorage.getItem(AGE_KEY));
  } catch {
    return false;
  }
}

const EMAIL_OK = /^\S+@\S+\.\S+$/;

export function SignIn() {
  const { client } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (knownHere() || linkProblem(window.location.search) ? 'signin' : 'create'));
  const [purpose, setPurpose] = useState<'create' | 'reset'>('create');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(() => linkProblem(window.location.search));
  // SAFETY AND LEGAL 3: "Scepter is for adults 18 and older." Required before any account is created.
  const [adult, setAdult] = useState(false);
  // Barbara, 2026-12-09: unticked until she ticks it, so everyone on the list said yes.
  const [updates, setUpdates] = useState(readEmailUpdates);
  const [under18, setUnder18] = useState(() => {
    try {
      return sessionStorage.getItem(UNDER18_KEY) === '1';
    } catch {
      return false;
    }
  });

  function go(next: Mode) {
    setMode(next);
    setMessage(null);
    setCode('');
  }

  async function signIn(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage(null);
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setMessage(
        error.status === 429
          ? 'Too many tries for now. Please wait a few minutes, or tap “Forgot your password?”.'
          : 'That email and password don’t match. Please try again, or tap “Forgot your password?”.',
      );
    }
    // On success, AuthProvider notices the new session and moves her on.
  }

  async function sendCode(why: 'create' | 'reset', e?: FormEvent) {
    e?.preventDefault();
    if (!client) return;
    if (why === 'create') {
      if (!adult) return;
      try {
        localStorage.setItem(AGE_KEY, new Date().toISOString());
      } catch {
        /* she'll be asked once more after signing in */
      }
      rememberEmailUpdates(updates);
    }
    setBusy(true);
    setMessage(null);
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: why === 'create' },
    });
    setBusy(false);
    if (error?.status === 429) {
      setMessage('We’ve sent a few emails already. Please wait a little while, then try again. Only the newest code will work.');
      return;
    }
    // For a reset, an unknown email is not told apart from a known one: the next page says "if".
    if (error && why === 'create') {
      setMessage('We couldn’t send the email. Please check the address and try again.');
      return;
    }
    setPurpose(why);
    setMode('code');
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage(null);
    if (purpose === 'reset') setWantsNewPassword(true);
    const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) {
      setWantsNewPassword(false);
      setMessage('That code didn’t work. It may have expired. Check the newest email, or send a new code.');
    }
    // On success, Gate asks her to create (or choose a new) password.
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

  const notice = message ? (
    <p className="notice" role="alert">
      {message}
    </p>
  ) : null;

  const emailField = (
    <TextField
      label="Your email"
      type="email"
      inputMode="email"
      autoComplete={mode === 'signin' ? 'username' : 'email'}
      autoCapitalize="none"
      spellCheck={false}
      value={email}
      onChange={(e) => setEmail(e.target.value)}
    />
  );

  const giftLine = (
    <p className="fine">
      Have a gift or church code? Sign in first, then <Link to="/redeem">enter it here</Link>. Or <Link to="/gift">give Scepter to a mom</Link>.
    </p>
  );

  if (mode === 'code') {
    return (
      <div className="signin stack">
        <p className="marker">
          <i>Check your email</i>
        </p>
        <h1 className="h-serif">
          {purpose === 'reset' ? 'If there’s an account for this email, we sent it a code.' : `We sent a code to ${email.trim()}.`}
        </h1>
        <p className="muted">
          {purpose === 'reset'
            ? 'Type the 6-digit code here, then choose a new password.'
            : 'Type the 6-digit code here, then create your password.'}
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
          {notice}
          <Button type="submit" block disabled={busy || code.trim().length < 6}>
            {busy ? 'Checking…' : 'Continue'}
          </Button>
        </form>
        <div className="signin__alt">
          <Button variant="quiet" onClick={() => sendCode(purpose)} disabled={busy}>
            Send a new code
          </Button>
          <Button variant="quiet" onClick={() => go(purpose === 'reset' ? 'reset' : 'create')}>
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  if (mode === 'reset') {
    return (
      <div className="signin stack">
        <p className="marker">
          <i>Forgot your password?</i>
        </p>
        <h1 className="h-serif">We’ll email you a code.</h1>
        <p className="muted">Then you can choose a new password.</p>
        <form className="stack" onSubmit={(e) => sendCode('reset', e)} noValidate>
          {emailField}
          {notice}
          <Button type="submit" block disabled={busy || !EMAIL_OK.test(email.trim())}>
            {busy ? 'Sending…' : 'Email me a code'}
          </Button>
        </form>
        <p>
          <Button variant="quiet" onClick={() => go('signin')}>
            Back to sign in
          </Button>
        </p>
      </div>
    );
  }

  if (mode === 'create') {
    return (
      <div className="signin stack">
        <p className="marker">
          <i>Welcome</i>
        </p>
        <h1 className="h1 come-boldly">
          Come <em>boldly.</em>
        </h1>
        <div className="bar" aria-hidden="true" />
        <p className="lede">Create your account. We’ll email you a 6-digit code, then you’ll choose a password.</p>
        <form className="stack" onSubmit={(e) => sendCode('create', e)} noValidate>
          {emailField}
          <div>
            <p className="muted">Scepter is for adults 18 and older.</p>
            <div className="choice-group__list">
              <Checkbox label="I’m 18 or older" checked={adult} onChange={setAdult} />
              <Checkbox label="Send me prayers and updates by email" checked={updates} onChange={setUpdates} />
            </div>
          </div>
          {notice}
          <Button type="submit" block disabled={busy || !adult || !EMAIL_OK.test(email.trim())}>
            {busy ? 'Sending…' : 'Email me a code'}
          </Button>
        </form>
        <p>
          <Button variant="quiet" onClick={() => go('signin')}>
            I already have an account
          </Button>
        </p>
        {giftLine}
        <p>
          <Button variant="quiet" onClick={() => setUnder18(true)}>
            I’m not 18 yet
          </Button>
        </p>
      </div>
    );
  }

  return (
    <div className="signin stack">
      <p className="marker">
        <i>Welcome back</i>
      </p>
      <h1 className="h1 come-boldly">
        Come <em>boldly.</em>
      </h1>
      <div className="bar" aria-hidden="true" />
      <form className="stack" onSubmit={signIn} noValidate>
        {emailField}
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {notice}
        <Button type="submit" block disabled={busy || !EMAIL_OK.test(email.trim()) || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <div className="signin__alt">
        <Button variant="quiet" onClick={() => go('reset')}>
          Forgot your password?
        </Button>
        <Button variant="quiet" onClick={() => go('create')}>
          New here? Create your account
        </Button>
      </div>
      {giftLine}
    </div>
  );
}
