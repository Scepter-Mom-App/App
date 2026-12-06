import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { deleteSavedWisdom, listSavedWisdom, type SavedWisdom as Saved } from '../../lib/wisdom';
import { WisdomAnswerView } from './WisdomAnswerView';

const date = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Wisdom she chose to save. Private to her; she can delete any of it. */
export function SavedWisdom() {
  const { client, ready, session } = useAuth();
  const [items, setItems] = useState<Saved[] | null>(null);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    listSavedWisdom(client, session.user.id).then(setItems, () => setError(true));
  }, [client, session]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  async function remove(id: string) {
    if (!client) return;
    try {
      await deleteSavedWisdom(client, id);
      setItems((all) => (all ?? []).filter((x) => x.id !== id));
    } catch {
      setError(true);
    }
    setConfirm(null);
  }

  return (
    <div className="wisdom stack">
      <h1 className="h2">Saved wisdom</h1>
      {error ? (
        <p className="notice" role="alert">
          Something didn’t load or save. Please check your connection.
        </p>
      ) : null}
      {items === null ? (
        <p className="muted" role="status">
          One moment…
        </p>
      ) : items.length === 0 ? (
        <p className="muted">Wisdom you save will be kept here, just for you.</p>
      ) : (
        items.map((w) => (
          <article key={w.id} className="wisdom__saved stack" aria-label={`Saved on ${date(w.created_at)}`}>
            <p className="fine">{date(w.created_at)}</p>
            <p className="wisdom__question">{w.question}</p>
            <WisdomAnswerView answer={w.answer} headingLevel={3} />
            {confirm === w.id ? (
              <div className="stack" role="group" aria-label="Delete this saved wisdom?">
                <Button variant="secondary" block onClick={() => remove(w.id)}>
                  Delete it
                </Button>
                <Button variant="quiet" onClick={() => setConfirm(null)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button variant="quiet" onClick={() => setConfirm(w.id)}>
                Delete
              </Button>
            )}
          </article>
        ))
      )}
      <p className="today__links">
        <Link to="/wisdom" className="btn btn--quiet">
          Ask for wisdom
        </Link>
        <Link to="/" className="btn btn--quiet">
          Back to today
        </Link>
      </p>
    </div>
  );
}
