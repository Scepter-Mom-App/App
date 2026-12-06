import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { startGiftCheckout } from '../../lib/gifts';
import { GIFT, formatPrice } from '../../../supabase/functions/_shared/plans.ts';
import { MESSAGE_MAX, NAME_MAX } from '../../../supabase/functions/_shared/gifts.ts';

/** Give a year of Scepter to a mom. No account needed. */
export function Gift() {
  const { client } = useAuth();
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const price = formatPrice(GIFT.amountCents);

  async function pay(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setBusy(true);
    setError(null);
    try {
      await startGiftCheckout(client, name, message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="gift stack">
      <p className="marker">
        <i>A gift</i>
      </p>
      <h1 className="h-serif">Give a year of Scepter.</h1>
      <div className="bar" aria-hidden="true" />
      {params.get('checkout') === 'cancelled' ? <p className="notice">No problem. Nothing was charged.</p> : null}
      <p className="lede">
        For a mom you love: a prayer written for her each morning, a private journal, and calm at night. One year, {price}, paid once. It never renews.
      </p>
      <form className="stack" onSubmit={pay} noValidate>
        <TextField label="Her first name (optional)" autoComplete="off" maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField
          multiline
          label="A message for her (optional)"
          hint={`Printed on her gift card. Up to ${MESSAGE_MAX} characters.`}
          maxLength={MESSAGE_MAX}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" block disabled={busy || !client}>
          {busy ? 'Opening secure checkout…' : `Continue to payment · ${price}`}
        </Button>
      </form>
      <ul className="plain-list membership__promises fine">
        <li>You don’t need an account.</li>
        <li>After paying, you’ll see a gift card to print or share, and we’ll email you the code.</li>
        <li>She signs in with her own email and enters the code. No card needed.</li>
        <li>Payments are handled securely by Stripe. Scepter never sees your card number.</li>
      </ul>
      <p className="fine">
        Received a code? <Link to="/redeem">Use it here</Link>.
      </p>
    </div>
  );
}
