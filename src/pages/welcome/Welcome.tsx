import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Checkbox, Choice, ChoiceGroup, Scripture, TextField } from '../../components';
import { ConsentDetails } from '../../components/ConsentDetails';
import { CrisisLine } from '../../components/CrisisLine';
import { OwnWords } from '../../components/OwnWords';
import { SupportLine } from '../../components/SupportLine';
import { Wordmark } from '../../components/Wordmark';
import { useAuth } from '../../auth/AuthProvider';
import { CATEGORIES, GROUP_TITLES, type CategoryGroup } from '../../data/categories';
import { CONSENT_CHECKBOX, CONSENT_TITLE, CONSENT_VERSION, CONSENT_WITHOUT } from '../../data/consent';
import { NOT_A_PERSON } from '../../data/disclosures';
import { localDate } from '../../lib/dates';
import { errorDetail } from '../../lib/errors';
import { fetchPrayerFor, offlinePrayer, requestPrayer, type Prayer } from '../../lib/prayer';
import { topicHasVerses, useVerseReview } from '../../lib/verseRemovals';
import { REVEAL, afterDelay, lineDelay, prayerLines } from '../../lib/prayerReveal';
import {
  MAX_CHILDREN,
  cleanChildrenNames,
  completeOnboarding,
  deviceTimeZone,
  giveHealthConsent,
  hasConsent,
  saveChildrenNames,
  saveFirstName,
  setPersonalization,
} from '../../lib/profile';
import {
  DEFAULT_MORNING,
  answerOffer,
  formatReminderTime,
  isAppleMobile,
  offerDue,
  offerLater,
  pushSupported,
  remindersOn,
  setReminder,
} from '../../lib/reminders';
import type { ReturnState, SupportState } from '../../lib/safety';
import { WELCOME, clearWelcome, progressIndex, readWelcome, saveWelcome, type WelcomeState, type WelcomeStep } from '../../lib/welcome';
import { ConsentInvite } from '../Consent';
import { InkLines } from '../today/PrayerCard';
import { OrbRelease, PrayerWait } from '../today/PrayerWait';
import '../../styles/welcome.css';
import { emailUpdatesSent, sendEmailUpdates } from '../../lib/emailUpdates';

/** Her choices while she is on the support screen (same key as Today), so "I'm safe, take me back" can continue. */
const PENDING_KEY = 'scepter.pendingPrayer';

type Phase = 'ask' | 'praying' | 'failed';
type Sheet = 'hidden' | 'ask' | 'working' | 'on' | 'denied' | 'error' | 'continue';

const topicNames = (ids: string[]) => ids.map((id) => CATEGORIES.find((c) => c.id === id)?.label).filter(Boolean).join(' · ');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The first-time welcome (Barbara, 2026-12-08; approved demo): Welcome → name → "Hi, Barbara." → her children's
 * first names (optional; Barbara, 2026-12-11) → our promise and
 * the health data consent (required before any typed words, SAFETY AND LEGAL) → journal personalization →
 * what's on your heart → her first prayer → a gentle reminder. Plays once, after sign-in; resumes where she left off.
 */
