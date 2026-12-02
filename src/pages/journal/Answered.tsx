import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { longDate } from '../../lib/dates';
import { listAnswered, listPrayerRequests } from '../../lib/journal';
import { fetchAnsweredPrayers } from '../../lib/prayer';

type Item = { key: string; answeredAt: string; note: string | null; from: string; to: string };

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Answered prayers over time: from her journal, her prayer requests and her daily prayers, newest first. */
export function Answered() {
  const { client, ready, session } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    const uid = session.user.id;
    Promise.all([
      listAnswered(client, uid).catch(() => []),
      fetchAnsweredPrayers(client, uid).catch(() => []),
      listPrayerRequests(client, uid).catch(() => []),
    ]).then(([entries, prayers, requests]) => {
      const all: Item[] = [
        ...entries.map((e) => ({
          key: `j-${e.id}`,
          answeredAt: e.answered_at!,
          note: e.answered_note,
          from: `From your journal, ${longDate(e.entry_date)}`,
          to: `/journal/e/${e.id}`,
        })),
        ...requests
          .filter((r) => r.answered_at)
          .map((r) => ({
            key: `r-${r.id}`,
            answeredAt: r.answered_at!,
            note: r.answered_note,
            from: `Your prayer request: “${r.body.length > 80 ? `${r.body.slice(0, 80)}…` : r.body}”`,
            to: '/journal/requests',
          })),
        ...prayers.map((p) => ({
          key: `p-${p.id}`,
          answeredAt: p.answered_at!,
          note: p.answered_note ?? null,
          from: `From your prayer of ${longDate(p.prayer_date)} · ${p.verse_ref}`,
          to: '/prayers',
        })),
      ];
      all.sort((a, b) => b.answeredAt.localeCompare(a.answeredAt));
      setItems(all);
    });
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
        <p className="muted">When God answers a prayer, tap “Answered” under that day’s prayer or journal entry. It will be kept here.</p>
      ) : (
        <ol className="answered-list">
          {items.map((i) => (
            <li key={i.key}>
              <p className="answered__label">{fmt(i.answeredAt)}</p>
              {i.note ? <p className="prayer">{i.note}</p> : null}
              <Link to={i.to} className="answered-list__from">
                {i.from}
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
