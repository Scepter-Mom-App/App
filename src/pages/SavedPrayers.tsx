import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { fetchSavedPrayers, type Prayer } from '../lib/prayer';
import { PrayerCard } from './today/PrayerCard';

export function SavedPrayers() {
  const { client, ready, session } = useAuth();
  const [prayers, setPrayers] = useState<Prayer[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!client || !session) return;
    fetchSavedPrayers(client, session.user.id).then(setPrayers, () => setError(true));
  }, [client, session]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  return (
    <div className="saved stack">
      <h1 className="h2">Saved prayers</h1>
      {error ? (
        <p className="notice" role="alert">
          We couldn’t load your prayers. Please check your connection.
        </p>
      ) : prayers === null ? (
        <p className="muted" role="status">
          One moment…
        </p>
      ) : prayers.length === 0 ? (
        <p className="muted">Prayers you save will be kept here. Tap “Save” under any prayer.</p>
      ) : (
        prayers.map((p) => (
          <PrayerCard key={p.id} prayer={p} onChange={(next) => setPrayers((all) => (all ?? []).map((x) => (x.id === next.id ? next : x)).filter((x) => x.saved))} />
        ))
      )}
      <p>
        <Link to="/" className="btn btn--quiet">
          Back to today
        </Link>
      </p>
    </div>
  );
}
