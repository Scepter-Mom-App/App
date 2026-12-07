import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Wordmark } from './Wordmark';
import { CrisisLine } from './CrisisLine';

type Props = { children: ReactNode };

/** Every screen: a book-like running head, the page, and the footer with the 988 line. */
export function Layout({ children }: Props) {
  const { profile } = useAuth();
  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="running">
        <div className="running__inner">
          <Wordmark />
          {profile?.onboarded_at ? (
            <nav className="running__nav" aria-label="Main">
              <Link to="/journal" className="running__link">
                Journal
              </Link>
              <Link to="/settings" className="running__link">
                Settings
              </Link>
            </nav>
          ) : null}
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1}>
        {children}
      </main>
      <footer className="colophon">
        <CrisisLine />
        <p className="colophon__links">
          <Link to="/terms">Terms</Link>
          <span aria-hidden="true"> · </span>
          <Link to="/privacy">Privacy</Link>
          <span aria-hidden="true"> · </span>
          <Link to="/safety">How Scepter keeps you safe</Link>
        </p>
      </footer>
    </div>
  );
}
