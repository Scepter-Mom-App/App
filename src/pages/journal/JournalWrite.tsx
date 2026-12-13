import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Choice, Scripture, TextField } from '../../components';
import { VerseWords, phraseOf, type WordRange } from '../../components/VerseWords';
import { useAuth } from '../../auth/AuthProvider';
import { localDate, longDate } from '../../lib/dates';
import { useDictation } from '../../lib/dictation';
import { useJournalDay } from '../../lib/journalDay';
import { addPrayerRequest, composeBody, createEntry, fetchJournalPrompts, saveWord, type Entry } from '../../lib/journal';
import { checkEntry } from '../../lib/entrySafety';
import { hasConsent } from '../../lib/profile';
import { fetchMembership, isMember } from '../../lib/membership';
import type { SupportState } from '../../lib/safety';
import type { EntryPrompts } from '../../data/journalPrompts';
import { AI_NOTE } from '../../data/disclosures';
import { EntryEditor } from './EntryEditor';

type Mode = 'today' | 'story' | 'free';
type Answers = { come: string; why: string; third: string; rise: string };
const EMPTY: Answers = { come: '', why: '', third: '', rise: '' };
const STEPS = ['Come', 'Linger', 'Ask', 'Rise'] as const;

const draftKey = (date: string, mode: Mode) => `scepter.journalDraft.${date}.${mode}`;

/**
 * "Come boldly" in four movements (Barbara, 2026-12-02): Come, Linger, Ask (or Thank), Rise.
 * One movement per screen. Every movement can be skipped, and one line anywhere is a complete entry.
 * Free write: a blank page with today's verse at the top.
 */
