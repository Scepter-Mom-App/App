import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components';
import { withSmallCaps } from '../../components/Scripture';
import { approveVerses, fetchVerseReview, setVerseRemoved, unapproveVerse, verseKey, type VerseReview } from '../../lib/admin';
import { loadVerseRemovals } from '../../lib/verseRemovals';
import library from '../../data/verse-library.json';
import notesFile from '../../data/verse-notes.json';
import versesFile from '../../data/verses.json';
import { lookup } from '../../../supabase/functions/_shared/scripture.ts';
import { AdminFrame } from './AdminFrame';

type Cat = { label: string; group: string; refs: string[] };
const LIBRARY = library.categories as Record<string, Cat>;
const CATEGORIES = Object.entries(LIBRARY);
const VERSES = versesFile.verses as Record<string, string>;
const NOTES: Record<string, string> = notesFile.notes;

/** Other topics a passage is in ("Also in Rest, Gratitude"). Approving it once approves it everywhere. */
const alsoIn = (category: string, ref: string) =>
  CATEGORIES.filter(([id, c]) => id !== category && c.refs.includes(ref)).map(([, c]) => c.label);

type Status = 'new' | 'approved' | 'changed';
const statusOf = (review: VerseReview, ref: string): Status =>
  !review.approved.has(ref) ? 'new' : review.approved.get(ref) === NOTES[ref] ? 'approved' : 'changed';
const STATUS_WORDS: Record<Status, string> = { new: 'Not reviewed', approved: 'Approved', changed: 'Line changed, please approve again' };

/**
 * /admin/verses: Barbara reads each verse (World English Bible text, exactly as published) with its
 * "About this verse" line and approves both together (Barbara, 2026-12-13). Only approved verses are shown to
 * moms; a topic with none is hidden from "What's on your heart today?". She can still remove a verse from one topic.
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

  async function run(key: string, action: () => Promise<unknown>) {
    if (!client) return;
    setBusy(key);
    setError(null);
    try {
      await action();
      setReview(await fetchVerseReview(client));
      void loadVerseRemovals(client); // this phone sees the change at once too
    } catch {
      setError('That didn’t save. Please try again.');
    }
    setBusy('');
  }

  if (!review) return error ? <p className="notice" role="alert">{error}</p> : <p className="muted">One moment…</p>;
  const cat = LIBRARY[category];
  const count = (id: string) => LIBRARY[id].refs.filter((r) => statusOf(review, r) === 'approved').length;
  const waiting = cat.refs.filter((r) => statusOf(review, r) !== 'approved' && !review.removed.has(verseKey(category, r)));
  const removedHere = cat.refs.filter((r) => review.removed.has(verseKey(category, r))).length;

  return (
    <>
      <p className="muted">
        Read each verse with its “About this verse” line. Approving puts both into use at once. Moms only ever see approved verses, and a
        topic appears in “What’s on your heart today?” once it has at least one.
      </p>
      <div className="admin-topics" role="group" aria-label="Topics">
        {CATEGORIES.map(([id, c]) => (
          <button
            key={id}
            type="button"
            className="admin-topic"
            aria-pressed={id === category}
            onClick={() => {
              setCategory(id);
              document.getElementById('admin-topic-now')?.scrollIntoView?.({ block: 'start' });
            }}
          >
            <span className="admin-topic__label">{c.label}</span>
            <span className="admin-topic__count">
              {count(id)} of {c.refs.length} approved
            </span>
          </button>
        ))}
      </div>

      <section className="stack section" aria-labelledby="admin-topic-now">
        <h2 id="admin-topic-now" className="h-serif admin-topic__title">
          {cat.label}
        </h2>
        <p>
          {count(category)} of {cat.refs.length} approved{removedHere ? `, ${removedHere} removed` : ''}.
          {waiting.length ? ` ${waiting.length} waiting for you.` : ''}
        </p>
        {waiting.length ? (
          <Button
            variant="primary"
            block
            disabled={busy === 'all'}
            onClick={() => run('all', () => approveVerses(client!, waiting.map((ref) => ({ ref, note: NOTES[ref] ?? '' }))))}
          >
            {`Approve all ${waiting.length} in “${cat.label}”`}
          </Button>
        ) : null}
        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}
        <ol className="plain-list admin-verses">
          {cat.refs.map((ref) => {
            const removed = review.removed.has(verseKey(category, ref));
            const status = statusOf(review, ref);
            const others = alsoIn(category, ref);
            return (
              <li key={ref} className={removed ? 'admin-verse admin-verse--removed' : 'admin-verse'}>
                <p className="admin-verse__text">{withSmallCaps(lookup(ref, VERSES))}</p>
                <p className="fine admin-verse__ref">{ref}</p>
                <p className="admin-verse__about">
                  <span className="admin-verse__label">About this verse</span> {NOTES[ref]}
                </p>
                <div className="admin-verse__foot">
                  <span className={`fine admin-verse__status admin-verse__status--${status}`}>
                    {removed ? 'Removed from this topic' : STATUS_WORDS[status]}
                    {others.length ? ` · Also in ${others.join(', ')}` : ''}
                  </span>
                  <span className="admin-verse__actions">
                    {removed ? null : status === 'approved' ? (
                      <button
                        type="button"
                        className="btn btn--quiet"
                        disabled={busy === `a${ref}`}
                        aria-label={`Undo approval of ${ref}`}
                        onClick={() => run(`a${ref}`, () => unapproveVerse(client!, ref))}
                      >
                        Undo
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy === `a${ref}`}
                        aria-label={`Approve ${ref}`}
                        onClick={() => run(`a${ref}`, () => approveVerses(client!, [{ ref, note: NOTES[ref] ?? '' }]))}
                      >
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--quiet"
                      disabled={busy === ref}
                      aria-label={`${removed ? 'Put back' : 'Remove'} ${ref}`}
                      onClick={() => run(ref, () => setVerseRemoved(client!, category, ref, !removed))}
                    >
                      {removed ? 'Put back' : 'Remove'}
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
