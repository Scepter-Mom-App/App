import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { CrisisLine } from '../../components/CrisisLine';
import { withSmallCaps } from '../../components/Scripture';
import { AI_NOTE } from '../../data/disclosures';
import versesFile from '../../data/verses.json';
import { lookup } from '../../../supabase/functions/_shared/scripture.ts';
import {
  WRITE_BACK_PROMPT,
  buildPages,
  coverLine,
  isMonday,
  issueNumber,
  weekLabel,
  type PageKey,
  type RecapPage,
} from '../../../supabase/functions/_shared/recap.ts';
import { fetchOwnWeek, loadRecap, markSeen, type OwnWeek, type StoredRecap } from '../../lib/recap';
import { currentTheme } from '../../lib/theme';
import '../../styles/recap.css';

type Blob = [left: number, top: number, width: number, height: number];
type Look = { bg: string; swash: string; ink: string; size: number; layout: [Blob, Blob, Blob] };

/** Each page keeps its own colorway and blob layout, whichever pages are showing (Barbara, 2026-12-06). */
const LOOKS: Record<PageKey, Look> = {
  word: { bg: '#4A1528', swash: '#C9637E', ink: '#F7EEE6', size: 4, layout: [[120, 40, 340, 260], [-90, 600, 300, 220], [200, 470, 140, 120]] },
  carried: { bg: '#2E3550', swash: '#55629A', ink: '#F2EEF4', size: 3.25, layout: [[120, 560, 360, 300], [-100, 60, 260, 180], [260, 330, 160, 140]] },
  prayers: { bg: '#A9B79A', swash: '#E08A5B', ink: '#1F1F17', size: 3.5, layout: [[-40, 300, 470, 170], [230, -40, 220, 200], [-60, 700, 220, 160]] },
  win: { bg: '#F2DFA6', swash: '#E8796B', ink: '#2A1410', size: 3.75, layout: [[-120, 250, 320, 320], [200, 640, 280, 220], [280, 90, 130, 110]] },
  answered: { bg: '#E6CDB8', swash: '#B5835A', ink: '#24160E', size: 3.75, layout: [[180, 380, 300, 300], [-120, -20, 300, 220], [-40, 680, 200, 150]] },
  verse: { bg: '#C7BEE0', swash: '#8E5A96', ink: '#1E1030', size: 2, layout: [[-40, -60, 470, 260], [40, 620, 320, 200], [300, 380, 150, 160]] },
  write: { bg: '#1E1018', swash: '#9C3D5C', ink: '#F7EEE6', size: 3, layout: [[-100, 520, 380, 360], [210, 40, 260, 220], [120, 380, 140, 120]] },
};
/**
 * At night (night theme on) each page keeps its own colour as a deep, dim shade (Barbara, 2026-12-07):
 * her backgrounds, blob colours and text colours, word for word. Buttons use the blob colour, never a light fill.
 */
const NIGHT: Record<PageKey, Pick<Look, 'bg' | 'swash' | 'ink'>> = {
  word: { bg: '#2E0D1A', swash: '#6E2742', ink: '#EAD9D6' },
  carried: { bg: '#1B2230', swash: '#3E4C68', ink: '#DCDDE6' },
  prayers: { bg: '#1F2619', swash: '#6B4128', ink: '#DCDCCB' },
  win: { bg: '#2C2210', swash: '#743A2E', ink: '#EEE1C4' },
  answered: { bg: '#2A2218', swash: '#5E4A32', ink: '#EADFCD' },
  verse: { bg: '#1C1630', swash: '#4E3460', ink: '#DED6EE' },
  write: { bg: '#120A10', swash: '#4E1F32', ink: '#E2D4D0' },
};
export function lookFor(key: PageKey, night: boolean): Look {
  return night ? { ...LOOKS[key], ...NIGHT[key] } : LOOKS[key];
}
const OPACITY = [1, 0.85, 0.7];

function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setVp(read()));
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return vp;
}

/**
 * Blobs: the phone layout as designed (390 × 844). On iPad the same layout is stretched to the whole screen.
 * Each blob is a 100px shape moved and sized with a transform only, so the iPad's graphics chip can glide it
 * between pages smoothly (changing left/top/width/height of a blurred shape redraws it every frame).
 */
