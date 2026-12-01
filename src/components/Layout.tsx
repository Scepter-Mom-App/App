import type { ReactNode } from 'react';
import { Wordmark } from './Wordmark';
import { CrisisLine } from './CrisisLine';

type Props = { children: ReactNode };

/** Every screen: a book-like running head, the page, and the footer with the 988 line. */
export function Layout({ children }: Props) {
  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="running">
        <div className="running__inner">
          <Wordmark />
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1}>
        {children}
      </main>
      <footer className="colophon">
        <CrisisLine />
      </footer>
    </div>
  );
}
