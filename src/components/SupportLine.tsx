import { useState } from 'react';
import { Link } from 'react-router-dom';
import { claimSupportLine } from '../lib/safety';

/**
 * CRISIS CALIBRATION Level 1: ONE quiet line at the end, never a separate screen, at most once a week.
 * Renders nothing if the line was already shown this week for something else.
 */
export function SupportLine({ itemId }: { itemId: string }) {
  const [show] = useState(() => claimSupportLine(itemId));
  if (!show) return null;
  return (
    <p className="fine support-line">
      If it ever feels like too much to carry, you don’t have to carry it alone. <Link to="/support">Help is one tap away.</Link>
    </p>
  );
}
