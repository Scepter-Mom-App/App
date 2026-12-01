import { Link } from 'react-router-dom';

type Props = { asLink?: boolean; className?: string };

/** "Scepter." with the period in Tyrian. */
export function Wordmark({ asLink = true, className = '' }: Props) {
  const mark = (
    <>
      Scepter<span className="wordmark__dot">.</span>
    </>
  );
  if (!asLink) {
    return <span className={`wordmark ${className}`}>{mark}</span>;
  }
  return (
    <Link to="/" className={`wordmark ${className}`} aria-label="Scepter, home">
      {mark}
    </Link>
  );
}
