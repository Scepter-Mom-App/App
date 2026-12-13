import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { fetchChurchReport, longDay, tokenFromHash, type ChurchReport as Report } from '../../lib/church';

/**
 * A church's private report (Barbara, 2026-12-13): how many codes are used and how many remain. Counts only: never
 * which moms, never any details. Private link from the church's email; no sign-in.
 */
export function ChurchReport() {
  const { client } = useAuth();
  const { hash } = useLocation();
  const token = tokenFromHash(hash);
  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  useEffect(() => {
    if (!client || !token) {
      setState('missing');
      return;
    }
    let cancelled = false;
    fetchChurchReport(client, token)
      .then((r) => {
        if (cancelled) return;
        setReport(r);
        setState(r ? 'ready' : 'missing');
      })
      .catch(() => !cancelled && setState('error'));
    return () => {
      cancelled = true;
    };
  }, [client, token]);

  if (state === 'loading') {
    return (
      <p className="muted" role="status">
        One moment…
      </p>
    );
  }
  if (state !== 'ready' || !report) {
    return (
      <div className="stack">
        <h1 className="h2">{state === 'error' ? 'We couldn’t load this page just now.' : 'We couldn’t find this page.'}</h1>
        <p className="muted">
          {state === 'error' ? 'Please reload the page in a moment. ' : 'Please open the link from your email again. '}
          If it still doesn’t work, write to hello@scepter.mom and we’ll help.
        </p>
      </div>
    );
  }

  const remaining = report.total - report.redeemed;
  const ended = report.expiresOn < new Date().toISOString().slice(0, 10);
  return (
    <div className="church-report stack">
      <p className="marker">
        <i>{report.churchName}</i>
      </p>
      <h1 className="h-serif">Your memberships</h1>
      <dl className="church-report__numbers">
        <div>
          <dt>Used</dt>
          <dd>{report.redeemed}</dd>
        </div>
        <div>
          <dt>Remaining</dt>
          <dd>{remaining}</dd>
        </div>
      </dl>
      <p className="muted">
        {report.redeemed} of {report.total} {report.total === 1 ? 'code' : 'codes'} {report.redeemed === 1 ? 'has' : 'have'} been used.{' '}
        {ended ? `Unused codes stopped working on ${longDay(report.expiresOn)}.` : `Unused codes can be used until ${longDay(report.expiresOn)}.`}
      </p>
      <p className="fine">This page shows only how many codes are used. It never shows who used them; what each mom writes and prays stays private.</p>
    </div>
  );
}
