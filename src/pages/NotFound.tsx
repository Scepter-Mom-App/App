import { Link } from 'react-router-dom';

export function NotFound() {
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