const BASE = 100;
/** A blurred shape spreads about 30px past its edge: draw the soft gradient on a box that much larger. */
const SPREAD = 30;
function blobGlide(look: Look, k: number, vp: { w: number; h: number }): { outer: CSSProperties; inner: CSSProperties } {
  const wide = vp.w >= 768;
  const sx = wide ? vp.w / 390 : Math.min(vp.w, 520) / 390;
  const sy = wide ? vp.h / 844 : sx;
  const ss = wide ? Math.sqrt(sx * sy) * 1.15 : sx;
  const [l, t, w, h] = look.layout[k];
  const scaleX = (w * ss + 2 * SPREAD) / BASE;
  const scaleY = (h * ss + 2 * SPREAD) / BASE;
  return {
    outer: { transform: `translate3d(${l * sx - SPREAD}px, ${t * sy - SPREAD}px, 0) scale(${scaleX}, ${scaleY})`, opacity: OPACITY[k] },
    inner: { ['--rc-c' as string]: look.swash },
  };
}

const titleSize = (size: number, vp: { w: number }) => (vp.w >= 768 ? `${size * 1.4}rem` : `clamp(${size * 0.75}rem, ${size * 4}vw, ${size}rem)`);

/**
 * The verse page: a short verse keeps the full size; a long one (Matthew 6:25-26 is 60 words) steps down so it
 * reads like the other pages instead of filling the screen (Barbara, 2026-12-07).
 */
export function verseSize(text: string, vp: { w: number }): string {
  const words = text.trim().split(/\s+/).length;
  const k = words <= 24 ? 1 : Math.max(0.55, Math.sqrt(24 / words));
  if (vp.w >= 768) return `${Math.max(1.5, 2.8 * k).toFixed(3)}rem`;
  const max = Math.max(1.25, 2 * k);
  return `clamp(1.25rem, ${(8 * k).toFixed(2)}vw, ${max.toFixed(3)}rem)`;
}

/**
 * Film grain, drawn once into a small tile and repeated. (A live SVG noise filter with a blend mode made the
 * iPad recompose the whole screen on every frame of the moving colour, which looked choppy.)
 */
let grainTile: string | null | undefined;
function grainUrl(): string | null {
  if (grainTile !== undefined) return grainTile;
  grainTile = null;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() < 0.5 ? 0 : 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = Math.floor(Math.random() * 46);
      }
      ctx.putImageData(img, 0, 0);
      grainTile = `url(${c.toDataURL('image/png')})`;
    }
  } catch {
    /* no grain */
  }
  return grainTile;
}

function Grain({ opacity }: { opacity: number }) {
  const url = grainUrl();
  return url ? <div className="rc-grain" aria-hidden="true" style={{ backgroundImage: url, opacity }} /> : null;
}

type Status = 'loading' | 'ok' | 'quiet' | 'membership' | 'error';

/**
 * "Your week with God" (Barbara, 2026-12-02 and 2026-12-06): a short magazine of her week. A contents
 * page, then pages she opens in any order, each in its own colorway with slow-moving color. Never
 * autoplays; empty pages are left out; no counts anywhere.
 */
