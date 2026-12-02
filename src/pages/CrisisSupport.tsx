import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CRISIS_RESOURCES } from '../data/crisisResources';
import { useAuth } from '../auth/AuthProvider';
import type { ReturnState, SupportState } from '../lib/safety';

/**
 * The calm support screen. Shown for CRISIS CALIBRATION Level 2 (real risk) and always reachable
 * from the footer. No AI here, ever: only real people. "I'm safe, take me back" returns her to
 * where she was, with no follow-up.
 */
export function CrisisSupport() {
  const state = useLocation().state as Partial<SupportState> | null;
  const fromCrisis = Boolean(state?.fromCrisis);
  const returnTo = typeof state?.returnTo === 'string' && state.returnTo.startsWith('/') ? state.returnTo : '/';
  const navigate = useNavigate();
  const { client } = useAuth();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const counted = useRef(false);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  // Anonymous monthly count of Level 2 screens shown (no user id, no text), for state reporting.
  useEffect(() => {
    if (!fromCrisis || !client || counted.current) return;
    counted.current = true;
    Promise.resolve(client.rpc('record_support_shown')).catch(() => {});
  }, [fromCrisis, client]);

  return (
    <div className="support">
      <h1 className="h-serif support__title" tabIndex={-1} ref={titleRef}>
        You don’t have to carry this alone.
      </h1>
      {fromCrisis ? (
        <p className="support__intro">Thank you for telling us. What you wrote matters, and so do you. Please reach out to someone who can help right now.</p>
      ) : null}
      <p className="support__lede">
        Real people are ready to help right now, any hour of the day or night. It’s free and confidential.
      </p>
      <p className="support__lede">Scepter can’t reach out to you or contact anyone for you. If you’re in danger, please call now.</p>

      <ul className="support__list">
        {CRISIS_RESOURCES.map((r) => (
          <li key={r.id} className="support__item" aria-labelledby={`support-${r.id}`}>
            <h2 id={`support-${r.id}`} className="support__name">
              {r.name}
            </h2>
            <p className="support__desc">{r.description}</p>
            <div className="support__actions">
              {r.actions.map((a) => (
                <a key={a.href} href={a.href} className={`btn btn--block ${a.kind === 'call' ? 'btn--primary' : 'btn--secondary'} support__btn`}>
                  {a.label}
                </a>
              ))}
            </div>
            {r.note ? <p className="fine support__note">{r.note}</p> : null}
          </li>
        ))}
      </ul>

      <p className="support__back">
        {fromCrisis ? (
          <button
            type="button"
            className="btn btn--secondary btn--block"
            onClick={() => {
              const back: ReturnState = { safeReturn: true };
              navigate(returnTo, { replace: true, state: back });
            }}
          >
            I’m safe, take me back
          </button>
        ) : (
          <Link to="/" className="btn btn--quiet">
            Return to Scepter
          </Link>
        )}
      </p>
    </div>
  );
}
