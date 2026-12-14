import { useEffect } from 'react';
import { Link } from 'react-router-dom';

const RETRY_KEY = 'scepter.notFoundRetry';

/**
 * A link from an email can open an older saved copy of the app that doesn't know a newer page yet
 * (Barbara, 2026-12-14: the church cards link). Ask for the newest version and reload once per page
 * per visit; if the page still isn't there, it really isn't.
 */
function refreshOnce() {
  if (/jsdom/.test(navigator.userAgent)) return; // tests: there is no newer copy to fetch
  try {
    const here = location.pathname;
    if (sessionStorage.getItem(RETRY_KEY) === here) return;
    sessionStorage.setItem(RETRY_KEY, here);
  } catch {
    return;
  }
  const reload = () => location.reload();
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  if (!sw?.getRegistration) return reload();
  sw.getRegistration()
    .then((reg) => reg?.update())
    .catch(() => {})
    .finally(() => setTimeout(reload, 1500));
}

/** `refresh`: only for an unknown address (the catch-all route), not for pages she simply can't open. */
export function NotFound({ refresh = false }: { refresh?: boolean }) {
  useEffect(() => {
    if (refresh) refreshOnce();
  }, [refresh]);
  return (
    <div className="stack">
      <h1 className="h2">This page isn't here.</h1>
      <p className="muted">The link may be old. Let's take you back.</p>
      <Link to="/" className="btn btn--primary">
        Go to the beginning
      </Link>
    </div>
  );
}
