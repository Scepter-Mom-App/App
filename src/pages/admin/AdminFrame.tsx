import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { isAdmin } from '../../lib/gifts';
import { NotFound } from '../NotFound';

const TABS = [
  ['/admin', 'Overview'],
  ['/admin/prayers', 'Prayers'],
  ['/admin/verses', 'Verses'],
  ['/admin/codes', 'Codes'],
  ['/admin/feedback', 'Feedback'],
  ['/admin/safety', 'Safety test'],
  ['/admin/switches', 'Switches'],
] as const;

/**
 * Every admin page: only Barbara (an admins row) can open it; everyone else sees "page not found".
 * The database checks again on every call. Children render only once she is confirmed.
 */
export function AdminFrame({ title, children }: { title: string; children: ReactNode }) {
  const { client, ready, session } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    if (!client || !session) return;
    isAdmin(client).then(setAllowed, () => setAllowed(false));
  }, [client, session]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;
  if (allowed === null) {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }
  if (!allowed) return <NotFound />;
  return (
    <div className="admin stack">
      <p className="marker">
        <i>Admin</i>
      </p>
      <nav className="admin-tabs" aria-label="Admin">
        {TABS.map(([to, label]) => (
          <NavLink key={to} to={to} end className="admin-tabs__link">
            {label}
          </NavLink>
        ))}
      </nav>
      <h1 className="h-serif">{title}</h1>
      <div className="bar" aria-hidden="true" />
      {children}
    </div>
  );
}
