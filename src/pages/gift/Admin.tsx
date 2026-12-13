import { useEffect, useState, type FormEvent } from 'react';
import { Button, TextField } from '../../components';
import { Checkbox } from '../../components/Checkbox';
import { useAuth } from '../../auth/AuthProvider';
import { batchCodes, createChurchCodes, giftCounts, listChurchBatches, type ChurchBatch } from '../../lib/gifts';
import { redeemLink } from '../../../supabase/functions/_shared/gifts.ts';
import { appUrl } from '../../lib/supabase';
import { fetchSponsorship, type Sponsorship } from '../../lib/church';
import { formatPrice } from '../../../supabase/functions/_shared/plans.ts';
import { AdminFrame } from '../admin/AdminFrame';

const shortDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function inAYear(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

/** Barbara's page: church codes and gift numbers (/admin/codes). Only admins can open it (checked by the database). */
export function Admin() {
  return (
    <AdminFrame title="Codes">
      <Codes />
    </AdminFrame>
  );
}

function Codes() {
  const { client } = useAuth();
  const [batches, setBatches] = useState<ChurchBatch[]>([]);
  const [gifts, setGifts] = useState<{ sold: number; redeemed: number } | null>(null);
  const [sponsorship, setSponsorship] = useState<Sponsorship | null>(null);
  const [sponsored, setSponsored] = useState(false);
  const [church, setChurch] = useState('');
  const [count, setCount] = useState('25');
  const [until, setUntil] = useState(inAYear);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; codes: { code: string; redeemed: boolean }[] } | null>(null);
  const [copied, setCopied] = useState('');

  async function refresh() {
    if (!client) return;
    // The counters never stop the rest of the page.
    fetchSponsorship(client).then(setSponsorship, () => setSponsorship(null));
    const [b, g] = await Promise.all([listChurchBatches(client), giftCounts(client)]);
    setBatches(b);
    setGifts(g);
  }

  useEffect(() => {
    refresh().catch(() => setError('We couldn’t load the codes. Please reload.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  async function make(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setBusy(true);
    setError(null);
    try {
      const id = await createChurchCodes(client, church.trim(), Number(count), until, sponsored);
      setChurch('');
      setSponsored(false);
      await refresh();
      await show(id);
    } catch (err) {
      const msg = (err as { message?: string })?.message ?? '';
      setError(/between 1 and 500/.test(msg) ? 'Choose between 1 and 500 codes.' : /future/.test(msg) ? 'The end date must be after today.' : 'We couldn’t make the codes. Please try again.');
    }
    setBusy(false);
  }

  async function show(id: string) {
    if (!client) return;
    if (open?.id === id) {
      setOpen(null);
      return;
    }
    setCopied('');
    setOpen({ id, codes: await batchCodes(client, id) });
  }

  async function copyUnused(b: ChurchBatch) {
    if (!open || open.id !== b.id) return;
    const lines = open.codes.filter((c) => !c.redeemed).map((c) => `${c.code}  ${redeemLink(appUrl(), c.code)}`);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(`Copied ${lines.length} unused ${lines.length === 1 ? 'code' : 'codes'}, each with its link.`);
    } catch {
      setCopied('Copying isn’t allowed here. Select the codes and copy them by hand.');
    }
  }

  const valid = church.trim().length >= 2 && Number(count) >= 1 && Number(count) <= 500 && until > new Date().toISOString().slice(0, 10);

  return (
    <>

      <section className="stack section" aria-labelledby="admin-gifts">
        <h2 id="admin-gifts" className="choice-group__title">
          Gifts
        </h2>
        <p>{gifts ? `${gifts.sold} given · ${gifts.redeemed} used` : 'One moment…'}</p>
      </section>

      <section className="stack section" aria-labelledby="admin-sponsor">
        <h2 id="admin-sponsor" className="choice-group__title">
          Sponsored memberships
        </h2>
        {sponsorship ? (
          <dl className="admin__counts">
            <div>
              <dt>Paid memberships</dt>
              <dd>{sponsorship.paid}</dd>
            </div>
            <div>
              <dt>Sponsored, earned</dt>
              <dd>{sponsorship.earned}</dd>
            </div>
            <div>
              <dt>Sponsored, given</dt>
              <dd>{sponsorship.given}</dd>
            </div>
          </dl>
        ) : (
          <p>One moment…</p>
        )}
        <p className="fine">
          One sponsored membership for every 10 paid (members who have paid, gifts, and memberships churches bought). Given = codes you made
          with “Sponsored” ticked.
        </p>
      </section>

      <section className="stack section" aria-labelledby="admin-new">
        <h2 id="admin-new" className="choice-group__title">
          New church codes
        </h2>
        <form className="stack" onSubmit={make} noValidate>
          <TextField label="Church name" hint="For a sponsored code, any name you’ll recognize, like “Sponsored, December”." maxLength={120} value={church} onChange={(e) => setChurch(e.target.value)} />
          <TextField label="Number of codes" hint="Between 1 and 500. Each code gives one mom one free year." type="number" inputMode="numeric" min={1} max={500} value={count} onChange={(e) => setCount(e.target.value)} />
          <TextField label="Codes can be used until" hint="After this date, unused codes stop working. Years already started continue." type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          <Checkbox label="Sponsored: for a mom who asked for a sponsored membership" checked={sponsored} onChange={setSponsored} />
          {error ? (
            <p className="notice" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" block disabled={busy || !valid}>
            {busy ? 'Making codes…' : 'Make codes'}
          </Button>
        </form>
      </section>

      <section className="stack section" aria-labelledby="admin-churches">
        <h2 id="admin-churches" className="choice-group__title">
          Churches
        </h2>
        {batches.length === 0 ? <p className="muted">No church codes yet.</p> : null}
        <ul className="plain-list admin__batches">
          {batches.map((b) => (
            <li key={b.id} className="admin__batch stack">
              <div>
                <p className="admin__church">{b.church_name}</p>
                <p className="fine">
                  {b.paid_cents !== null ? `Bought ${shortDate(b.created_at)} · ${b.total} memberships · ${formatPrice(b.paid_cents)} paid` : `Made ${shortDate(b.created_at)}`}
                  {b.sponsored ? ' · Sponsored' : ''}
                </p>
                <p className="fine">
                  {b.used} of {b.total} used · until {shortDate(b.expires_on)}
                  {b.expires_on < new Date().toISOString().slice(0, 10) ? ' (ended)' : ''}
                </p>
                {b.contact_name || b.contact_email ? (
                  <p className="fine">
                    Contact: {[b.contact_name, b.contact_email].filter(Boolean).join(', ')}
                  </p>
                ) : null}
              </div>
              <Button variant="quiet" onClick={() => show(b.id)} aria-expanded={open?.id === b.id}>
                {open?.id === b.id ? 'Hide codes' : 'Show codes'}
              </Button>
              {open?.id === b.id ? (
                <div className="stack">
                  <ul className="plain-list admin__codes">
                    {open.codes.map((c) => (
                      <li key={c.code} className={c.redeemed ? 'admin__code admin__code--used' : 'admin__code'}>
                        <span className="admin__code-text">{c.code}</span>
                        <span className="fine">{c.redeemed ? 'Used' : 'Unused'}</span>
                      </li>
                    ))}
                  </ul>
                  <Button variant="secondary" block onClick={() => copyUnused(b)}>
                    Copy unused codes
                  </Button>
                  {copied ? (
                    <p className="fine" role="status">
                      {copied}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
