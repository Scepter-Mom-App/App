import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { createEntry, type Entry } from '../lib/journal';
import { checkEntry } from '../lib/entrySafety';
import { fetchMembership, isMember } from '../lib/membership';
import { hasConsent } from '../lib/profile';
import type { SupportState } from '../lib/safety';
import type { Prayer } from '../lib/prayer';
import { SupportLine } from './SupportLine';

/** The closing line after every daily prayer (Barbara, 2026-12-13). Also the journal entry's prompt. */
export const OWN_WORDS = 'Now tell Him the rest, in your own words.';
export const OWN_WORDS_FIELD = 'Add a line of your own (optional)';
const MAX = 300;

/**
 * After the daily prayer (never the night prayer): a quiet line in her voice to keep praying, and, when her journal is
 * open to her (membership + consent, the same rule the database keeps), one optional line saved to her journal with
 * today's prayer (its date, verse and topics). The line gets the safety-only check like every entry.
 */
export function OwnWords({ prayer }: { prayer: Prayer }) {
  const { client, session, profile } = useAuth();
  const navigate = useNavigate();
  const [member, setMember] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ entry: Entry; level: number | null } | null>(null);
  const consent = hasConsent(profile);
  const stored = Boolean(prayer.id) && !prayer.offlineReason;

  useEffect(() => {
    if (!client || !session || !consent || !stored) return;
    let cancelled = false;
    fetchMembership(client, session.user.id).then((m) => !cancelled && setMember(isMember(m)), () => {});
    return () => {
      cancelled = true;
    };
  }, [client, session, consent, stored]);

  async function save() {
    const body = text.replace(/\s+/g, ' ').trim().slice(0, MAX);
    if (!body || !client || !session || busy) return;
    setBusy(true);
    setError('');
    try {
      const entry = await createEntry(client, session.user.id, {
        entry_date: prayer.prayer_date,
        prompt: OWN_WORDS,
        verse_ref: prayer.verse_ref,
        body,
        locked: false,
        mode: 'free',
        categories: prayer.categories,
      });
      setSaved({ entry, level: null });
      // The safety-only check on every entry. Level 2 shows the support screen; "I'm safe" returns to her entry.
      const checked = await checkEntry(client, entry, null).catch(() => ({ entry, level: null, showSupport: false }));
      setSaved({ entry: checked.entry, level: checked.level });
      if (checked.showSupport) {
        const state: SupportState = { fromCrisis: true, returnTo: `/journal/e/${entry.id}` };
        navigate('/support', { state });
      }
    } catch {
      setError('That didn’t save. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="own-words">
      <p className="own-words__line">{OWN_WORDS}</p>
      {saved ? (
        <>
          <p className="fine own-words__saved" role="status">
            Saved to your journal. <Link to={`/journal/e/${saved.entry.id}`}>Open it</Link>
          </p>
          {saved.level === 1 ? <SupportLine itemId={`journal:${saved.entry.id}`} /> : null}
        </>
      ) : stored && consent && member ? (
        <form
          className="own-words__form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="own-words__label" htmlFor={`own-${prayer.id}`}>
            {OWN_WORDS_FIELD}
          </label>
          <input
            id={`own-${prayer.id}`}
            className="field__input"
            type="text"
            maxLength={MAX}
            enterKeyHint="done"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {text.trim() ? (
            <button type="submit" className="btn btn--quiet own-words__save" disabled={busy}>
              {busy ? 'Saving…' : 'Save to my journal'}
            </button>
          ) : null}
          {error ? (
            <p className="fine own-words__error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
