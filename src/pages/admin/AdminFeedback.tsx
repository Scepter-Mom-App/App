import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { fetchCancelFeedback, type CancelFeedback } from '../../lib/admin';
import { AdminFrame } from './AdminFrame';

const day = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const PLAN: Record<string, string> = { founding: 'Founding', yearly: 'Yearly', monthly: 'Monthly' };

/**
 * /admin/feedback: answers to "What could we have done better?" from the cancellation email (Barbara, 2026-12-09).
 * Anonymous (names hidden as [name], no email) unless she ticked "It's okay to write back to me".
 */
export function AdminFeedback() {
  return (
    <AdminFrame title="Feedback">
      <List />
    </AdminFrame>
  );
}

function List() {
  const { client } = useAuth();
  const [rows, setRows] = useState<CancelFeedback[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!client) return;
    fetchCancelFeedback(client).then(setRows, () => setError('We couldn’t load the answers. Please reload.'));
  }, [client]);

  return (
    <>
      <p className="muted">
        Answers to “What could we have done better?” from the email a mom gets when she cancels. Her email address shows only if she
        ticked “It’s okay to write back to me”; otherwise names are replaced with [name].
      </p>
      {error ? (
        <p className="notice" role="alert">
          {error}
        </p>
      ) : null}
      {rows === null && !error ? <p className="muted">One moment…</p> : null}
      {rows?.length === 0 ? <p className="muted">No answers yet.</p> : null}
      <ol className="plain-list admin-prayers">
        {rows?.map((r, i) => (
          <li key={i} className="admin-prayer stack">
            <p className="fine">
              {day(r.answered_on)}
              {r.plan ? ` · ${PLAN[r.plan] ?? r.plan}` : ''}
              {r.email ? (
                <>
                  {' · '}
                  <a href={`mailto:${r.email}`}>{r.email}</a>
                </>
              ) : null}
            </p>
            <p className="admin-prayer__text">{r.answer}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
