import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { longDate } from '../../lib/dates';
import { listAnswered, type Entry } from '../../lib/journal';

/** Answered prayers over time. */
export function Answered() {
  const { client, ready, session } = useAuth();
  const [items, setItems] = useState<Entry[] | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    listAnswered(client, session.user.id).then(setItems, () => setItems([]));
  }, [client, session]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  return (
    <div className="journal stack">
      <h1 className="h2">Answered prayers</h1>
      <p className="muted">A record of God’s faithfulness, in your own words.</p>
      {items === null ? (
        <p className="muted" role="status">
          One moment…
        </p>
      ) : items.length === 0 ? (
        <p className="muted">When God answers a prayer you wrote about, open that entry and tap “Answered.” It will be kept here.</p>
      ) : (
        <ol className="answered-list">
          {items.map((e) => (
            <li key={e.id}>
              <p className="answered__label">
                {new Date(e.answered_at!).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              </p>
              {e.answered_note ? <p className="prayer">{e.answered_note}</p> : null}
              <Link to={`/journal/${e.entry_date}`} className="answered-list__from">
                From your entry on {longDate(e.entry_date)}
              </Link>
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
