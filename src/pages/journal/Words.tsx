import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { listWords, type Word } from '../../lib/journal';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

/** The words and phrases she tapped in LINGER, newest first. */
export function Words() {
  const { client, ready, session } = useAuth();
  const [words, setWords] = useState<Word[] | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    listWords(client, session.user.id).then(setWords, () => setWords([]));
  }, [client, session]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  return (
    <div className="journal stack">
      <h1 className="h2">Your words</h1>
      <p className="muted">The words that stayed with you.</p>
      {words === null ? (
        <p className="muted" role="status">
          One moment…
        </p>
      ) : words.length === 0 ? (
        <p className="muted">In your journal, tap a word in the verse that stays with you. It will be kept here.</p>
      ) : (
        <ol className="answered-list">
          {words.map((w) => (
            <li key={w.id}>
              <p className="entry-word">{w.word}</p>
              <p className="fine">
                {w.verse_ref} · {fmt(w.created_at)}
                {w.entry_id ? (
                  <>
                    {' · '}
                    <Link to={`/journal/e/${w.entry_id}`}>Open entry</Link>
                  </>
                ) : null}
              </p>
            </li>
          ))}
        </ol>
      )}
      <Link to="/journal" className="btn btn--quiet">
        Back to journal
      </Link>
    </div>
  );
}
