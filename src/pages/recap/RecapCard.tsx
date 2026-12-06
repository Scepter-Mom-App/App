import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { fetchMembership, isMember } from '../../lib/membership';
import { fetchStoredRecap, weekToOffer } from '../../lib/recap';
import { weekLabel } from '../../../supabase/functions/_shared/recap.ts';

/**
 * "Your week with God" card: Sunday morning to Tuesday night, at the top of Today and the journal,
 * only if she prayed or wrote that week. Opens the look-back; it never plays by itself.
 */
export function RecapCard({ from }: { from: string }) {
  const { client, session } = useAuth();
  const [week, setWeek] = useState<string | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    let cancelled = false;
    const uid = session.user.id;
    (async () => {
      const w = await weekToOffer(client, uid);
      if (!w) return;
      // Written already, or she's a member (the look-back is written for members).
      const ok = (await fetchStoredRecap(client, uid, w).catch(() => null)) || isMember(await fetchMembership(client, uid).catch(() => null));
      if (ok && !cancelled) setWeek(w);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [client, session]);

  if (!week) return null;
  return (
    <Link to={`/recap/${week}`} state={{ from }} className="recap-card">
      <span className="recap-card__marker">
        <b>Your week with God</b>
        <span>{weekLabel(week)}</span>
      </span>
      <span className="recap-card__title">A look back at your week.</span>
      <span className="recap-card__open">Open</span>
    </Link>
  );
}
