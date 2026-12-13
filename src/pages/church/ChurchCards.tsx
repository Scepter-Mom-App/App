import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button, Wordmark } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { fetchChurchCards, longDay, tokenFromHash, type ChurchCards as Cards } from '../../lib/church';
import { appUrl } from '../../lib/supabase';

/**
 * The church's printable gift cards (Barbara, 2026-12-13): one code per card, four to a page, with how to begin on the
 * existing redeem screen. Private link from the church's email; no sign-in. Codes already used are left out.
 */
export function ChurchCards() {
  const { client } = useAuth();
  const { hash } = useLocation();
  const token = tokenFromHash(hash);
  const [cards, setCards] = useState<Cards | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  useEffect(() => {
    if (!client || !token) {
      setState('missing');
      return;
    }
    let cancelled = false;
    fetchChurchCards(client, token)
      .then((c) => {
        if (cancelled) return;
        setCards(c);
        setState(c ? 'ready' : 'missing');
      })
      .catch(() => !cancelled && setState('error'));
    return () => {
      cancelled = true;
    };
  }, [client, token]);

  if (state === 'loading') {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }
  if (state !== 'ready' || !cards) {
    return (
      <div className="stack">
        <h1 className="h2">{state === 'error' ? 'We couldn’t load the cards just now.' : 'We couldn’t find these cards.'}</h1>
        <p className="muted">
          {state === 'error' ? 'Please reload the page in a moment. ' : 'Please open the link from your email again. '}
          If it still doesn’t work, write to hello@scepter.mom and we’ll help.
        </p>
      </div>
    );
  }

  const site = `${appUrl()}redeem`.replace(/^https?:\/\//, '');
  const until = longDay(cards.expiresOn);

  return (
    <div className="church-cards stack">
      <div className="no-print stack">
        <p className="marker">
          <i>{cards.churchName}</i>
        </p>
        <h1 className="h-serif">Your gift cards</h1>
        <p className="muted">
          {cards.codes.length === 0
            ? 'Every code has been used. Thank you for giving.'
            : `${cards.codes.length === 1 ? 'One card' : `${cards.codes.length} cards`}, one for each code not yet used. They print four to a page.`}
        </p>
        {cards.codes.length > 0 ? (
          <Button block onClick={() => window.print()}>
            Print the cards
          </Button>
        ) : null}
      </div>

      <ul className="church-cards__list" aria-label="Gift cards">
        {cards.codes.map((code) => (
          <li key={code} className="church-card">
            <Wordmark />
            <p className="church-card__from">A gift from {cards.churchName}</p>
            <p className="church-card__lede">A year of Scepter: a prayer written for you each morning, a private journal, and calm at night.</p>
            <div className="church-card__code">
              <span className="gift-card__label">Your gift code</span>
              <span className="church-card__value">{code}</span>
            </div>
            <p className="church-card__steps">
              <span>
                1. On your phone, open <strong>{site}</strong>
              </span>
              <span>2. Sign in with your email</span>
              <span>3. Enter this code. No card needed.</span>
            </p>
            <p className="church-card__fine">
              One free year. Use by {until}. <i>Come boldly.</i> Hebrews 4:16
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
