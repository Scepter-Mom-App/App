import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { fetchSwitches, openDuringMaintenance } from '../lib/switches';

/**
 * Maintenance page (Barbara, 2026-12-18; docs/incident-response-plan.md). Shown instead of the app while Barbara has
 * the maintenance switch on (Admin › Switches). Help, the legal pages and the admin area stay open; the footer keeps "In crisis? Call or text 988" and More help. Checked when the
 * app opens and when she comes back to it; if the switch can't be read, the app opens as usual.
 */
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { client } = useAuth();
  const { pathname, search } = useLocation();
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!client) return;
    let live = true;
    const check = () => {
      fetchSwitches(client).then((s) => {
        if (live) setOn(Boolean(s?.maintenance));
      });
    };
    check();
    const back = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', back);
    };
  }, [client]);

  if (on && !openDuringMaintenance(pathname, search)) return <Maintenance />;
  return <>{children}</>;
}

export function Maintenance() {
  return (
    <div className="stack">
      <p className="marker">
        <i>Scepter</i>
      </p>
      <h1 className="h-serif">We’ll be back soon.</h1>
      <div className="bar" aria-hidden="true" />
      <p className="lede">Scepter is closed for a little while as we take care of something. Please come back later.</p>
    </div>
  );
}
