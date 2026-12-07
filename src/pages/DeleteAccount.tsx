import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Checkbox } from '../components';
import { useAuth } from '../auth/AuthProvider';
import { deleteAccount } from '../lib/account';

/**
 * Settings → "Delete my account" (Milestone 10). Two steps: open it, then tick "I understand" and confirm.
 * A paid membership ends today with no refund (Barbara, 2026-12-07), and she is told so before she confirms.
 */
export function DeleteAccount({ paying, canExport }: { paying: boolean; canExport: boolean }) {
  const { client } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!client || !sure) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(client);
      // The goodbye page finishes signing her out (signing out here would send Settings to the sign-in page first).
      navigate('/goodbye', { replace: true, state: { deleted: true } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again in a moment.');
      setBusy(false);
    }
  }

  return (
    <section className="stack section" aria-labelledby="set-delete">
      <h2 id="set-delete" className="choice-group__title">
        Delete account
      </h2>
      {open ? (
        <div className="stack" role="group" aria-label="Delete my account">
          <p>
            This deletes your account and everything in it: your journal, prayers, highlighted words, prayer requests, saved answers and
            settings. It can’t be undone.
          </p>
          {paying ? <p>Your membership ends today, and you won’t be charged again. There’s no refund for the time left.</p> : null}
          {canExport ? (
            <p className="fine">
              Want to keep your journal? <Link to="/journal/export">Save a copy first</Link>.
            </p>
          ) : null}
          <Checkbox label="I understand this can’t be undone." checked={sure} onChange={setSure} />
          <Button variant="secondary" block disabled={!sure || busy} onClick={confirm}>
            {busy ? 'Deleting…' : 'Delete my account and everything in it'}
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              setOpen(false);
              setSure(false);
            }}
          >
            Cancel
          </Button>
          {error ? (
            <p className="notice" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <Button variant="quiet" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      )}
    </section>
  );
}

/** After deleting. Public: she is signed out by now. */
export function Goodbye() {
  const { signOut } = useAuth();
  const deleted = Boolean((useLocation().state as { deleted?: boolean } | null)?.deleted);
  useEffect(() => {
    if (deleted) signOut().catch(() => {});
  }, [deleted, signOut]);
  return (
    <div className="stack">
      <h1 className="h-serif">Your account is deleted.</h1>
      <p className="lede">Everything you wrote in Scepter is gone. Thank you for praying with us. God is still with you, every morning and every night.</p>
      <p>
        <Link to="/" className="btn btn--quiet">
          Back to the start
        </Link>
      </p>
    </div>
  );
}
