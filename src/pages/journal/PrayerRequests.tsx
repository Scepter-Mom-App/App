import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { deletePrayerRequest, listPrayerRequests, updatePrayerRequest, type PrayerRequest } from '../../lib/journal';
import { fetchMembership, isMember } from '../../lib/membership';
import { hasConsent } from '../../lib/profile';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Her prayer requests (from ASK): open ones first, then answered. */
export function PrayerRequests() {
  const { client, ready, session, profile } = useAuth();
  const [items, setItems] = useState<PrayerRequest[] | null>(null);
  const [memberNow, setMember] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const canChange = memberNow && hasConsent(profile);

  useEffect(() => {
    if (!client || !session) return;
    const uid = session.user.id;
    listPrayerRequests(client, uid).then(setItems, () => setItems([]));
    fetchMembership(client, uid).then((m) => setMember(isMember(m)), () => {});
  }, [client, session]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  async function answer(r: PrayerRequest) {
    if (!client) return;
    const patch = { answered_at: new Date().toISOString(), answered_note: note.trim() || null };
    try {
      await updatePrayerRequest(client, r.id, patch);
      setItems((all) => (all ?? []).map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
      setAnswering(null);
      setNote('');
      setStatus('Marked as answered.');
    } catch {
      setStatus('That didn’t save. Please try again.');
    }
  }

  async function remove(r: PrayerRequest) {
    if (!client) return;
    try {
      await deletePrayerRequest(client, r.id);
      setItems((all) => (all ?? []).filter((x) => x.id !== r.id));
      setStatus('Removed.');
    } catch {
      setStatus('That didn’t delete. Please try again.');
    }
  }

  const open = (items ?? []).filter((r) => !r.answered_at);
  const answered = (items ?? []).filter((r) => r.answered_at);

  return (
    <div className="journal stack">
      <h1 className="h2">Prayer requests</h1>
      <p className="muted">What you’ve asked Him for. He hasn’t forgotten these.</p>
      {items === null ? (
        <p className="muted" role="status">
          One moment…
        </p>
      ) : items.length === 0 ? (
        <p className="muted">When you write an Ask in your journal, tap “Mark as prayer request” to keep it here.</p>
      ) : (
        <>
          <ol className="answered-list">
            {open.map((r) => (
              <li key={r.id}>
                <p className="answered__label">{fmt(r.created_at)}</p>
                <p className="prayer">{r.body}</p>
                {canChange && answering === r.id ? (
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      answer(r);
                    }}
                  >
                    <TextField multiline rows={3} maxLength={1000} label="How was this prayer answered? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                    <Button type="submit">Mark as answered</Button>
                  </form>
                ) : canChange ? (
                  <div className="entry-actions">
                    <Button variant="secondary" onClick={() => setAnswering(r.id)}>
                      Answered
                    </Button>
                    <Button variant="quiet" onClick={() => remove(r)}>
                      Remove
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
          {answered.length ? (
            <section className="section stack" aria-labelledby="answered-requests">
              <h2 id="answered-requests" className="choice-group__title">
                Answered
              </h2>
              <ol className="answered-list">
                {answered.map((r) => (
                  <li key={r.id}>
                    <p className="answered__label">Answered · {fmt(r.answered_at!)}</p>
                    <p className="prayer">{r.body}</p>
                    {r.answered_note ? <p className="muted">{r.answered_note}</p> : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </>
      )}
      <p className="fine" role="status" aria-live="polite">
        {status}
      </p>
      <Link to="/journal" className="btn btn--quiet">
        Back to journal
      </Link>
    </div>
  );
}
