import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Scripture } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { localDate, longDate } from '../../lib/dates';
import { fetchPrayerFor } from '../../lib/prayer';
import { fetchEntry, listEntries, type Entry } from '../../lib/journal';
import { promptFor } from '../../data/journalPrompts';
import library from '../../data/verse-library.json';
import versesFile from '../../data/verses.json';
import { lookup } from '../../../supabase/functions/_shared/scripture.ts';
import { EntryEditor } from './EntryEditor';
import { fetchMembership, isMember } from '../../lib/membership';
import { hasConsent } from '../../lib/profile';
import { ConsentInvite } from '../Consent';

const somethingElse = library.categories['something-else'].refs;

/** A steady verse for days without a prayer yet. */
function verseForDay(date: string): string {
  const n = date.split('-').reduce((a, b) => a * 31 + Number(b), 7);
  return somethingElse[n % somethingElse.length];
}

export function Journal() {
  const { client, ready, session, profile } = useAuth();
  const date = useMemo(() => localDate(), []);
  const [loaded, setLoaded] = useState(false);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [verse, setVerse] = useState<{ ref: string; category: string }>(() => ({ ref: verseForDay(date), category: 'something-else' }));
  const [past, setPast] = useState<Entry[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [member, setMember] = useState<boolean | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    const uid = session.user.id;
    Promise.all([
      fetchEntry(client, uid, date),
      fetchPrayerFor(client, uid, date).catch(() => null),
      listEntries(client, uid),
      fetchMembership(client, uid),
    ])
      .then(([e, p, all, m]) => {
        setMember(isMember(m));
        setEntry(e);
        if (e?.verse_ref) setVerse({ ref: e.verse_ref, category: p?.verse_category ?? 'something-else' });
        else if (p) setVerse({ ref: p.verse_ref, category: p.verse_category });
        setPast(all);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoaded(true));
  }, [client, session, date]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  // Not a member and nothing written yet: the journal is part of membership.
  if (loaded && member === false && past.length === 0) {
    return (
      <div className="journal stack">
        <p className="marker">
          <i>Journal</i>
        </p>
        <h1 className="h-serif">A private place to write.</h1>
        <div className="bar" aria-hidden="true" />
        <p className="lede">Your journal is part of Scepter membership.</p>
        <p className="muted">
          Write or speak a few lines each day, highlight what matters, and keep a record of answered prayers. Only you can
          read it. Start a free trial to open your journal.
        </p>
        <Link to="/membership" className="btn btn--primary btn--block">
          See membership
        </Link>
      </div>
    );
  }
  const readOnly = loaded && member === false;

  const prompt = entry?.prompt ?? promptFor(verse.category, date);
  const verseText = lookup(verse.ref, versesFile.verses as Record<string, string>);

  return (
    <div className="journal stack">
      <p className="marker">
        <i>Journal</i>
        <span>{longDate(date)}</span>
      </p>
      {readOnly ? null : <Scripture text={verseText} reference={verse.ref} />}
      {readOnly ? (
        <div className="stack">
          <p className="notice">Your membership has ended. You can still read and delete your entries. To write again, renew your membership.</p>
          <Link to="/membership" className="btn btn--secondary">
            Renew membership
          </Link>
        </div>
      ) : loadError ? (
        <p className="notice" role="alert">
          We couldn’t load your journal. Please check your connection, then reopen this page.
        </p>
      ) : loaded && !hasConsent(profile) ? (
        <ConsentInvite what="Before you write, please read how we care for your words." returnTo="/journal" />
      ) : loaded ? (
        <EntryEditor
          date={date}
          prompt={prompt}
          verseRef={verse.ref}
          entry={entry}
          onSaved={(e) => {
            setEntry(e);
            // Show today's entry in the list straight away.
            setPast((all) => [e, ...all.filter((x) => x.id !== e.id)]);
          }}
        />
      ) : (
        <p className="muted" role="status">
          One moment…
        </p>
      )}
      <p className="fine journal__private">Your journal is private. Only you can read it.</p>

      <section className="section" aria-labelledby="your-entries">
        <div className="journal__past-head">
          <h2 id="your-entries" className="choice-group__title">
            Your entries
          </h2>
          <Link to="/journal/answered" className="btn btn--quiet">
            Answered prayers
          </Link>
        </div>
        {past.length > 0 && !readOnly ? <p className="fine">Open an entry to highlight words, lock it, or mark a prayer answered.</p> : null}
        {past.length === 0 ? (
          <p className="muted">Your entries will appear here once you save one. Open any entry to highlight words or mark a prayer answered.</p>
        ) : (
          <ul className="entry-list">
            {past.map((e) => (
              <li key={e.id}>
                <Link to={`/journal/${e.entry_date}`} className="entry-list__item">
                  <span className="entry-list__date">{e.entry_date === date ? `Today · ${longDate(e.entry_date)}` : longDate(e.entry_date)}</span>
                  <span className="entry-list__preview">{e.body.split('\n')[0].slice(0, 90) || 'Empty entry'}</span>
                  <span className="entry-list__tags">
                    {e.locked ? <span>Locked</span> : null}
                    {e.answered_at ? <span className="entry-list__answered">Answered</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