export function Welcome({ onDone }: { onDone: () => void }) {
  useVerseReview(); // topics appear as Barbara approves their verses
  const { client, session, profile, setProfile } = useAuth();
  const navigate = useNavigate();
  const safeReturn = Boolean((useLocation().state as Partial<ReturnState> | null)?.safeReturn);
  const userId = session?.user.id ?? '';
  const date = useMemo(() => localDate(), []);

  const [state, setState] = useState<WelcomeState>(() => readWelcome(userId) ?? { user: userId, step: 'welcome', picked: [] });
  useEffect(() => saveWelcome(state), [state]);
  const { step, picked } = state;
  const preview = Boolean(state.preview);
  const go = (next: WelcomeStep) => setState((s) => ({ ...s, step: next }));
  const setPicked = (next: string[]) => setState((s) => ({ ...s, picked: next }));

  const [name, setName] = useState(profile?.first_name ?? '');
  const [kids, setKids] = useState<string[]>(() => (profile?.children_names?.length ? profile.children_names : ['']));
  const shown = name.trim() || profile?.first_name || '';
  const [agreed, setAgreed] = useState(hasConsent(profile));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>('ask');
  const [prayer, setPrayer] = useState<Prayer | null>(null);
  const [release, setRelease] = useState<{ x: number; y: number; size: number } | null>(null);
  const [sheet, setSheet] = useState<Sheet>('hidden');
  const orbRef = useRef<HTMLDivElement>(null);
  const last = useRef<{ categories: string[]; words: string }>({ categories: [], words: '' });
  const titleRef = useRef<HTMLElement | null>(null);
  const focusHere = (el: HTMLElement | null) => {
    titleRef.current = el;
  };

  // A new screen: move focus to its question (screen readers announce it) and start at the top.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    document.querySelector('.welcome')?.scrollTo?.(0, 0);
  }, [step, phase]);

  // "Hi, Barbara." moves on by itself after about 4 seconds (or on a tap).
  useEffect(() => {
    if (step !== 'hello') return;
    const t = setTimeout(() => go('children'), WELCOME.helloMs);
    return () => clearTimeout(t);
  }, [step]);

  // Back after closing Scepter while her prayer was being written, or after it arrived: show it.
  useEffect(() => {
    if ((step !== 'heart' && step !== 'prayer') || prayer || !client) return;
    let live = true;
    fetchPrayerFor(client, userId, date)
      .then((p) => {
        if (!live) return;
        if (p && (step === 'prayer' || !preview)) show(p, false);
        else if (step === 'prayer') show(preview ? offlinePrayer(picked, date, false) : null, false);
      })
      .catch(() => live && step === 'prayer' && go('heart'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from the support screen ("I'm safe, take me back"): continue to her prayer without the sentence.
  useEffect(() => {
    if (!safeReturn || step !== 'heart') return;
    let pending: { date?: string; categories?: string[] } | null = null;
    try {
      pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null');
      sessionStorage.removeItem(PENDING_KEY);
    } catch {
      /* nothing pending */
    }
    if (pending?.date === date && Array.isArray(pending.categories)) pray(pending.categories, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeReturn]);

  // About 5 seconds after her prayer appears (and after its last line has settled), the reminder card slides up.
  useEffect(() => {
    if (step !== 'prayer' || !prayer) return;
    const lines = prayerLines(prayer.prayer).length;
    const settled = (lineDelay(Math.max(0, lines - 1)) + 1.2) * 1000;
    const t = setTimeout(
      () => {
        if (preview) return setSheet('ask');
        if (!offerDue() || !(pushSupported() || isAppleMobile())) return setSheet('continue');
        remindersOn().then((on) => setSheet(on ? 'continue' : 'ask'));
      },
      Math.max(WELCOME.sheetAfterMs, settled + WELCOME.sheetAfterLastLineMs),
    );
    return () => clearTimeout(t);
  }, [step, prayer, preview]);

  function show(p: Prayer | null, reveal: boolean) {
    if (!p) {
      go('heart');
      return;
    }
    if (reveal) {
      const orb = orbRef.current?.getBoundingClientRect();
      if (orb && orb.width) setRelease({ x: orb.left, y: orb.top, size: orb.width });
    }
    setPrayer(p);
    setPhase('ask');
    go('prayer');
  }

  /** Done: Today takes over (with her prayer on it). The replay saves nothing and goes home. */
  function finish() {
    clearWelcome();
    if (preview) navigate('/', { replace: true });
    onDone();
  }

  async function saveName(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    go('hello');
    if (preview || !client) return;
    // Saved now; if this doesn't reach the server, it is saved again with her first prayer.
    saveFirstName(client, userId, name)
      .then((p) => {
        setProfile(p);
        // Her first name on our email list too, if she asked for emails at sign-in.
        if (emailUpdatesSent()) sendEmailUpdates(client, false).catch(() => {});
      })
      .catch((err) => console.warn(errorDetail(err)));
  }

  /** Her children's first names: saved now (optional), and again with her first prayer. */
  function saveChildren(e: FormEvent, skip = false) {
    e.preventDefault();
    const names = skip ? [] : cleanChildrenNames(kids);
    go('promise');
    if (preview || !client) return;
    if (!names.length && !profile?.children_names?.length) return;
    saveChildrenNames(client, userId, names)
      .then(setProfile)
      .catch((err) => console.warn(errorDetail(err)));
  }

  async function saveConsent() {
    if (!agreed) {
      go('heart'); // Without consent, personalization (which reads her journal) isn't offered.
      return;
    }
    if (preview || hasConsent(profile) || !client) {
      go('journal');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setProfile(await giveHealthConsent(client, userId, CONSENT_VERSION));
      go('journal');
    } catch (e) {
      console.warn(errorDetail(e));
      setError('We couldn’t save that just now. Please check your connection and tap again.');
    } finally {
      setBusy(false);
    }
  }

  async function personalize(on: boolean) {
    if (preview || !client) {
      go('heart');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setProfile(await setPersonalization(client, userId, on));
      go('heart');
    } catch (e) {
      console.warn(errorDetail(e));
      setError('We couldn’t save that just now. Please check your connection and tap again.');
    } finally {
      setBusy(false);
    }
  }

  async function pray(categories = picked, words = note) {
    if (!client || !session || !categories.length) return;
    last.current = { categories, words };
    setError(null);
    setRelease(null);
    setPhase('praying');
    const celebration = categories.some((id) => CATEGORIES.find((c) => c.id === id)?.group === 'celebrating');

    if (preview) {
      await wait(WELCOME.previewWaitMs);
      const today = await fetchPrayerFor(client, userId, date).catch(() => null);
      show(today ?? offlinePrayer(categories, date, celebration), true);
      return;
    }

    // Her answers are saved first, so she is set up even if she closes Scepter while the prayer is written.
    let current = profile;
    try {
      current = await completeOnboarding(client, userId, {
        first_name: shown,
        heart_categories: categories,
        children_names: profile?.children_names?.length ? profile.children_names : cleanChildrenNames(kids),
        reminder_time: (profile?.reminder_time ?? DEFAULT_MORNING).slice(0, 5),
        timezone: deviceTimeZone(),
        personalization_enabled: Boolean(profile?.personalization_enabled),
        health_consent: null, // given on its own screen (and kept as it is)
      });
      setProfile(current);
    } catch (e) {
      console.warn(errorDetail(e));
      setError('We couldn’t save that just now. Please check your connection and tap again.');
      setPhase('ask');
      return;
    }

    const started = Date.now();
    let result: Awaited<ReturnType<typeof requestPrayer>>;
    try {
      result = await requestPrayer(client, { userId, categories, note: hasConsent(current) ? words : '', date, celebration });
    } catch {
      setPhase('failed');
      return;
    }
    const rest = REVEAL.minWaitMs - (Date.now() - started);
    if (rest > 0 && result.status === 'ok') await wait(rest);
    if (result.status === 'crisis') {
      // Level 2: pause for the support screen. Her sentence is not kept.
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ date, categories }));
      } catch {
        /* she can simply pray again */
      }
      setNote('');
      setPhase('ask');
      const s: SupportState = { fromCrisis: true, returnTo: '/' };
      navigate('/support', { state: s });
      return;
    }
    if (result.status === 'paywall') {
      clearWelcome();
      onDone();
      navigate('/membership');
      return;
    }
    if (result.status === 'unavailable') {
      setPhase('failed'); // no approved verse yet: never an unreviewed one
      return;
    }
    show(result.prayer, true);
  }

  async function remindYes() {
    if (preview || !client) return finish();
    setSheet('working');
    const result = await setReminder(client, userId, 'morning', true, Boolean(profile?.evening_reminder));
    if (result === 'home-screen') {
      clearWelcome();
      onDone();
      navigate('/home-screen', { state: { from: '/' } });
      return;
    }
    if (result === 'on') {
      answerOffer();
      if (profile) setProfile({ ...profile, morning_reminder: true });
      setSheet('on');
      return;
    }
    setSheet(result === 'denied' ? 'denied' : 'error');
  }

  function remindLater() {
    if (!preview) offerLater();
    finish();
  }

  // ----- Screens -----

  let body: ReactNode;
  if (phase === 'praying') {
    body = <PrayerWait orbRef={orbRef} title="Writing your first prayer…" />;
  } else if (phase === 'failed') {
    body = (
      <div className="prayer-wait">
        <div className="prayer-orb" aria-hidden="true" />
        <div className="prayer-wait__words" role="status">
          <p className="prayer-wait__title">Your prayer couldn’t be written just now.</p>
          <p className="prayer-wait__hint">Nothing is lost. Let’s try once more.</p>
        </div>
        <Button onClick={() => pray(last.current.categories, last.current.words)}>Try again</Button>
      </div>
    );
  } else if (step === 'welcome') {
    body = (
      <div className="welcome__step welcome__step--center">
        <h1 className="h1 w-in" tabIndex={-1} ref={focusHere}>
          A quiet place to pray, <em>made for you.</em>
        </h1>
        <p className="lede welcome__lede w-in w-in--2">Personal prayers, a journal that’s yours, and a moment of rest at night.</p>
        <p className="fine w-in w-in--2">Setup takes about a minute.</p>
        <div className="w-in w-in--3">
          <Button onClick={() => go('name')}>Begin</Button>
        </div>
      </div>
    );
  } else if (step === 'name') {
    body = (
      <form className="welcome__step welcome__step--center welcome__step--loose" onSubmit={saveName} noValidate>
        <h2 className="h-serif w-in" tabIndex={-1} ref={focusHere}>
          What should we <em>call you?</em>
        </h2>
        <div className="w-in w-in--2">
          <TextField
            label="Your first name"
            autoComplete="given-name"
            maxLength={60}
            placeholder="Barbara"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="w-in w-in--3">
          <Button type="submit" disabled={!name.trim()}>
            Continue
          </Button>
        </div>
      </form>
    );
  } else if (step === 'hello') {
    body = (
      <div
        className="welcome__hello"
        onClick={() => go('children')}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && go('children')}
        role="button"
        tabIndex={0}
        aria-label={`Hi, ${shown}. We’re so glad you’re here. Tap to continue.`}
      >
        <h1 className="h1 welcome__hi" tabIndex={-1} ref={focusHere}>
          Hi, <em>{shown}</em>
          <span className="wordmark__dot">.</span>
        </h1>
        <div className="welcome__gilt" aria-hidden="true" />
        <p className="welcome__glad">We’re so glad you’re here.</p>
      </div>
    );
  } else if (step === 'children') {
    const filled = cleanChildrenNames(kids).length > 0;
    body = (
      <form className="welcome__step welcome__step--center welcome__step--loose" onSubmit={(e) => saveChildren(e)} noValidate>
        <h2 className="h-serif w-in" tabIndex={-1} ref={focusHere}>
          Who are your <em>children?</em>
        </h2>
        <p className="body w-in w-in--2">We’ll pray for them by name in your morning prayers.</p>
        <div className="welcome__kids w-in w-in--2">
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
            <button type="button" className="btn btn--quiet" onClick={() => setKids((all) => [...all, ''])}>
              Add another child
            </button>
          ) : null}
        </div>
        <div className="welcome__actions w-in w-in--3">
          <Button type="submit" disabled={!filled}>
            Continue
          </Button>
          <Button variant="secondary" onClick={(e) => saveChildren(e, true)}>
            Skip
          </Button>
        </div>
        <p className="fine w-in w-in--3">First names only. They’re used only inside your prayers and never shown anywhere else.</p>
      </form>
    );
  } else if (step === 'promise') {
    body = (
      <div className="welcome__step welcome__step--center">
        <StepMarker n={2} label="Our promise" />
        <h2 className="h-serif w-in" tabIndex={-1} ref={focusHere}>
          Our promise <em>to you.</em>
        </h2>
        <ol className="promises w-in w-in--2">
          <li>
            <strong>Your journal is yours alone.</strong>
            <span>No one at Scepter can read it. Not even us.</span>
          </li>
          <li>
            <strong>We never sell your data.</strong>
            <span>Not to advertisers, not to anyone.</span>
          </li>
          <li>
            <strong>You choose what shapes your prayers.</strong>
            <span>Personalization from your journal is off unless you turn it on, and you can lock any entry.</span>
          </li>
        </ol>
        <p className="body w-in w-in--2">{NOT_A_PERSON}</p>
        <p className="fine w-in w-in--3">
          {/* A new tab, so she keeps her place here. */}
          Read more: <LegalLink path="safety">How Scepter keeps you safe</LegalLink> · <LegalLink path="privacy">Privacy Policy</LegalLink> ·{' '}
          <LegalLink path="terms">Terms</LegalLink>
        </p>
        <div className="w-in w-in--3">
          <Button onClick={() => go('consent')}>Continue</Button>
        </div>
      </div>
    );
  } else if (step === 'consent') {
    body = (
      <div className="welcome__step">
        <StepMarker n={2} label="Your words" />
        <h2 className="h-serif w-in" tabIndex={-1} ref={focusHere}>
          {CONSENT_TITLE}
        </h2>
        <div className="w-in w-in--2 stack">
          <ConsentDetails />
          <div className="choice-group__list">
            <Checkbox label={CONSENT_CHECKBOX} checked={agreed} onChange={setAgreed} />
          </div>
          {agreed ? null : <p className="fine">{CONSENT_WITHOUT}</p>}
        </div>
        <Notice error={error} />
        <div className="w-in w-in--3">
          <Button onClick={saveConsent} disabled={busy}>
            {busy ? 'Saving…' : 'Continue'}
          </Button>
        </div>
      </div>
    );
  } else if (step === 'journal') {
    body = (
      <div className="welcome__step welcome__step--center">
        <StepMarker n={2} label="Your journal" />
        <h2 className="h-serif w-in" tabIndex={-1} ref={focusHere}>
          Should your prayers learn from <em>your journal?</em>
        </h2>
        <p className="body w-in w-in--2">
          If you say yes, your prayers can reflect the themes you write about. Your words are never quoted back, and you can lock any entry.
        </p>
        <Notice error={error} />
        <div className="welcome__actions w-in w-in--3">
          <Button onClick={() => personalize(true)} disabled={busy}>
            Yes, personalize
          </Button>
          <Button variant="secondary" onClick={() => personalize(false)} disabled={busy}>
            Not now
          </Button>
        </div>
        <p className="fine w-in w-in--3">You can change this anytime in Settings.</p>
      </div>
    );
  } else if (step === 'heart') {
    const groups: CategoryGroup[] = ['carrying', 'celebrating']; // the same list as Today
    const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
    body = (
      <form
        className="welcome__step"
        onSubmit={(e) => {
          e.preventDefault();
          pray(picked.filter(topicHasVerses));
        }}
      >
        <StepMarker n={3} label="Today" />
        <h2 className="h-serif w-in" tabIndex={-1} ref={focusHere}>
          {shown}, what’s on your heart <em>today?</em>
        </h2>
        <div className="w-in w-in--2">
          {CATEGORIES.some((c) => topicHasVerses(c.id)) ? null : (
            <p className="muted">Today’s prayers are still being prepared. Please come back a little later.</p>
          )}
          {groups.map((g) => {
            const items = CATEGORIES.filter((c) => c.group === g && topicHasVerses(c.id)); // approved verses only
            return items.length ? (
              <ChoiceGroup key={g} title={GROUP_TITLES[g]}>
                {items.map((c) => (
                  <Choice key={c.id} label={c.label} selected={picked.includes(c.id)} onToggle={() => toggle(c.id)} />
                ))}
              </ChoiceGroup>
            ) : null;
          })}
        </div>
        <div className="w-in w-in--2">
          {hasConsent(profile) || (preview && agreed) ? (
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
        </div>
        <Notice error={error} />
        <div className="w-in w-in--3">
          <Button type="submit" disabled={!picked.length}>
            Pray
          </Button>
        </div>
      </form>
    );
  } else if (prayer) {
    const lines = prayerLines(prayer.prayer).length;
    body = (
      <div className="welcome__prayer">
        {release ? <OrbRelease at={release} /> : null}
        <p className="marker welcome__label" tabIndex={-1} ref={focusHere}>
          Your first prayer · <i>{topicNames(prayer.categories.length ? prayer.categories : picked) || 'Today'}</i>
        </p>
        <InkLines text={prayer.prayer} />
        <div className="welcome__after" style={{ animationDelay: `${afterDelay(lines)}s` }}>
          <Scripture text={prayer.verse_text} reference={prayer.verse_ref} />
          {prayer.source === 'ai' ? <p className="fine ai-note">Written with AI, grounded in Scripture.</p> : null}
          {prayer.safety_level === 1 && prayer.id ? <SupportLine itemId={`prayer:${prayer.id}`} /> : null}
          {preview ? null : <OwnWords prayer={prayer} />}
        </div>
      </div>
    );
  }

  if (!body) {
    body = (
      <p className="muted welcome__step" role="status">
        One moment…
      </p>
    );
  }

  const dot = progressIndex(phase === 'praying' || phase === 'failed' ? 'heart' : step);
  const time = formatReminderTime(profile?.reminder_time ?? DEFAULT_MORNING);

  return (
    <div className={`welcome welcome--${phase === 'ask' ? step : phase}`}>
      <div className="welcome__glow" aria-hidden="true" />
      <div className="welcome__head">
        <Wordmark asLink={false} />
        <div className="welcome__progress" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`welcome__line${i <= dot ? ' is-done' : ''}${i === dot ? ' is-now' : ''}`} />
          ))}
        </div>
      </div>
      <div className="welcome__body">{body}</div>
      <div className="welcome__foot">
        <CrisisLine />
      </div>

      {step === 'prayer' && sheet !== 'hidden' ? (
        sheet === 'continue' ? (
          <div className="welcome__sheet welcome__sheet--quiet">
            <div className="welcome__sheet-inner">
              <div>
                <Button onClick={finish}>Continue</Button>
              </div>
            </div>
          </div>
        ) : (
          <section className="welcome__sheet" aria-labelledby="welcome-reminder">
            <div className="welcome__sheet-inner">
            {sheet === 'on' ? (
              <>
                <h2 className="h-serif welcome__sheet-title" id="welcome-reminder" role="status">
                  Your reminder is set. <em>See you in the morning.</em>
                </h2>
                <div>
                  <Button onClick={finish}>Continue</Button>
                </div>
              </>
            ) : sheet === 'denied' ? (
              <>
                <p className="body" id="welcome-reminder" role="status">
                  No reminders, then. If you change your mind, you can allow them in your phone’s Settings, then in Scepter’s Settings.
                </p>
                <div>
                  <Button onClick={finish}>Continue</Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="h-serif welcome__sheet-title" id="welcome-reminder">
                  Want a gentle reminder <em>tomorrow morning?</em>
                </h2>
                <p className="body">One quiet note at {time} when your prayer is ready. Change the time or turn it off anytime.</p>
                {sheet === 'error' ? (
                  <p className="notice" role="alert">
                    The reminder couldn’t be set just now. Please try again in a moment.
                  </p>
                ) : null}
                <div className="welcome__actions">
                  <Button onClick={remindYes} disabled={sheet === 'working'}>
                    {sheet === 'working' ? 'One moment…' : 'Yes, remind me'}
                  </Button>
                  <Button variant="secondary" onClick={remindLater} disabled={sheet === 'working'}>
                    Not now
                  </Button>
                </div>
              </>
            )}
            </div>
          </section>
        )
      ) : null}
    </div>
  );
}

function StepMarker({ n, label }: { n: number; label: string }) {
  return (
    <p className="marker w-in">
      Step {n} · <i>{label}</i>
    </p>
  );
}

function Notice({ error }: { error: string | null }) {
  return error ? (
    <div role="alert">
      <p className="notice">{error}</p>
    </div>
  ) : null;
}

function LegalLink({ path, children }: { path: string; children: ReactNode }) {
  return (
    <a href={`${import.meta.env.BASE_URL}${path}`} target="_blank" rel="noopener">
      {children}
    </a>
  );
}
