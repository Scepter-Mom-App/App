import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { fetchAiSample, fetchNotQuite, type SamplePrayer } from '../../lib/admin';
import library from '../../data/verse-library.json';
import { AdminFrame } from './AdminFrame';

const categoryLabel = (id: string) => (library.categories as Record<string, { label: string }>)[id]?.label ?? id;
const day = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * /admin/prayers: a sample of this week's AI prayers and every "Not quite", so Barbara can check quality.
 * Names are hidden by the database ([name]) and nothing says whose prayer it is (Barbara, 2026-12-07).
 */
export function AdminPrayers() {
  return (
    <AdminFrame title="Prayers">
      <Lists />
    </AdminFrame>
  );
}

function Lists() {
  const { client } = useAuth();
  const [tab, setTab] = useState<'notquite' | 'sample'>('notquite');
  const [notQuite, setNotQuite] = useState<SamplePrayer[] | null>(null);
  const [sample, setSample] = useState<SamplePrayer[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    fetchNotQuite(client).then(setNotQuite, () => setError('We couldn’t load the prayers. Please reload.'));
    fetchAiSample(client).then(setSample, () => setError('We couldn’t load the prayers. Please reload.'));
  }, [client]);

  const list = tab === 'notquite' ? notQuite : sample;
  return (
    <>
      <p className="muted">Names are replaced with [name], and nothing here says whose prayer it is. Journal entries are never shown.</p>
      <div className="admin-switch" role="group" aria-label="Which prayers">
        <button type="button" className="btn btn--quiet" aria-pressed={tab === 'notquite'} onClick={() => setTab('notquite')}>
          “Not quite” ({notQuite?.length ?? '…'})
        </button>
        <button type="button" className="btn btn--quiet" aria-pressed={tab === 'sample'} onClick={() => setTab('sample')}>
          This week’s sample
        </button>
      </div>
      <p className="fine">
        {tab === 'notquite'
          ? 'Every prayer a mom marked “Not quite” in the last 30 days, newest first, with her note.'
          : 'Up to 30 AI prayers from the last 7 days, picked at random. Reload for a new sample.'}
      </p>
      {error ? (
        <p className="notice" role="alert">
          {error}
        </p>
      ) : null}
      {list === null ? <p className="muted">One moment…</p> : null}
      {list?.length === 0 ? <p className="muted">{tab === 'notquite' ? 'No “Not quite” ratings. Good news.' : 'No AI prayers this week yet.'}</p> : null}
      <ol className="plain-list admin-prayers">
        {list?.map((p, i) => (
          <li key={`${tab}-${i}`} className="admin-prayer stack">
            <p className="fine">
              {day(p.prayer_date)} · {categoryLabel(p.verse_category)} · {p.verse_ref}
              {p.source === 'fallback' ? ' · pre-written' : ''}
              {p.rating === 1 ? ' · rated “Yes”' : p.rating === -1 ? ' · rated “Not quite”' : ''}
            </p>
            <p className="admin-prayer__text">{p.prayer}</p>
            <p className="fine">Step: {p.step}</p>
            {p.rating_note ? <p className="admin-prayer__note">Her note: “{p.rating_note}”</p> : null}
          </li>
        ))}
      </ol>
    </>
  );
}
