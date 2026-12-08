import { useEffect, useState, type Ref } from 'react';
import { REVEAL } from '../../lib/prayerReveal';

/**
 * While her prayer is written (Barbara, 2026-12-07): a soft glowing orb that swells and settles on a
 * 3-second breath, and two quiet lines. After about 10 seconds the small line thanks her for her patience.
 */
export function PrayerWait({ orbRef, title = 'Writing your prayer…' }: { orbRef?: Ref<HTMLDivElement>; title?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), REVEAL.slowAfterMs);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="prayer-wait">
      <div ref={orbRef} className="prayer-orb prayer-orb--breathe" aria-hidden="true" />
      <div className="prayer-wait__words" role="status" aria-live="polite">
        <p className="prayer-wait__title">{title}</p>
        <p className="prayer-wait__hint">{slow ? 'Still writing… thank you for your patience.' : 'Take a slow breath while you wait.'}</p>
      </div>
    </div>
  );
}

/** The orb opening outward and fading (1.8 s) as the prayer appears, from where it was breathing. */
export function OrbRelease({ at }: { at: { x: number; y: number; size: number } }) {
  return (
    <div
      className="prayer-orb prayer-orb--release"
      aria-hidden="true"
      style={{ left: at.x, top: at.y, width: at.size, height: at.size }}
    />
  );
}