export function Recap() {
  const { week = '' } = useParams();
  const { client, ready, session, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = (location.state as { from?: string } | null)?.from ?? '/';
  const vp = useViewport();
  const [status, setStatus] = useState<Status>('loading');
  const [recap, setRecap] = useState<StoredRecap | null>(null);
  const [own, setOwn] = useState<OwnWeek | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  // Read once when the look-back opens: the theme never changes while she is in it.
  const [night] = useState(() => currentTheme() === 'dark');
  const titleRef = useRef<HTMLHeadingElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastRow = useRef(0);

  useEffect(() => {
    if (!client || !session || !isMonday(week)) return;
    const uid = session.user.id;
    Promise.all([loadRecap(client, uid, week), fetchOwnWeek(client, uid, week).catch(() => null)]).then(([r, o]) => {
      if (r.status !== 'ok') return setStatus(r.status);
      setRecap(r.recap);
      setSeen(new Set(r.recap.seen_pages ?? []));
      setOwn(o ?? { highlightedWord: null, savedPrayer: null, openRequests: [], answered: [], level2: false });
      setStatus('ok');
    });
  }, [client, session, week]);

  const pages: RecapPage[] = useMemo(() => (recap && own ? buildPages(recap, own) : []), [recap, own]);

  const open = useCallback(
    (i: number) => {
      const key = pages[i].key;
      setCurrent(i);
      setSeen((prev) => {
        if (prev.has(key)) return prev;
        const next = new Set(prev).add(key);
        if (client && session) markSeen(client, session.user.id, week, [...next]).catch(() => {});
        return next;
      });
    },
    [pages, client, session, week],
  );

  const contents = useCallback(() => {
    setCurrent(null);
  }, []);

  // Move focus with the reader: to the page title when a page opens, back to its row on Contents.
  useEffect(() => {
    if (current !== null) {
      lastRow.current = current;
      titleRef.current?.focus();
    } else rowRefs.current[lastRow.current]?.focus();
  }, [current]);

  useEffect(() => {
    if (current === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') contents();
      if (e.key === 'ArrowRight') open((current + 1) % pages.length);
      if (e.key === 'ArrowLeft') open((current + pages.length - 1) % pages.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, pages.length, open, contents]);

  if (!client || (ready && !session)) return <Navigate to="/" replace />;
  if (!isMonday(week)) return <Navigate to="/journal" replace />;

  const page = current !== null ? pages[current] : null;
  const look = page ? lookFor(page.key, night) : null;
  /** A filled button: dark ink by day; at night the page's blob colour, so nothing bright shines. */
  const solid = look ? (night ? { background: look.swash, color: look.ink, borderColor: look.swash } : { background: look.ink, color: look.bg, borderColor: look.ink }) : {};
  const total = String(pages.length).padStart(2, '0');
  const coverWord = pages[0]?.title?.replace(/\.$/, '') ?? '';

  return (
    <div className="recap">
      <section className="rc-screen rc-cover" aria-label="Your week with God" hidden={page !== null}>
        <div className="rc-blob rc-lava1 rc-cb0" aria-hidden="true" />
        <div className="rc-blob rc-lava2 rc-cb1" aria-hidden="true" />
        <div className="rc-blob rc-lava3 rc-cb2" aria-hidden="true" />
        <div className="rc-cgrid">
          <div className="rc-wrap">
            <div className="rc-mast">
              <span className="rc-wordmark">
                Scepter<b>.</b>
              </span>
              <span className="rc-marker">
                <i className="rc-tyrian">Your week with God</i>
                <span className="rc-grey">No. {issueNumber(week, profile?.onboarded_at?.slice(0, 10) ?? null)}</span>
              </span>
            </div>
            {status === 'ok' ? (
              <>
                <h1 className="rc-word">
                  {coverWord}
                  <span className="rc-tyrian">.</span>
                </h1>
                <div className="rc-bar" aria-hidden="true" />
                <p className="rc-dek">{coverLine(pages.length)}</p>
              </>
            ) : (
              <>
                <h1 className="rc-word rc-word--sm">{status === 'loading' ? 'One moment…' : 'Your week.'}</h1>
                <div className="rc-bar" aria-hidden="true" />
                <p className="rc-dek" role={status === 'loading' ? 'status' : undefined}>
                  {status === 'loading'
                    ? 'Gathering your week.'
                    : status === 'quiet'
                      ? 'There’s no look-back for this week. God was with you all the same.'
                      : status === 'membership'
                        ? 'Your weekly look-back is part of Scepter membership.'
                        : 'We couldn’t open your week just now. Please check your connection and try again.'}
                </p>
              </>
            )}
          </div>
          <div className="rc-toc">
            {status === 'ok' ? (
              <>
                <p className="rc-marker rc-toc__head">
                  <i className="rc-tyrian">In this issue</i>
                  <span className="rc-grey">{weekLabel(week)}</span>
                </p>
                <nav aria-label="Pages">
                  {pages.map((p, i) => (
                    <button
                      key={p.key}
                      type="button"
                      ref={(el) => {
                        rowRefs.current[i] = el;
                      }}
                      className={`rc-row${seen.has(p.key) ? ' rc-row--seen' : ''}`}
                      aria-label={`${p.label}${seen.has(p.key) ? ', read' : ''}`}
                      onClick={() => open(i)}
                    >
                      <span className="rc-row__num">{p.num}</span>
                      <span className="rc-row__t">{p.label}</span>
                      <span className="rc-row__dot" aria-hidden="true" />
                    </button>
                  ))}
                </nav>
                {own?.level2 ? (
                  <p className="rc-support">
                    If this week was heavy, <Link to="/support">help is here</Link>, any time.
                  </p>
                ) : null}
              </>
            ) : status === 'membership' ? (
              <Link to="/membership" className="rc-btn rc-btn--ink">
                See membership
              </Link>
            ) : null}
            <Link to={returnTo} className="rc-close">
              Close
            </Link>
            <div className="rc-cover__line">
              <CrisisLine />
            </div>
          </div>
        </div>
        <Grain opacity={night ? 0.1 : 0.28} />
      </section>

      {page && look ? (
        <section
          className="rc-screen rc-page"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rc-title"
          style={{ backgroundColor: look.bg, color: look.ink }}
        >
          {[0, 1, 2].map((k) => (
            <div key={k} className="rc-glide" style={blobGlide(look, k, vp).outer} aria-hidden="true">
              <div className={`rc-blob rc-lava${k + 1}`} style={blobGlide(look, k, vp).inner} />
            </div>
          ))}
          <Grain opacity={night ? 0.12 : 0.32} />
          <div className="rc-wrap">
            <div className="rc-pagebar">
              <span className="rc-marker">
                <i>{page.num}</i>
                <span>{page.kicker}</span>
              </span>
              <button type="button" className="rc-linkbtn" onClick={contents}>
                Contents
              </button>
            </div>
            {/* The line goes out one equal step per page: page 3 of 7 reaches three sevenths of the way. */}
            <div className="rc-pbar" style={{ background: look.ink, transform: `scaleX(${(current! + 1) / pages.length})` }} aria-hidden="true" />
            {page.key === 'verse' && page.verseRef ? (
              <>
                <h1
                  id="rc-title"
                  ref={titleRef}
                  tabIndex={-1}
                  className="rc-title rc-title--verse"
                  style={{ fontSize: verseSize(lookup(page.verseRef, versesFile.verses as Record<string, string>), vp) }}
                >
                  {withSmallCaps(lookup(page.verseRef, versesFile.verses as Record<string, string>))}
                </h1>
                <p className="rc-ref">{page.verseRef} · World English Bible</p>
              </>
            ) : (
              <h1 id="rc-title" ref={titleRef} tabIndex={-1} className="rc-title" style={{ fontSize: titleSize(look.size, vp) }}>
                {page.title}
              </h1>
            )}
            {page.body ? <p className="rc-body">{page.body}</p> : null}
            {page.list?.length ? (
              <ul className="rc-plist">
                {page.list.map((t) => (
                  <li key={t} style={{ borderColor: look.ink }}>
                    {t}
                  </li>
                ))}
              </ul>
            ) : null}
            {page.section ? (
              <div className="rc-psec">
                <p className="rc-psec__head">{page.section.head}</p>
                <ul className="rc-plist rc-plist--sm">
                  {page.section.items.map((t) => (
                    <li key={t} style={{ borderColor: look.ink }}>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {page.key === 'write' ? (
              <button
                type="button"
                className="rc-btn"
                style={solid}
                onClick={() => navigate('/journal/new/free', { state: { prompt: WRITE_BACK_PROMPT } })}
              >
                Start writing
              </button>
            ) : null}
            {page.ai ? <p className="rc-ai">{AI_NOTE}</p> : null}
          </div>
          <div className="rc-pager">
            <button
              type="button"
              className="rc-sq"
              aria-label="Previous page"
              style={{ border: `1px solid ${look.ink}`, background: 'transparent', color: look.ink }}
              onClick={() => open((current! + pages.length - 1) % pages.length)}
            >
              ←
            </button>
            <span className="rc-marker">
              Page {page.num} of {total}
            </span>
            <button
              type="button"
              className="rc-sq"
              aria-label="Next page"
              style={{ border: '1px solid', ...solid }}
              onClick={() => open((current! + 1) % pages.length)}
            >
              →
            </button>
          </div>
          <div className="rc-page__line">
            <CrisisLine />
          </div>
        </section>
      ) : null}
    </div>
  );
}
