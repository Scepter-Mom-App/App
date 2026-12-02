import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Choice, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { useDictation } from '../../lib/dictation';
import { createEntry, updateEntry, type Entry } from '../../lib/journal';
import type { SupportState } from '../../lib/safety';
import { checkEntry } from '../../lib/entrySafety';
import { SupportLine } from '../../components/SupportLine';

type Props = {
  date: string;
  /** The field's label (Free write: an invitation, not a stored prompt). */
  prompt: string;
  verseRef: string | null;
  entry: Entry | null;
  onSaved: (e: Entry) => void;
  /** Today's prayer categories, kept with a new entry (for search and the weekly look-back). */
  categories?: string[];
  /** For a new entry: called once it is saved and checked, instead of staying on this form. */
  onDone?: (e: Entry, level: 0 | 1 | 2 | null, showSupport: boolean) => void;
};

/** Writing an entry: free text, voice-to-text, and a lock. */
export function EntryEditor({ date, prompt, verseRef, entry, onSaved, categories = [], onDone }: Props) {
  const { client, session, profile } = useAuth();
  const navigate = useNavigate();
  const here = useLocation().pathname;
  const [body, setBody] = useState(entry?.body ?? '');
  const [locked, setLocked] = useState(entry?.locked ?? false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [quietLineFor, setQuietLineFor] = useState<string | null>(null);
  const dictation = useDictation((t) => setBody((b) => (b && !/\s$/.test(b) ? `${b} ${t}` : `${b}${t}`)));
  const personalization = Boolean(profile?.personalization_enabled);

  async function save() {
    if (!client || !session) return;
    if (dictation.listening) dictation.stop();
    setBusy(true);
    setStatus('');
    try {
      const saved = entry
        ? // Rewriting a four-movement entry turns it into free writing (its parts no longer line up).
          await updateEntry(client, entry.id, { body, locked, ...(entry.sections && body !== entry.body ? { sections: null } : {}) })
        : await createEntry(client, session.user.id, { entry_date: date, prompt: null, verse_ref: verseRef, body, locked, mode: 'free', categories });
      onSaved(saved);
      setStatus('Saved.');
      // The safety-only check, on EVERY entry: locked or not, personalization on or off
      // (SAFETY AND LEGAL 1). Her entry is saved first; only the level is stored with it.
      const checked = await checkEntry(client, saved, entry);
      if (checked.level !== null) onSaved(checked.entry);
      if (onDone) return onDone(checked.entry, checked.level, checked.showSupport);
      if (checked.showSupport) {
        // Level 2: the support screen, once per entry. "I'm safe, take me back" returns here.
        const state: SupportState = { fromCrisis: true, returnTo: here };
        navigate('/support', { state });
      } else if (checked.level === 1) {
        setQuietLineFor(checked.entry.id);
      }
    } catch {
      setStatus('That didn’t save. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="entry-editor stack"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <TextField multiline label={prompt} rows={8} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} className="entry-editor__field" />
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
      <div className="choice-group__list">
        <Choice
          label="Lock this entry"
          hint={
            personalization
              ? 'A locked entry is never used to shape your prayers. Every entry, locked or not, gets a private safety check that only looks for signs you may be in danger.'
              : 'Personalization is off, so no entry is used to shape your prayers. Every entry, locked or not, gets a private safety check that only looks for signs you may be in danger.'
          }
          selected={locked}
          onToggle={() => setLocked((l) => !l)}
        />
      </div>
      <Button type="submit" block disabled={busy || (!entry && !body.trim())}>
        {busy ? 'Saving…' : 'Save entry'}
      </Button>
      <p className="fine" role="status" aria-live="polite">
        {status}
      </p>
      {quietLineFor ? <SupportLine itemId={`entry:${quietLineFor}`} /> : null}
    </form>
  );
}
