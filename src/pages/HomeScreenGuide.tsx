import { Link, useLocation } from 'react-router-dom';
import { isAppleMobile, isInstalled } from '../lib/reminders';

/**
 * "Add Scepter to your home screen" (Milestone 9). Shown when she turns reminders on in Safari on iPhone
 * or iPad (notifications only work from the home screen there), and linked from Settings.
 */
export function HomeScreenGuide() {
  const location = useLocation();
  const back = (location.state as { from?: string } | null)?.from ?? '/settings';

  if (isInstalled()) {
    return (
      <div className="guide stack">
        <h1 className="h-serif">Scepter is on your home screen.</h1>
        <p className="lede">You can turn on your morning reminder in Settings.</p>
        <p>
          <Link to="/settings" className="btn btn--primary">
            Go to Settings
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="guide stack">
      <h1 className="h-serif">Add Scepter to your home screen.</h1>
      <p className="lede">It opens like an app, and your morning reminder can reach you. Three steps:</p>
      {isAppleMobile() ? (
        <ol className="guide__steps">
          <li>
            Tap the <b>Share</b> button: the square with an arrow pointing up. On iPhone it’s at the bottom of Safari; on iPad, at
            the top.
          </li>
          <li>
            Scroll down, tap <b>Add to Home Screen</b>, then tap <b>Add</b>.
          </li>
          <li>
            Open <b>Scepter</b> from your home screen. Sign in once more with the code from your email, then turn on your reminder
            in Settings.
          </li>
        </ol>
      ) : (
        <ol className="guide__steps">
          <li>
            Open your browser’s menu: the three dots <span aria-hidden="true">⋮</span> at the top or bottom.
          </li>
          <li>
            Tap <b>Install app</b> or <b>Add to Home screen</b>, then confirm.
          </li>
          <li>
            Open <b>Scepter</b> from your home screen, then turn on your reminder in Settings.
          </li>
        </ol>
      )}
      <p>
        <Link to={back} className="btn btn--quiet">
          Back
        </Link>
      </p>
    </div>
  );
}
