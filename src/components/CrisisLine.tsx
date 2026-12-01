import { Link } from 'react-router-dom';

/**
 * Always visible in the footer. Required by the spec on every screen.
 * "Call" and "text" open the phone directly; "More help" opens the full support screen.
 */
export function CrisisLine() {
  return (
    <p className="crisis-line" data-testid="crisis-line">
      In crisis? <a href="tel:988">Call</a> or <a href="sms:988">text</a> <b>988</b>
      <span className="crisis-line__sep" aria-hidden="true">
        ·
      </span>
      <Link to="/support">More help</Link>
    </p>
  );
}
