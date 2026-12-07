import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * Terms, Privacy Policy and "How Scepter keeps you safe" (Milestone 10). Public: no sign-in needed.
 * Plain English drafts for Barbara's lawyer (see docs/legal-review.md). Set LEGAL_DRAFT to false once reviewed.
 */
export const LEGAL_DRAFT = true;
export const LEGAL_UPDATED = 'December 7, 2026';
/** The party she agrees with. Barbara, 2026-12-07: "Scepter" for now; the lawyer fills in the legal name. */
export const COMPANY = 'Scepter';
export const CONTACT_EMAIL = 'scepter.mom.app@gmail.com';

export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <article className="legal stack">
      <header className="stack">
        <h1 className="h-serif">{title}</h1>
        <p className="lede">{intro}</p>
        <p className="fine">
          Last updated {LEGAL_UPDATED}.{LEGAL_DRAFT ? ' Draft, awaiting legal review.' : ''}
        </p>
      </header>
      {children}
      <nav className="legal__more fine" aria-label="More about Scepter">
        <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy Policy</Link> · <Link to="/safety">How Scepter keeps you safe</Link>
      </nav>
    </article>
  );
}

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section className="legal__section stack" id={id} aria-labelledby={id ? `${id}-h` : undefined}>
      <h2 className="legal__h" id={id ? `${id}-h` : undefined}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Email() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}
