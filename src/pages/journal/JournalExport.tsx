import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { longDate } from '../../lib/dates';
import { segments, shiftIn, type Range } from '../../lib/highlights';
import { fetchAllEntries, exportJournal } from '../../lib/journalExport';
import { splitBody, type Entry } from '../../lib/journal';
import { fetchMembership, isMember } from '../../lib/membership';

const fullDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/**
 * Her journal as a branded, print-ready document. "Save as PDF" opens the phone's print screen,
 * where she can save a PDF to Files, share it or print it. Built on her phone; nothing is uploaded.
 */
export function JournalExport() {
  const { client, ready, session, profile } = useAuth();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!client || !session) return;
    const uid = session.user.id;
    Promise.all([fetchAllEntries(client, uid), fetchMembership(client, uid)])
      .then(([all, m]) => {
        setEntries(all);
        // Members and former members (anyone who has ever joined).
        setAllowed(isMember(m) || m.status !== 'none' || m.codeYear !== null);
      })
      .catch(() => {
        setEntries([]);
        setStatus('We couldn’t load your journal. Please check your connection.');
      });
  }, [client, session]);

  if (!client || (ready && !session) || allowed === false) return <Navigate to="/settings" replace />;
  if (entries === null) {
    return (
      <p className="muted" role="status">
        Preparing your journal…
      </p>
    );
  }

  const first = entries[0]?.entry_date;
  const last = entries[entries.length - 1]?.entry_date;
  const span = first && last ? (first === last ? longDate(first) : `${longDate(first)} – ${longDate(last)}`) : '';

  return (
    <div className="journal-doc">
      <div className="journal-doc__tools no-print stack">
        <p className="fine">Your journal, ready to save. Made on your phone; nothing is sent anywhere.</p>
        <Button block onClick={() => window.print()} disabled={entries.length === 0}>
          Save as PDF
        </Button>
        <p className="fine">
          On iPhone or iPad: tap <b>Save as PDF</b>, then the share button on the print screen, then <b>Save to Files</b>.
        </p>
        <div className="entry-actions">
          <Button
            variant="quiet"
            disabled={entries.length === 0}
            onClick={async () => {
              if (!session) return;
              try {
                const r = await exportJournal(client, session.user.id);
                setStatus(r === 'downloaded' ? 'Plain text file downloaded.' : '');
              } catch {
                setStatus('We couldn’t make the text file just now. Please try again.');
              }
            }}
          >
            Download as plain text
          </Button>
          <Link to="/settings" className="btn btn--quiet">
            Back to Settings
          </Link>
        </div>
        <p className="fine" role="status" aria-live="polite">
          {status}
        </p>
      </div>

      <article className="journal-doc__page" aria-label="Your journal">
        <header className="journal-doc__head">
          <p className="journal-doc__wordmark">
            Scepter<span className="wordmark__dot">.</span>
          </p>
          <div className="journal-doc__bar" aria-hidden="true" />
          <h1 className="journal-doc__title">{profile?.first_name ? `${profile.first_name}’s journal` : 'My journal'}</h1>
          <p className="journal-doc__meta">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            {span ? ` · ${span}` : ''}
          </p>
        </header>

        {entries.length === 0 ? <p className="muted">There are no entries yet.</p> : null}

        {entries.map((e) => (
          <section key={e.id} className="journal-doc__entry">
            <p className="journal-doc__date">
              {longDate(e.entry_date)}
              {e.locked ? <span className="journal-doc__locked"> · Locked</span> : null}
            </p>
            {e.prompt ? <p className="journal-doc__prompt">{e.prompt}</p> : null}
            {e.verse_ref ? <p className="journal-doc__verse">{e.verse_ref} · World English Bible</p> : null}
            {e.linger_word ? <p className="journal-doc__prompt">Your word: {e.linger_word}</p> : null}
            {(splitBody(e) ?? [{ key: 'body', prompt: '', start: 0, text: e.body }]).map((part) => (
              <div key={part.key} className="journal-doc__body">
                {part.prompt ? <p className="journal-doc__prompt">{part.prompt}</p> : null}
                {part.text.trim()
                  ? segments(part.text, shiftIn((e.highlights ?? []) as Range[], part.start, part.text.length)).map((s) =>
                      s.highlighted ? (
                        <mark key={s.start} className="hl__mark">
                          {s.text}
                        </mark>
                      ) : (
                        <span key={s.start}>{s.text}</span>
                      ),
                    )
                  : '(empty)'}
              </div>
            ))}
            {e.answered_at ? (
              <p className="journal-doc__answered">
                <b>Answered · {fullDate(e.answered_at)}</b>
                {e.answered_note ? <span> {e.answered_note}</span> : null}
              </p>
            ) : null}
          </section>
        ))}

        <footer className="journal-doc__foot">
          <p>Come boldly. · Exported {fullDate(new Date().toISOString())} · scepter.mom</p>
        </footer>
      </article>
    </div>
  );
}