export function JournalWrite() {
  const { mode: rawMode = 'today' } = useParams();
  const mode: Mode = rawMode === 'story' || rawMode === 'free' ? rawMode : 'today';
  const { client, ready, session, profile } = useAuth();
  const navigate = useNavigate();
  // "Write back" from her Sunday look-back opens Free write with that question.
  const freePrompt = (useLocation().state as { prompt?: string } | null)?.prompt ?? 'Write freely.';
  const date = useMemo(() => localDate(), []);
  const day = useJournalDay(client, session?.user.id, date, profile?.heart_categories);
  const [prompts, setPrompts] = useState<(EntryPrompts & { source: 'ai' | 'library' }) | null>(null);
  const [member, setMember] = useState<boolean | null>(null);

  const saved = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey(date, mode)) ?? 'null') as { step: number; answers: Answers; word: WordRange | null; request: boolean; locked: boolean } | null;
    } catch {
      return null;
    }
  }, [date, mode]);
  const [step, setStep] = useState(saved?.step ?? 0);
  const [answers, setAnswers] = useState<Answers>(saved?.answers ?? EMPTY);
  const [word, setWord] = useState<WordRange | null>(saved?.word ?? null);
  const [request, setRequest] = useState(saved?.request ?? false);
  const [locked, setLocked] = useState(saved?.locked ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey(date, mode), JSON.stringify({ step, answers, word, request, locked }));
    } catch {
      /* fine */
    }
  }, [date, mode, step, answers, word, request, locked]);

  useEffect(() => {
    if (!client || !session) return;
    fetchMembership(client, session.user.id).then((m) => setMember(isMember(m)), () => setMember(false));
  }, [client, session]);

  useEffect(() => {
    if (!client || !day || mode === 'free') return;
    let cancelled = false;
    fetchJournalPrompts(client, { mode, category: day.category, date }).then((p) => !cancelled && setPrompts(p));
    return () => {
      cancelled = true;
    };
  }, [client, day, mode, date]);

  const field: keyof Answers = (['come', 'why', 'third', 'rise'] as const)[Math.min(step, 3)];
  const dictation = useDictation((t) => setAnswers((a) => ({ ...a, [field]: a[field] && !/\s$/.test(a[field]) ? `${a[field]} ${t}` : `${a[field]}${t}` })));

  if (!client || (ready && (!session || !profile?.onboarded_at))) return <Navigate to="/" replace />;
  if (member === false || (profile && !hasConsent(profile))) return <Navigate to="/journal" replace />;
  if (mode === 'story' && profile && !profile.personalization_enabled) return <Navigate to="/journal" replace />;
  if (!session || !day || member === null || (mode !== 'free' && !prompts)) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }

  const finished = (e: Entry) => {
    try {
      sessionStorage.removeItem(draftKey(date, mode));
    } catch {
      /* fine */
    }
    return e;
  };

  /** After saving: open the entry; Level 2 shows the support screen first ("I'm safe" returns to it). */
  const leave = (e: Entry, level: 0 | 1 | 2 | null, showSupport: boolean) => {
    navigate(`/journal/e/${e.id}`, { replace: true, state: { saved: true, level } });
    if (showSupport) {
      const state: SupportState = { fromCrisis: true, returnTo: `/journal/e/${e.id}` };
      navigate('/support', { state });
    }
  };

  if (mode === 'free') {
    return (
      <div className="journal stack">
        <p className="marker">
          <i>Free write</i>
          <span>{longDate(date)}</span>
        </p>
        {day.verseRef ? <Scripture text={day.verseText} reference={day.verseRef} /> : null}
        <EntryEditor
          date={date}
          prompt={freePrompt}
          verseRef={day.verseRef || null}
          entry={null}
          categories={day.categories}
          onSaved={() => {}}
          onDone={(e, level, showSupport) => {
            finished(e);
            leave(e, level, showSupport);
          }}
        />
        <Link to="/journal" className="btn btn--quiet">
          Back to journal
        </Link>
      </div>
    );
  }

  const p = prompts as EntryPrompts & { source: 'ai' | 'library' };
  const today = day;
  const thank = p.kind === 'thank';
  const phrase = word ? phraseOf(day.verseText, word) : '';
  const labels = [STEPS[0], STEPS[1], thank ? 'Thank' : 'Ask', STEPS[3]];
  const title = [p.come, p.linger, p.third, p.rise][step];
  const set = (v: string) => setAnswers((a) => ({ ...a, [field]: v }));
  const last = step === 3;
  const next = () => {
    if (dictation.listening) dictation.stop();
    setStep((s) => Math.min(3, s + 1));
  };

  async function save() {
    if (!client || !session) return;
    if (dictation.listening) dictation.stop();
    const { body, sections } = composeBody([
      { key: 'come', prompt: p.come, text: answers.come },
      { key: 'linger', prompt: p.linger, text: answers.why },
      { key: thank ? 'thank' : 'ask', prompt: p.third, text: answers.third },
      { key: 'rise', prompt: p.rise, text: answers.rise },
    ]);
    if (!body && !phrase) {
      setError('Write one line anywhere, or tap a word in the verse, and it’s a complete entry.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const entry = await createEntry(client, session.user.id, {
        entry_date: date,
        prompt: null,
        verse_ref: today.verseRef || null,
        body,
        locked,
        mode,
        kind: p.kind,
        linger_word: phrase || null,
        categories: today.categories,
        sections,
        // THANK: her answer is logged as an answered prayer.
        ...(thank && answers.third.trim() ? { answered_at: new Date().toISOString() } : {}),
      });
      if (phrase && today.verseRef) await saveWord(client, session.user.id, { word: phrase, verse_ref: today.verseRef, entry_id: entry.id }).catch(() => {});
      if (!thank && request && answers.third.trim()) {
        await addPrayerRequest(client, session.user.id, { body: answers.third.trim(), entry_id: entry.id }).catch(() => {});
      }
      finished(entry);
      // The safety-only check on every entry (locked or not).
      const checked = body ? await checkEntry(client, entry, null) : { entry, level: null, showSupport: false };
      leave(checked.entry, checked.level, checked.showSupport);
    } catch {
      setError('That didn’t save. Please check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <form
      className="journal movement stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (last) save();
        else next();
      }}
    >
      <div className="onboarding__top">
        <p className="marker">
          <i>{labels[step]}</i>
          <span>
            {step + 1} of 4
          </span>
        </p>
        {step > 0 ? (
          <Button variant="quiet" onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
        ) : (
          <Link to="/journal" className="btn btn--quiet">
            Close
          </Link>
        )}
      </div>

      {step === 1 && day.verseRef ? (
        <>
          <VerseWords text={day.verseText} reference={day.verseRef} selected={word} onSelect={setWord} />
          <p className="fine">{phrase ? `Your word: ${phrase}` : 'Tap the word or phrase that stays with you.'}</p>
        </>
      ) : null}

      <h1 className="movement__prompt" tabIndex={-1}>
        {title}
      </h1>
      {p.source === 'ai' && step > 0 ? <p className="fine ai-note">{AI_NOTE}</p> : null}

      <TextField
        multiline
        rows={step === 0 || step === 3 ? 2 : 4}
        maxLength={4000}
        label={step === 0 ? 'One line is plenty' : 'Your answer (optional)'}
        value={answers[field]}
        onChange={(e) => set(e.target.value)}
      />
      {dictation.supported ? (
        <div className="entry-editor__voice">
          <Button variant="secondary" onClick={dictation.listening ? dictation.stop : dictation.start} aria-pressed={dictation.listening}>
            {dictation.listening ? 'Stop speaking' : 'Speak instead'}
          </Button>
          <p className="fine" role="status" aria-live="polite">
            {dictation.error ?? (dictation.listening ? 'Listening… your words appear as text. No audio is recorded.' : 'Turns your voice into text. No audio is recorded.')}
          </p>
        </div>
      ) : null}

      {step === 2 && !thank ? (
        <div className="choice-group__list">
          <Choice label="Mark as prayer request" hint="Kept in your prayer requests, so you can watch for His answer." selected={request} onToggle={() => setRequest((r) => !r)} />
        </div>
      ) : null}
      {step === 2 && thank ? <p className="fine">Your answer is kept with your answered prayers.</p> : null}

      {last ? (
        <div className="choice-group__list">
          <Choice
            label="Lock this entry"
            hint="A locked entry is never used to shape your prayers. Every entry, locked or not, gets a private safety check that only looks for signs you may be in danger."
            selected={locked}
            onToggle={() => setLocked((l) => !l)}
          />
        </div>
      ) : null}

      {error ? (
        <p className="notice" role="alert">
          {error}
        </p>
      ) : null}
      <div className="movement__actions">
        <Button type="submit" block disabled={busy}>
          {last ? (busy ? 'Saving…' : 'Save entry') : 'Continue'}
        </Button>
        {last ? null : (
          <Button variant="quiet" block onClick={next}>
            Skip
          </Button>
        )}
      </div>
    </form>
  );
}
