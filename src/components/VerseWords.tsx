import { withSmallCaps } from './Scripture';

export type WordRange = [number, number];

/** Words of a verse, keeping the spaces so the verse reads exactly as published. */
export function verseTokens(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

/** The phrase she chose, without the punctuation around it. */
export function phraseOf(text: string, range: WordRange): string {
  const words = verseTokens(text).filter((t) => !/^\s+$/.test(t));
  return words
    .slice(range[0], range[1] + 1)
    .join(' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** Tap a word to choose it; tap another to stretch it into a phrase (up to 8 words). */
export function nextRange(current: WordRange | null, i: number): WordRange {
  if (!current || (i >= current[0] && i <= current[1])) return [i, i];
  const next: WordRange = [Math.min(current[0], i), Math.max(current[1], i)];
  return next[1] - next[0] >= 8 ? [i, i] : next;
}

type Props = { text: string; reference: string; selected: WordRange | null; onSelect: (r: WordRange) => void };

/**
 * LINGER: today's verse in full, each word tappable. Her word or phrase is highlighted in Tyrian
 * right in the verse. Scripture text is shown exactly as published, with its reference beneath.
 */
export function VerseWords({ text, reference, selected, onSelect }: Props) {
  let w = -1;
  return (
    <figure className="scripture scripture--lg verse-words">
      <blockquote className="scripture__text">
        <p>
          {verseTokens(text).map((t, k) => {
            if (/^\s+$/.test(t)) return t;
            w += 1;
            const i = w;
            const on = selected !== null && i >= selected[0] && i <= selected[1];
            return (
              <button key={k} type="button" className={`verse-words__word${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onSelect(nextRange(selected, i))}>
                {withSmallCaps(t)}
              </button>
            );
          })}
        </p>
      </blockquote>
      <figcaption className="scripture__ref">{reference}</figcaption>
    </figure>
  );
}
