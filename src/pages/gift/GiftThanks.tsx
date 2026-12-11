import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Wordmark } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { fetchGiftCard, type GiftCard } from '../../lib/gifts';
import { giftShareLink, redeemLink } from '../../../supabase/functions/_shared/gifts.ts';
import { appUrl } from '../../lib/supabase';
import versesFile from '../../data/verses.json';

/** Hebrews 4:16 from the World English Bible file, word for word (the printed gift page's closing verse). */
const COME_BOLDLY = (versesFile.verses as Record<string, string>)['HEB 4:16'];

const POLL_MS = 2000;
const POLL_TRIES = 15;

/** The message sent with a shared gift (Barbara, 2026-12-11); the link follows it as a preview card. */
export function giftMessage(card: Pick<GiftCard, 'code' | 'recipientName' | 'message'>): string {
  const name = card.recipientName?.trim();
  return [
    `${name ? `${name}, I` : 'I'}’m giving you a year of Scepter: a prayer written for you each morning, a private journal, and calm at night.`,
    card.message?.trim() ?? '',
    `Your gift code: ${card.code}`,
    'Tap the link to begin. No card needed.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** After paying: the gift card, ready to print or share. */
export function GiftThanks() {
  const { client } = useAuth();
  const [params] = useSearchParams();
  const sessionId = params.get('session_id') ?? '';
  const [card, setCard] = useState<GiftCard | null>(null);
  const [state, setState] = useState<'waiting' | 'ready' | 'slow' | 'missing'>('waiting');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (!client || !sessionId) {
      setState('missing');
      return;
    }
    let cancelled = false;
    let tries = 0;
    const load = async () => {
      try {
        const c = await fetchGiftCard(client, sessionId);
        if (cancelled) return;
        if (c) {
          setCard(c);
          setState('ready');
        } else if (++tries < POLL_TRIES) setTimeout(load, POLL_MS);
        else setState('slow');
      } catch {
        if (!cancelled) setState(++tries < 3 ? 'waiting' : 'missing');
        if (!cancelled && tries < 3) setTimeout(load, POLL_MS);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [client, sessionId]);

  if (state === 'missing') {
    return (
      <div className="stack">
        <h1 className="h2">We couldn’t find this gift.</h1>
        <p className="muted">
          If you paid, your gift code is in your email. If it hasn’t arrived within an hour, please write to scepter.mom.app@gmail.com and we’ll help.
        </p>
        <Link to="/gift" className="btn btn--secondary btn--block">
          Back to gifts
        </Link>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="stack">
        <p className="muted" role="status">
          {state === 'slow'
            ? 'Your payment is still being confirmed. Your gift code will arrive by email shortly, or reload this page in a minute.'
            : 'Preparing your gift card…'}
        </p>
      </div>
    );
  }

  const link = redeemLink(appUrl(), card.code);
  const site = link.replace(/^https?:\/\//, '').replace(/\?.*$/, '');
  const shareLink = giftShareLink(appUrl(), card.code);
  const shareText = giftMessage(card);
  async function share() {
    try {
      if (navigator.share) {
        // Text plus the link: Messages and Mail show the link as a square preview card.
        await navigator.share({ title: 'A gift for you', text: shareText, url: shareLink });
        return;
      }
    } catch {
      return; // she closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n\n${shareLink}`);
      setCopied('Copied. Paste it into a message to her.');
    } catch {
      setCopied('Copy the code above by hand.');
    }
  }

  return (
    <div className="gift-thanks stack">
      <div className="no-print stack">
        <p className="marker">
          <i>Thank you</i>
        </p>
        <h1 className="h-serif">Your gift is ready.</h1>
        <p className="muted">We’ve also emailed you the code, so you can give it whenever you like.</p>
      </div>

      <article className="gift-card no-print" aria-label="Gift card">
        <Wordmark />
        <p className="gift-card__title">{card.recipientName ? `For ${card.recipientName}` : 'For you'}</p>
        <p className="gift-card__lede">A year of Scepter: a prayer each morning, a private journal, and calm at night.</p>
        {card.message ? <p className="gift-card__message">{card.message}</p> : null}
        <div className="gift-card__code">
          <span className="gift-card__label">Gift code</span>
          <span className="gift-card__value">{card.code}</span>
        </div>
        <p className="gift-card__how">
          To begin, open <strong>{link.replace(/^https?:\/\//, '').replace(/\?.*$/, '')}</strong>, sign in with your email, and enter this code. No card needed.
        </p>
        <p className="gift-card__verse">
          <i>Come boldly.</i> Hebrews 4:16
        </p>
      </article>

      <GiftPrintPage card={card} site={site} />

      <div className="no-print stack">
        <Button block onClick={() => window.print()}>
          Print the card
        </Button>
        <Button variant="secondary" block onClick={share}>
          Share with her
        </Button>
        {copied ? (
          <p className="fine" role="status">
            {copied}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The printed gift (Barbara, 2026-12-11): a whole page, made only for paper and "Save as PDF". Hidden on screen;
 * when printing, it is the only thing on the page. Plain block layout, one page, so every browser (iPad Safari too) prints it.
 */
function GiftPrintPage({ card, site }: { card: GiftCard; site: string }) {
  return (
    <section className="gift-print" aria-hidden="true">
      <div className="gift-print__frame">
        <p className="gift-print__mark">
          Scepter<span className="gift-print__dot">.</span>
        </p>
        <p className="gift-print__kicker">A gift for</p>
        <p className="gift-print__name">{card.recipientName?.trim() || 'you'}</p>
        <p className="gift-print__lede">
          A year of Scepter: a prayer written for you each morning, a private journal, and calm at night.
        </p>
        {card.message ? <p className="gift-print__message">{card.message}</p> : null}
        <div className="gift-print__code">
          <p className="gift-print__label">Your gift code</p>
          <p className="gift-print__value">{card.code}</p>
        </div>
        <p className="gift-print__label gift-print__label--how">To begin</p>
        <ol className="gift-print__steps">
          <li>
            On your phone, open <strong>{site}</strong>
          </li>
          <li>Sign in with your email</li>
          <li>Enter the code above. No card needed.</li>
        </ol>
        {COME_BOLDLY ? (
          <div className="gift-print__verse">
            <p className="gift-print__verse-text">{COME_BOLDLY}</p>
            <p className="gift-print__verse-ref">Hebrews 4:16 · World English Bible</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
