import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Scripture, TextField } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { localDate, longDate } from '../../lib/dates';
import { listAllEntries, listEntries, searchEntries, type Entry } from '../../lib/journal';
import { useJournalDay } from '../../lib/journalDay';
import { fetchMembership, isMember } from '../../lib/membership';
import { hasConsent } from '../../lib/profile';
import { ConsentInvite } from '../Consent';
import { RecapCard } from '../recap/RecapCard';
import { listRecaps, type StoredRecap } from '../../lib/recap';
import { weekLabel } from '../../../supabase/functions/_shared/recap.ts';

const MODE_LABEL: Record<string, string> = { today: 'Today', story: 'My story', free: 'Free write' };

/** The journal: three ways in ("Come boldly" in four movements, My story, Free write) and her entries. */
export function Journal() {
  const { client, ready, session, profile } = useAuth();
  const date = useMemo(() => localDate(), []);
  const day = useJournalDay(client, session?.user.id, date, profile?.heart_categories);
  const [loaded, setLoaded] = useState(false);
  const [past, setPast] = useState<Entry[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [member, setMember] = useState<boolean | null>(null);
  const [lookBacks, setLookBacks] = useState<StoredRecap[]>([]);
  // Search: every entry is read once she starts typing; the words she types never leave this phone.
  const [query, setQuery] = useState('');
  const [everything, setEverything] = useState<Entry[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const searching = query.trim().length > 0;
  const hits = useMemo(() => (searching ? searchEntries(everything ?? past, query) : []), [searching, everything, past, query]);

  function onSearch(value: string) {
    setQuery(value);
    if (value.trim() && everything === null && !searchLoading && client && session) {
      setSearchLoading(true);
      setSearchError(false);
      listAllEntries(client, session.user.id)
        .then(setEverything)
        .catch(() => setSearchError(true))
        .finally(() => setSearchLoading(false));
    }
  }

  useEffect(() => {
    if (!client || !session) return;
    const uid = session.user.id;
    Promise.all([listEntries(client, uid), fetchMembership(client, uid)])
      .then(([all, m]) => {
        setMember(isMember(m));
        setPast(all);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoaded(true));
    listRecaps(client, uid)
      .then(setLookBacks)
      .catch(() => {});
  }, [client, session]);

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
  const story = Boolean(profile?.personalization_enabled);

  return (
    <div className="journal stack">
      <RecapCard from="/journal" />
      <p className="marker">
        <i>Journal</i>
        <span>{longDate(date)}</span>
      </p>
      {readOnly || !day?.verseRef ? null : <Scripture text={day.verseText} reference={day.verseRef} />}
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
        <nav className="journal-start choice-group__list" aria-label="Start an entry">
          <Link to="/journal/new/today" className="choice">
            <span className="choice__text">
              <span className="choice__label">Today</span>
              <span className="choice__hint">Come boldly, in four short steps with today’s verse. One line is enough.</span>
            </span>
          </Link>
          {story ? (
            <Link to="/journal/new/story" className="choice">
              <span className="choice__text">
                <span className="choice__label">My story</span>
                <span className="choice__hint">Questions shaped by what you’ve been carrying lately.</span>
              </span>
            </Link>
          ) : null}
          <Link to="/journal/new/free" className="choice">
            <span className="choice__text">
              <span className="choice__label">Free write</span>
              <span className="choice__hint">A blank page.</span>
            </span>
          </Link>
        </nav>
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
        <p className="fine">
          <Link to="/journal/requests">Prayer requests</Link> · <Link to="/journal/words">Your words</Link>
        </p>
        {past.length > 0 ? (
          <TextField label="Search your journal" type="search" enterKeyHint="search" autoComplete="off" value={query} onChange={(e) => onSearch(e.target.value)} />
        ) : null}
        {searching ? (
          <>
            <p className="fine" role="status">
              {searchError
                ? 'Your entries couldn’t be searched just now. Please try again in a moment.'
                : searchLoading && hits.length === 0
                  ? 'One moment…'
                  : hits.length === 0
                    ? 'Nothing found. Try a different word.'
                    : ''}
            </p>
            {hits.length ? (
              <ul className="entry-list">
                {hits.map(({ entry: e, snippet }) => (
                  <li key={e.id}>
                    <Link to={`/journal/e/${e.id}`} className="entry-list__item">
                      <span className="entry-list__date">{e.entry_date === date ? `Today · ${longDate(e.entry_date)}` : longDate(e.entry_date)}</span>
                      <span className="entry-list__preview">{snippet}</span>
                      <span className="entry-list__tags">
                        {e.locked ? <span>Locked</span> : null}
                        {e.answered_at ? <span className="entry-list__answered">Answered</span> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : past.length === 0 ? (
          <p className="muted">Your entries will appear here once you save one. Open any entry to highlight words or mark a prayer answered.</p>
        ) : (
          <ul className="entry-list">
            {past.map((e) => (
              <li key={e.id}>
                <Link to={`/journal/e/${e.id}`} className="entry-list__item">
                  <span className="entry-list__date">
                    {e.entry_date === date ? `Today · ${longDate(e.entry_date)}` : longDate(e.entry_date)}
                    {e.mode && e.mode !== 'free' ? ` · ${MODE_LABEL[e.mode]}` : ''}
                  </span>
                  <span className="entry-list__preview">{(e.body.split('\n')[0] || e.linger_word || '').slice(0, 90) || 'Empty entry'}</span>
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

      {lookBacks.length ? (
        <section className="section" aria-labelledby="look-backs">
          <h2 id="look-backs" className="choice-group__title">
            Look-backs
          </h2>
          <ul className="entry-list">
            {lookBacks.map((r) => (
              <li key={r.week_start}>
                <Link to={`/recap/${r.week_start}`} state={{ from: '/journal' }} className="entry-list__item">
                  <span className="entry-list__date">Your week with God · {weekLabel(r.week_start)}</span>
                  <span className="entry-list__preview">{r.word}.</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
