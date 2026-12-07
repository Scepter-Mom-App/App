import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components';
import { withSmallCaps } from '../../components/Scripture';
import { fetchVerseReview, setCategoryApproved, setVerseRemoved, verseKey, type VerseReview } from '../../lib/admin';
import library from '../../data/verse-library.json';
import versesFile from '../../data/verses.json';
import { lookup } from '../../../supabase/functions/_shared/scripture.ts';
import { AdminFrame } from './AdminFrame';

type Cat = { label: string; group: string; refs: string[] };
const CATEGORIES = Object.entries(library.categories as Record<string, Cat>);
const VERSES = versesFile.verses as Record<string, string>;

/**
 * /admin/verses: Barbara reads each category's verses (World English Bible text, exactly as published),
 * removes any she doesn't want used, and approves the category. Changes apply at once, everywhere.
 */
export function AdminVerses() {
  return (
    <AdminFrame title="Verses">
      <Review />
    </AdminFrame>
  );
}

function Review() {
  const { client } = useAuth();
  const [review, setReview] = useState<VerseReview | null>(null);
  const [category, setCategory] = useState(CATEGORIES[0][0]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (client) fetchVerseReview(client).then(setReview, () => setError('We couldn’t load the verses. Please reload.'));
  }, [client]);

  const cat = (library.categories as Record<string, Cat>)[category];
  const removedHere = useMemo(() => (review ? cat.refs.filter((r) => review.removed.has(verseKey(category, r))).length : 0), [review, cat, category]);

  async function run(key: string, action: () => Promise<unknown>) {
    if (!client) return;
    setBusy(key);
    setError(null);
    try {
      await action();
      setReview(await fetchVerseReview(client));
    } catch {
      setError('That didn’t save. Please try again.');
    }
    setBusy('');
  }

  if (!review) return error ? <p className="notice" role="alert">{error}</p> : <p className="muted">One moment…</p>;
  const approved = review.approved.get(category);
  const kept = cat.refs.length - removedHere;

  return (
    <>
      <p className="muted">
        Remove any verse you don’t want used. It stops being chosen right away, everywhere. When a category reads well, approve it.
      </p>
      <div className="field">
        <label className="field__label" htmlFor="admin-cat">
          Category
        </label>
        <select id="admin-cat" className="field__input" value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map(([id, c]) => (
            <option key={id} value={id}>
              {c.label}
              {review.approved.has(id) ? ' (approved)' : ''}
            </option>
          ))}
        </select>
      </div>

      <section className="stack section" aria-label={cat.label}>
        <p>
          {kept} verses in use{removedHere ? `, ${removedHere} removed` : ''}.{' '}
          {approved ? `Approved ${new Date(approved).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.` : 'Not approved yet.'}
        </p>
        <Button
          variant={approved ? 'quiet' : 'primary'}
          block={!approved}
          disabled={busy === 'approve'}
          onClick={() => run('approve', () => setCategoryApproved(client!, category, !approved))}
        >
          {approved ? 'Undo approval' : `Approve “${cat.label}”`}
        </Button>
        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}
        <ol className="plain-list admin-verses">
          {cat.refs.map((ref) => {
            const removed = review.removed.has(verseKey(category, ref));
            return (
              <li key={ref} className={removed ? 'admin-verse admin-verse--removed' : 'admin-verse'}>
                <p className="admin-verse__text">{withSmallCaps(lookup(ref, VERSES))}</p>
                <div className="admin-verse__foot">
                  <span className="fine">
                    {ref}
                    {removed ? ' · removed' : ''}
                  </span>
                  <button
                    type="button"
                    className="btn btn--quiet"
                    disabled={busy === ref}
                    aria-label={`${removed ? 'Put back' : 'Remove'} ${ref}`}
                    onClick={() => run(ref, () => setVerseRemoved(client!, category, ref, !removed))}
                  >
                    {removed ? 'Put back' : 'Remove'}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
