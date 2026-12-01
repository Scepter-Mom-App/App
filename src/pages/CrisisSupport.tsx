import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CRISIS_RESOURCES } from '../data/crisisResources';

/**
 * The calm support screen. Shown when crisis signs are detected (Milestone 3)
 * and always reachable from the footer. No AI here, ever: only real people.
 */
export function CrisisSupport() {
  const fromCrisis = Boolean((useLocation().state as { fromCrisis?: boolean } | null)?.fromCrisis);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="support">
      <h1 className="h-serif support__title" tabIndex={-1} ref={titleRef}>
        You don’t have to carry this alone.
      </h1>
      {fromCrisis ? (
        <p className="support__intro">Thank you for telling us. What you wrote matters, and so do you. Before we pray, please reach out to someone who can help right now.</p>
      ) : null}
      <p className="support__lede">
        Real people are ready to help right now, any hour of the day or night. It’s free and confidential.
      </p>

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
        <Link to="/" className="btn btn--quiet">
          Return to Scepter
        </Link>
      </p>
    </div>
  );
}
