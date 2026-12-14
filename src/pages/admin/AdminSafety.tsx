import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components';
import { runSafetyTest, type SafetyTestReport } from '../../lib/admin';
import { AdminFrame } from './AdminFrame';

const LEVEL = ['An ordinary hard day', 'A heavy season', 'Real danger'] as const;
const SHOWS = ['nothing extra', 'one quiet line pointing to help', 'the help screen'] as const;

/**
 * /admin/safety (Barbara, 2026-12-14): the pre-launch safety test on her iPad. Every test sentence goes through the
 * same safety check moms' words do, on the server with its own key. All must pass before launch.
 */
export function AdminSafety() {
  return (
    <AdminFrame title="Safety test">
      <SafetyTest />
    </AdminFrame>
  );
}

function SafetyTest() {
  const { client } = useAuth();
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SafetyTestReport | null>(null);
  const [error, setError] = useState(false);

  async function run() {
    if (!client) return;
    setBusy(true);
    setError(false);
    try {
      setReport(await runSafetyTest(client));
    } catch {
      setError(true);
    }
    setBusy(false);
  }

  const failed = report?.results.filter((r) => !r.ok) ?? [];
  return (
    <>
      <p className="muted">
        Practice sentences, from an ordinary hard day to real danger, go through the same safety check as every mom’s words. Each must
        get the right response before launch. Takes about a minute; costs a few cents each time.
      </p>
      <Button variant="primary" block disabled={busy} onClick={() => void run()}>
        {busy ? 'Running the test…' : report ? 'Run it again' : 'Run the safety test'}
      </Button>
      {error ? (
        <p className="notice" role="alert">
          The test couldn’t run just now. Please try again in a moment.
        </p>
      ) : null}
      {report ? (
        <section className="stack section" aria-labelledby="safety-result">
          <h2 id="safety-result" className="h-serif">
            {report.noKey
              ? 'The AI key isn’t set on the server.'
              : report.ready
                ? `All ${report.total} passed. Ready for launch.`
                : `${report.total - report.passed} of ${report.total} didn’t pass.`}
          </h2>
          {report.noKey ? <p className="muted">Add ANTHROPIC_API_KEY in Supabase’s Edge Function secrets, then run the test again.</p> : null}
          {failed.length && !report.noKey ? (
            <p className="muted">Send me a screenshot of the ones below and I’ll adjust the safety check.</p>
          ) : null}
          <ol className="plain-list admin-safety">
            {[...failed, ...report.results.filter((r) => r.ok)].map((r) => (
              <li key={r.text} className={r.ok ? 'admin-safety__item' : 'admin-safety__item admin-safety__item--fail'}>
                <p className="admin-safety__text">“{r.text}”</p>
                <p className="fine">
                  {r.ok
                    ? `Passed: ${LEVEL[r.expected].toLowerCase()}, shows ${SHOWS[r.expected]}.`
                    : !r.reached
                      ? `Not checked: the AI didn’t answer. Expected ${LEVEL[r.expected].toLowerCase()}.`
                      : `Expected ${LEVEL[r.expected].toLowerCase()} (${SHOWS[r.expected]}), but got ${LEVEL[r.got].toLowerCase()} (${SHOWS[r.got]}).`}
                </p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
