import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Choice, ChoiceGroup, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { CATEGORIES, GROUP_TITLES, type CategoryGroup } from '../../data/categories';
import { greetingFor } from '../../lib/greeting';
import { localDate } from '../../lib/dates';
import { fetchPrayerFor, requestPrayer, type Prayer } from '../../lib/prayer';
import { topicHasVerses, useVerseReview } from '../../lib/verseRemovals';
import { PrayerCard } from './PrayerCard';
import { OrbRelease, PrayerWait } from './PrayerWait';
import { REVEAL } from '../../lib/prayerReveal';
import { ReminderOffer } from './ReminderOffer';
import { fetchMembership, freeLeft, freeWords, isMember, type Membership } from '../../lib/membership';
import type { ReturnState, SupportState } from '../../lib/safety';
import { hasConsent } from '../../lib/profile';
import { ConsentInvite } from '../Consent';
import { RecapCard } from '../recap/RecapCard';
import { isNightHours } from '../../data/nightPrayers';

/** Her choices while she is on the support screen, so "I'm safe, take me back" can continue. */
const PENDING_KEY = 'scepter.pendingPrayer';

type Phase = 'loading' | 'ask' | 'praying' | 'done' | 'failed';

/** Signed-in home: today's prayer, or the question that leads to it. */
export function Today() {
  const { client, session, profile } = useAuth();
  useVerseReview(); // topics appear as Barbara approves their verses
  const navigate = useNavigate();
  const safeReturn = Boolean((useLocation().state as Partial<ReturnState> | null)?.safeReturn);
  const date = useMemo(() => localDate(), []);
  const [phase, setPhase] = useState<Phase>('loading');
  const [prayer, setPrayer] = useState<Prayer | null>(null);
  // Pre-filled from her last choice.
  const [picked, setPicked] = useState<string[]>(() => (profile?.heart_categories ?? []).filter((c) => CATEGORIES.some((x) => x.id === c)));
  const [note, setNote] = useState('');
  const [membership, setMembership] = useState<Membership | null>(null);
  // Just written: the prayer settles in line by line, and the orb opens outward from where it was.
  const [reveal, setReveal] = useState(false);
  const [release, setRelease] = useState<{ x: number; y: number; size: number } | null>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const last = useRef<{ categories: string[]; words: string }>({ categories: [], words: '' });

  useEffect(() => {
    if (!client || !session) return;
    let cancelled = false;
    fetchMembership(client, session.user.id).then((m) => !cancelled && setMembership(m), () => {});
    fetchPrayerFor(client, session.user.id, date)
      .then((p) => {
        if (cancelled) return;
        setPrayer(p);
        setPhase(p ? 'done' : 'ask');
      })
      .catch(() => !cancelled && setPhase('ask'));
    return () => {
      cancelled = true;
    };
  }, [client, session, date]);

  // Back from the support screen ("I'm safe, take me back"): continue to her prayer, without the
  // sentence that brought up the support screen, so it isn't shown again for the same words.
  useEffect(() => {
    if (!safeReturn || phase !== 'ask') return;
    let pending: { date?: string; categories?: string[] } | null = null;
    try {
      pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null');
      sessionStorage.removeItem(PENDING_KEY);
    } catch {
      /* nothing pending */
    }
    if (pending?.date === date && Array.isArray(pending.categories)) pray(pending.categories, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeReturn, phase]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function pray(categories = picked, words = note) {
    if (!client || !session) return;
    last.current = { categories, words };
    setReveal(false);
    setRelease(null);
    setPhase('praying');
    window.scrollTo?.({ top: 0 });
    const started = Date.now();
    const isCelebration = categories.some((id) => CATEGORIES.find((c) => c.id === id)?.group === 'celebrating');
    let result: Awaited<ReturnType<typeof requestPrayer>>;
    try {
      result = await requestPrayer(client, { userId: session.user.id, categories, note: hasConsent(profile) ? words : '', date, celebration: isCelebration });
    } catch {
      setPhase('failed');
      return;
    }
    // The orb stays at least ~1.5 s, so it never flickers.
    const rest = REVEAL.minWaitMs - (Date.now() - started);
    if (rest > 0 && result.status === 'ok') await new Promise((r) => setTimeout(r, rest));
    if (result.status === 'crisis') {
      // Level 2: pause for the support screen. Her sentence is not kept.
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ date, categories }));
      } catch {
        /* she can simply pray again */
      }
      setNote('');
      setPhase('ask');
      const state: SupportState = { fromCrisis: true, returnTo: '/' };
      navigate('/support', { state });
      return;
    }
    if (result.status === 'paywall') {
      navigate('/membership');
      return;
    }
    if (result.status === 'unavailable') {
      setPhase('failed'); // no approved verse yet: never an unreviewed one
      return;
    }
    const orb = orbRef.current?.getBoundingClientRect();
    if (orb && orb.width) setRelease({ x: orb.left, y: orb.top, size: orb.width });
    setPrayer(result.prayer);
    setReveal(true);
    setPhase('done');
  }

  // 8 PM to 5 AM her time: night prayer is the main button (Barbara, 2026-12-02).
  const night = isNightHours(new Date());
  const greeting = (
    <>
      <RecapCard from="/" />
      <h1 className="h-serif today__greeting">
        {greetingFor()}, {profile?.first_name}.
      </h1>
      {night ? (
        <Link to="/night" className="today__night">
          <span className="today__night-title">Night prayer</span>
          <span className="today__night-hint">Lay it down. It will be read aloud.</span>
        </Link>
      ) : null}
    </>
  );

  if (phase === 'loading') {
    return (
      <div className="today stack">
        {greeting}
        <p className="muted" role="status">
          One moment…
        </p>
      </div>
    );
  }

  if (phase === 'praying') {
    return <PrayerWait orbRef={orbRef} />;
  }

  if (phase === 'failed') {
    return (
      <div className="prayer-wait">
        <div className="prayer-orb" aria-hidden="true" />
        <div className="prayer-wait__words" role="status">
          <p className="prayer-wait__title">Your prayer couldn’t be written just now.</p>
          <p className="prayer-wait__hint">Nothing is lost. Let’s try once more.</p>
        </div>
        <Button onClick={() => pray(last.current.categories, last.current.words)}>Try again</Button>
      </div>
    );
  }

  if (phase === 'done' && prayer) {
    return (
      <div className="today stack">
        {greeting}
        {release ? <OrbRelease at={release} /> : null}
        <h2 className="h-serif today__prayer-head">A prayer for today, written for you.</h2>
        <PrayerCard
          prayer={prayer}
          onChange={setPrayer}
          reveal={reveal}
          onRetry={prayer.offlineReason ? () => pray(last.current.categories.length ? last.current.categories : picked, last.current.words) : undefined}
        />
        <ReminderOffer />
        <p className="today__links">
          <Link to="/prayers" className="btn btn--quiet">
            My saved prayers
          </Link>
          <Link to="/wisdom" className="btn btn--quiet">
            Ask for wisdom
          </Link>
          {night ? null : (
            <Link to="/night" className="btn btn--quiet">
              Night prayer
            </Link>
          )}
        </p>
      </div>
    );
  }

  // Her free prayers are used up: invite her to membership instead of asking first.
  if (membership && !isMember(membership) && freeLeft(membership) === 0) {
    return (
      <div className="today stack">
        {greeting}
        <div className="bar" aria-hidden="true" />
        <p className="lede">You’ve received your free prayers.</p>
        <p className="muted">Become a member to keep receiving a prayer written for you each morning.</p>
        <Link to="/membership" className="btn btn--primary btn--block">
          See membership
        </Link>
      </div>
    );
  }

  const groups: CategoryGroup[] = ['carrying', 'celebrating'];
  // Only topics with verses Barbara approved (Barbara, 2026-12-13).
  const topics = CATEGORIES.filter((c) => topicHasVerses(c.id));
  if (!topics.length && !topicHasVerses('something-else')) {
    return (
      <div className="today stack">
        {greeting}
        <p className="muted">Today’s prayers are still being prepared. Please come back a little later.</p>
      </div>
    );
  }
  const left = membership && !isMember(membership) ? freeLeft(membership) : null;
  return (
    <form
      className="today stack"
      onSubmit={(e) => {
        e.preventDefault();
        pray(picked.filter(topicHasVerses));
      }}
    >
      {greeting}
      <h2 className="today__ask">What’s on your heart today?</h2>
      <div>
        {groups.map((g) => {
          const items = topics.filter((c) => c.group === g);
          return items.length ? (
            <ChoiceGroup key={g} title={GROUP_TITLES[g]}>
              {items.map((c) => (
                <Choice key={c.id} label={c.label} selected={picked.includes(c.id)} onToggle={() => toggle(c.id)} />
              ))}
            </ChoiceGroup>
          ) : null;
        })}
      </div>
      {hasConsent(profile) ? (
        <TextField
          label="Anything else on your heart? (optional)"
          hint="One sentence is plenty. It shapes today’s prayer and is not saved."
          maxLength={280}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      ) : (
        <ConsentInvite what="Want to add your own words to today’s prayer? First, read how we care for them." returnTo="/" />
      )}
      <Button type="submit" block>
        Pray with me
      </Button>
      {left !== null ? (
        <p className="fine">
          {freeWords(left, ' before membership')}
        </p>
      ) : null}
      <p className="today__links">
        <Link to="/prayers" className="btn btn--quiet">
          My saved prayers
        </Link>
        <Link to="/wisdom" className="btn btn--quiet">
          Ask for wisdom
        </Link>
        {night ? null : (
          <Link to="/night" className="btn btn--quiet">
            Night prayer
          </Link>
        )}
      </p>
    </form>
  );
}
