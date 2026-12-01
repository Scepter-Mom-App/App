import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Choice, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { useDictation } from '../../lib/dictation';
import { createEntry, updateEntry, type Entry } from '../../lib/journal';
import { detectCrisis } from '../../../supabase/functions/_shared/crisis.ts';

type Props = {
  date: string;
  prompt: string;
  verseRef: string | null;
  entry: Entry | null;
  onSaved: (e: Entry) => void;
};

/** Writing an entry: free text, voice-to-text, and a lock. */
export function EntryEditor({ date, prompt, verseRef, entry, onSaved }: Props) {
  const { client, session, profile } = useAuth();
  const navigate = useNavigate();
  const [body, setBody] = useState(entry?.body ?? '');
  const [locked, setLocked] = useState(entry?.locked ?? false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const dictation = useDictation((t) => setBody((b) => (b && !/\s$/.test(b) ? `${b} ${t}` : `${b}${t}`)));
  const personalization = Boolean(profile?.personalization_enabled);

  async function save() {
    if (!client || !session) return;
    if (dictation.listening) dictation.stop();
    setBusy(true);
    setStatus('');
    try {
      const saved = entry
        ? await updateEntry(client, entry.id, { body, locked })
        : await createEntry(client, session.user.id, { entry_date: date, prompt, verse_ref: verseRef, body, locked });
      onSaved(saved);
      setStatus('Saved.');
      // Spec: journal entries are checked for crisis signs only when personalization is on
      // and the entry is unlocked. The entry is saved first; then she is offered support.
      if (personalization && !locked && detectCrisis(body)) navigate('/support', { state: { fromCrisis: true } });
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
          hint={personalization ? 'A locked entry is never used to shape your prayers.' : 'Personalization is off, so no entry is used to shape your prayers.'}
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
    </form>
  );
}
