import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Scripture, TextField } from '../../components';
import { SupportLine } from '../../components/SupportLine';
import versesFile from '../../data/verses.json';
import { lookup } from '../../../supabase/functions/_shared/scripture.ts';
import { HighlightableText } from '../../components/HighlightableText';
import { useAuth } from '../../auth/AuthProvider';
import { longDate } from '../../lib/dates';
import { deleteEntry, fetchEntry, splitBody, updateEntry, type Entry } from '../../lib/journal';
import { shiftIn, shiftOut } from '../../lib/highlights';
import type { Range } from '../../lib/highlights';
import { EntryEditor } from './EntryEditor';
import { fetchMembership, isMember } from '../../lib/membership';
import { hasConsent } from '../../lib/profile';

/** One entry: read, highlight, lock, mark answered, edit or delete. */
export function EntryPage() {
  const { id = '' } = useParams();
  const arrived = useLocation().state as { saved?: boolean; level?: 0 | 1 | 2 | null } | null;
  const { client, ready, session, profile } = useAuth();
  const navigate = useNavigate();
  const [entry, setEntry] = useState<Entry | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [note, setNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [status, setStatus] = useState(arrived?.saved ? 'Saved.' : '');
  const [isMemberNow, setMember] = useState(true);
  // Changing an entry needs membership AND her health data consent (SAFETY AND LEGAL 2).
  const member = isMemberNow && hasConsent(profile);

  useEffect(() => {
    if (!client || !session) return;
    fetchEntry(client, id).then(setEntry, () => setEntry(null));
    fetchMembership(client, session.user.id).then((m) => setMember(isMember(m)), () => {});
  }, [client, session, id]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;
  if (entry === undefined) return <p className="muted" role="status">One moment…</p>;
  if (entry === null)
    return (
      <div className="stack">
        <p className="muted">This entry isn’t here anymore.</p>
        <Link to="/journal" className="btn btn--quiet">
          Back to journal
        </Link>
      </div>
    );

  const parts = splitBody(entry);

  async function patch(p: Parameters<typeof updateEntry>[2], done: string) {
    if (!client || !entry) return;
    try {
      setEntry(await updateEntry(client, entry.id, p));
      setStatus(done);
    } catch {
      setStatus('That didn’t save. Please try again.');
    }
  }

  return (
    <div className="journal stack">
      <p className="marker">
        <i>Journal</i>
        <span>{longDate(entry.entry_date)}</span>
      </p>
      {entry.prompt ? <p className="journal__prompt">{entry.prompt}</p> : null}
      {entry.verse_ref && entry.sections?.length ? <Scripture text={lookup(entry.verse_ref, versesFile.verses as Record<string, string>)} reference={entry.verse_ref} /> : null}
      {entry.linger_word ? (
        <p>
          <span className="fine">Your word · </span>
          <span className="entry-word">{entry.linger_word}</span>
        </p>
      ) : null}

      {editing ? (
        <EntryEditor
          date={entry.entry_date}
          prompt={entry.prompt ?? 'Your entry'}
          categories={entry.categories}
          verseRef={entry.verse_ref}
          entry={entry}
          onSaved={(e) => {
            setEntry(e);
            setEditing(false);
          }}
        />
      ) : (
        <>
          {parts ? (
            parts.map((part) => (
              <section key={part.key} className="entry-section">
                <p className="entry-section__prompt">{part.prompt}</p>
                <HighlightableText
                  className="journal__body"
                  text={part.text}
                  highlights={shiftIn(entry.highlights as Range[], part.start, part.text.length)}
                  onChange={
                    member
                      ? (h) => patch({ highlights: shiftOut(entry.highlights as Range[], h, part.start, part.text.length, entry.body.length) }, 'Highlight saved.')
                      : undefined
                  }
                />
              </section>
            ))
          ) : (
            <HighlightableText
              className="journal__body"
              text={entry.body}
              highlights={entry.highlights as Range[]}
              onChange={member ? (h) => patch({ highlights: h }, 'Highlight saved.') : undefined}
            />
          )}
          {member ? (
            <p className="fine">Select words, then tap “Highlight.”</p>
          ) : (
            <p className="fine">
              {isMemberNow ? 'You withdrew your agreement in Settings, so this entry is read only. You can still delete it.' : 'Your membership has ended, so this entry is read only. You can still delete it.'}
            </p>
          )}
        </>
      )}

      {entry.answered_at ? (
        <div className="answered">
          <p className="answered__label">Answered · {new Date(entry.answered_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
          {entry.answered_note ? <p className="prayer">{entry.answered_note}</p> : null}
          {member ? (
            <Button variant="quiet" onClick={() => patch({ answered_at: null, answered_note: null }, 'No longer marked as answered.')}>
              Unmark as answered
            </Button>
          ) : null}
        </div>
      ) : answering ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setAnswering(false);
            patch({ answered_at: new Date().toISOString(), answered_note: note.trim() || null }, 'Marked as answered.');
          }}
        >
          <TextField multiline rows={3} maxLength={1000} label="How was this prayer answered? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit">Mark as answered</Button>
        </form>
      ) : null}

      {!editing && member ? (
        <div className="entry-actions">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="secondary" aria-pressed={entry.locked} onClick={() => patch({ locked: !entry.locked }, entry.locked ? 'Unlocked.' : 'Locked. It will never be used to shape your prayers.')}>
            {entry.locked ? 'Unlock' : 'Lock'}
          </Button>
          {!entry.answered_at && !answering ? (
            <Button variant="secondary" onClick={() => setAnswering(true)}>
              Answered
            </Button>
          ) : null}
        </div>
      ) : null}

      <p className="fine" role="status" aria-live="polite">
        {status}
      </p>
      {arrived?.level === 1 ? <SupportLine itemId={`entry:${entry.id}`} /> : null}

      <section className="section">
        {confirmDelete ? (
          <div className="stack">
            <p>Delete this entry? This can’t be undone.</p>
            <div className="entry-actions">
              <Button
                onClick={async () => {
                  try {
                    await deleteEntry(client, entry.id);
                    navigate('/journal', { replace: true });
                  } catch {
                    setStatus('That didn’t delete. Please try again.');
                  }
                }}
              >
                Delete entry
              </Button>
              <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="quiet" onClick={() => setConfirmDelete(true)}>
            Delete this entry
          </Button>
        )}
      </section>

      <Link to="/journal" className="btn btn--quiet">
        Back to journal
      </Link>
    </div>
  );
}
