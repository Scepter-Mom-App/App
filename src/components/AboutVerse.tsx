import { useId, useState } from 'react';
import { aboutLine, useVerseReview } from '../lib/verseRemovals';

/**
 * "About this verse" (Barbara, 2026-12-13): a quiet tap beneath the reference on the daily prayer only (never the
 * night prayer), closed to start. Opens to the short line Barbara approved with the verse. Not shown at all while
 * the line isn't approved.
 */
export function AboutVerse({ reference }: { reference: string }) {
  useVerseReview();
  const [open, setOpen] = useState(false);
  const id = useId();
  const line = aboutLine(reference);
  if (!line) return null;
  return (
    <div className="about-verse">
      <button type="button" className="about-verse__tap" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="about-verse__words">About this verse</span>
        <span className="about-verse__mark" aria-hidden="true">
          {open ? '−' : '+'}
        </span>
      </button>
      <p id={id} className="about-verse__line" hidden={!open}>
        {line}
      </p>
    </div>
  );
}
