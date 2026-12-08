import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { fetchMetrics, fetchPaywall, paywallRows, type Metrics, type PaywallCount } from '../../lib/admin';
import { AdminFrame } from './AdminFrame';

/** /admin: simple numbers (counts only, never anyone's words). */
export function AdminOverview() {
  return (
    <AdminFrame title="Overview">
      <Numbers />
    </AdminFrame>
  );
}

function Numbers() {
  const { client } = useAuth();
  const [m, setM] = useState<Metrics | null>(null);
  const [paywall, setPaywall] = useState<PaywallCount[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!client) return;
    fetchMetrics(client).then(setM, () => setError('We couldn’t load the numbers. Please reload.'));
    fetchPaywall(client).then(setPaywall, () => setPaywall([]));
  }, [client]);

  if (error) {
    return (
      <p className="notice" role="alert">
        {error}
      </p>
    );
  }
  if (!m) return <p className="muted">One moment…</p>;
  const paying = m.paying_monthly + m.paying_yearly + m.paying_founding;
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const groups: [string, [string, number][]][] = [
    [
      'Moms',
      [
        ['Signed up', m.signups_total],
        ['This week', m.signups_7d],
        ['Last 30 days', m.signups_30d],
        ['Finished setting up', m.onboarded],
      ],
    ],
    [
      'Members',
      [
        ['Paying now', paying],
        ['Founding', m.paying_founding],
        ['Yearly', m.paying_yearly],
        ['Monthly', m.paying_monthly],
        ['In a free trial', m.trialing_now],
        ['Trials ever started', m.trials_started],
      ],
    ],
    ['Membership screen, this month', paywallRows(paywall, thisMonth)],
    ['Membership screen, last 6 months', paywallRows(paywall)],
    [
      'Leaving',
      [
        ['Cancelled, still until period end', m.cancelling],
        ['Memberships ended', m.cancelled],
      ],
    ],
    [
      'Gifts and churches',
      [
        ['Gifts sold', m.gifts_sold],
        ['Gifts used', m.gifts_redeemed],
        ['Church codes made', m.church_codes],
        ['Church codes used', m.church_redeemed],
        ['Free years running now', m.code_years_active],
      ],
    ],
  ];
  return (
    <>
      {groups.map(([title, rows]) => (
        <section key={title} className="stack section" aria-label={title}>
          <h2 className="choice-group__title">{title}</h2>
          <dl className="admin-stats">
            {rows.map(([label, n]) => (
              <div key={label} className="admin-stats__row">
                <dt>{label}</dt>
                <dd>{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p className="fine">Counts only. Nobody’s words are shown here.</p>
    </>
  );
}
