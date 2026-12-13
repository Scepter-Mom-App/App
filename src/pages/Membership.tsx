import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Button, Choice } from '../components';
import { useAuth } from '../auth/AuthProvider';
import {
  clearPendingPlan,
  countPaywallView,
  describeMembership,
  fetchFoundingSpotsLeft,
  fetchHadChurchYear,
  fetchMembership,
  isMember,
  openPortal,
  savePendingPlan,
  startCheckout,
  type Membership as M,
} from '../lib/membership';
import { PLANS, isPlanId, offeredPlans, perMonth, priceLine, type Plan, type PlanId } from '../../supabase/functions/_shared/plans.ts';

const POLL_MS = 2000;
const POLL_TRIES = 15;

/**
 * The paywall: calm and honest. No countdowns, no pressure, cancel is easy, and her journal is
 * always hers whether or not she is a member.
 */
export function Membership() {
  const { client, ready, session } = useAuth();
  const [params] = useSearchParams();
  const checkout = params.get('checkout'); // "success" | "cancelled" | null
  const [m, setM] = useState<M | null>(null);
  const [foundingLeft, setFoundingLeft] = useState<number | null>(null);
  // A church sponsored her year: the regular price, never founding (no "founding spots are gone" line either).
  const [churchYear, setChurchYear] = useState(false);
  // ?plan=founding (from /join or an email link) chooses that plan, if it's offered.
  const asked = params.get('plan');
  const askedPlan = asked && isPlanId(asked) ? asked : null;
  // Yearly (founding while it's open) is chosen first, as the best value; a ?plan= link can choose monthly.
  const [choice, setChoice] = useState<PlanId>(() => (askedPlan === 'monthly' ? 'monthly' : offeredPlans()[0]?.id ?? 'yearly'));
  const counted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(checkout === 'success');

  useEffect(() => {
    if (!client || !session) return;
    clearPendingPlan(); // She's here now: the front page goes back to her day.
    let cancelled = false;
    let tries = 0;
    const load = async () => {
      try {
        const next = await fetchMembership(client, session.user.id);
        if (cancelled) return;
        setM(next);
        // After checkout, Stripe tells us within seconds; keep checking briefly.
        if (checkout === 'success' && !isMember(next) && ++tries < POLL_TRIES) setTimeout(load, POLL_MS);
        else setWaiting(false);
      } catch {
        if (!cancelled) setError('We couldn’t load your membership. Please check your connection.');
      }
    };
    load();
    Promise.all([fetchFoundingSpotsLeft(client), fetchHadChurchYear(client, session.user.id)]).then(([spots, church]) => {
      if (cancelled) return;
      setChurchYear(church);
      const n = church ? 0 : spots;
      setFoundingLeft(n);
      // Founding places all taken: the public yearly price takes its place.
      if (n !== null && n <= 0) setChoice((c) => (c === 'founding' ? 'yearly' : c));
      // Founding still open: it stands in for the public yearly price.
      else setChoice((c) => (c === 'yearly' && offeredPlans(n)[0]?.id === 'founding' ? 'founding' : c));
    });
    return () => {
      cancelled = true;
    };
  }, [client, session, checkout]);

  if (!client || (ready && !session)) {
    // Signed out with a plan in the link: remember it through sign-in.
    if (client && askedPlan) savePendingPlan(askedPlan);
    return <Navigate to="/" replace />;
  }

  async function go(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  if (!m) {
    return (
      <div className="membership stack">
        <p className="muted" role="status">
          {waiting ? 'Confirming your membership…' : 'One moment…'}
        </p>
        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (isMember(m)) {
    return (
      <div className="membership stack">
        <p className="marker">
          <i>Membership</i>
        </p>
        <h1 className="h-serif">{checkout === 'success' ? 'Welcome. You’re a member.' : 'You’re a member.'}</h1>
        <div className="bar" aria-hidden="true" />
        <p className="lede">{describeMembership(m)}</p>
        <p className="muted">Thank you for praying with Scepter. Your daily prayer, journal and night prayer are all yours.</p>
        <Link to="/" className="btn btn--primary btn--block">
          Back to today
        </Link>
        {m.status !== 'gift' ? (
          <Button variant="quiet" disabled={busy} onClick={() => go(() => openPortal(client))}>
            Manage or cancel membership
          </Button>
        ) : null}
        <p className="fine">
          <Link to="/gift">Give Scepter to a mom</Link>
        </p>
        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (!counted.current) {
    counted.current = true;
    countPaywallView(client); // anonymous: how many see the prices (Barbara, 2026-12-08)
  }
  const plans = offeredPlans(foundingLeft);
  const founding = plans.some((p) => p.id === 'founding');
  // She came from a founding link (/join, an email), but the founding spots are gone (Barbara, 2026-12-09).
  const foundingClosed = askedPlan === 'founding' && foundingLeft !== null && !founding && !churchYear;
  const trial = !m.hadTrial ? plans.find((p) => p.id === choice)?.trialDays ?? 0 : 0;

  return (
    <div className="membership stack">
      <p className="marker">
        <i>Membership</i>
      </p>
      {waiting ? (
        <p className="muted" role="status">
          Confirming your membership… this usually takes a few seconds.
        </p>
      ) : null}
      <h1 className="h-serif">Keep praying with Scepter.</h1>
      <div className="bar" aria-hidden="true" />
      {foundingClosed ? (
        <p className="body" role="status">
          All founding spots have been claimed. Thank you for being here. Here’s our regular membership.
        </p>
      ) : null}
      {checkout === 'cancelled' ? (
        <p className="notice">No problem. Nothing was charged.</p>
      ) : (
        <p className="lede">
          {m.prayersUsed > 0
            ? 'Membership keeps a prayer written for you each morning, a private journal, and calm at night.'
            : 'A prayer written for you each morning, a private journal, and calm at night.'}
        </p>
      )}

      <div className="choice-group__list plans" role="group" aria-label="Choose a plan">
        {plans.map((p) => (
          <div key={p.id} className={`plan-option${p.interval === 'year' ? ' plan-option--best' : ''}`}>
            <Choice
              label={planLabel(p)}
              tag={p.interval === 'year' ? 'Best value' : undefined}
              hint={planHint(p)}
              selected={choice === p.id}
              onToggle={() => setChoice(p.id)}
            />
          </div>
        ))}
      </div>

      <Button block disabled={busy} onClick={() => go(() => startCheckout(client, choice))}>
        {busy ? 'Opening secure checkout…' : trial > 0 ? `Start your ${trial}-day free trial` : 'Continue to payment'}
      </Button>
      <ul className="plain-list membership__promises fine">
        {trial > 0 ? <li>You won’t be charged during the {trial}-day free trial.</li> : null}
        {founding ? (
          <li>
            Your founding price stays {priceLine(PLANS.founding)} as long as your membership stays active. If you cancel, rejoining is at
            the current price.
          </li>
        ) : null}
        <li>You can cancel anytime from Settings, and keep access until the end of what you’ve paid for.</li>
        <li>If your membership ever ends, you can still read and delete your journal entries.</li>
        <li>Payments are handled securely by Stripe. Scepter never sees your card number.</li>
      </ul>
      <p className="fine">
        Have a gift or church code? <Link to="/redeem">Enter it here</Link>. Want to bless another mom? <Link to="/gift">Give Scepter</Link>.
      </p>
      {error ? (
        <p className="notice" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** "Yearly · $39.99/year" / "Monthly · $9.99/month" */
function planLabel(p: Plan): string {
  return `${p.interval === 'year' ? 'Yearly' : 'Monthly'} · ${priceLine(p)}`;
}

/** "About $3.33 a month." (+ the founding note) / "Billed monthly. Cancel anytime." */
function planHint(p: Plan): string {
  if (p.interval === 'month') return p.note;
  const each = `About ${perMonth(p)} a month.`;
  return p.id === 'founding' ? `${each} ${p.note}` : each;
}
