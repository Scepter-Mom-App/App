import type { ReactNode } from 'react';
import { DIVINE_NAME } from '../../supabase/functions/_shared/scripture.ts';

type Props = {
  /** Verse text. Must come from the WEB data file, never typed by hand. */
  text: string;
  /** e.g. "Hebrews 4:16" */
  reference: string;
  size?: 'md' | 'lg';
  /** Shown beneath the reference (the daily prayer's "About this verse"). */
  after?: ReactNode;
};

/**
 * Sets "LORD" and "GOD" in small capitals, as printed Bibles do. The text inside is
 * "Lord"/"God", so screen readers and copy-and-paste read it naturally.
 */
export function withSmallCaps(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(DIVINE_NAME)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const word = m[1][0] + m[1].slice(1).toLowerCase() + (m[2] ? m[2].toLowerCase() : '');
    out.push(
      <span key={i} className="sc">
        {word}
      </span>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Scripture, always in EB Garamond with its reference beneath it. */
export function Scripture({ text, reference, size = 'md', after }: Props) {
  return (
    <figure className={`scripture scripture--${size}`}>
      <blockquote className="scripture__text">
        <p>{withSmallCaps(text)}</p>
      </blockquote>
      <figcaption className="scripture__ref">{reference}</figcaption>
      {after}
    </figure>
  );
}
