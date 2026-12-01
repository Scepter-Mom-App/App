import { useEffect, useRef, useState } from 'react';
import { addHighlight, overlaps, removeHighlight, segments, type Range } from '../lib/highlights';

type Props = {
  text: string;
  highlights: Range[];
  /** Omit to show highlights read-only. */
  onChange?: (next: Range[]) => void;
  className?: string;
};

/** Character offset of (node, offset) from the start of `root`'s text. */
function offsetIn(root: HTMLElement, node: Node, offset: number): number {
  const r = document.createRange();
  r.selectNodeContents(root);
  r.setEnd(node, offset);
  return r.toString().length;
}

/**
 * Text she can highlight: select words the usual way on her phone, then tap "Highlight".
 * Highlights are stored as character ranges, so the text itself is never changed.
 */
export function HighlightableText({ text, highlights, onChange, className = '' }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Range | null>(null);

  useEffect(() => {
    if (!onChange) return;
    const update = () => {
      const s = document.getSelection();
      const el = root.current;
      if (!s || !el || s.rangeCount === 0 || s.isCollapsed) return setSel(null);
      const r = s.getRangeAt(0);
      if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) return setSel(null);
      const a = offsetIn(el, r.startContainer, r.startOffset);
      const b = offsetIn(el, r.endContainer, r.endOffset);
      setSel(b > a ? [a, b] : null);
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, [onChange]);

  const apply = (next: Range[]) => {
    onChange?.(next);
    document.getSelection()?.removeAllRanges();
    setSel(null);
  };

  return (
    <div className={`hl ${className}`}>
      <div ref={root} className="hl__text">
        {segments(text, highlights).map((s) =>
          s.highlighted ? (
            <mark key={s.start} className="hl__mark">
              {s.text}
            </mark>
          ) : (
            <span key={s.start}>{s.text}</span>
          ),
        )}
      </div>
      {onChange && sel ? (
        <div className="hl__bar" role="toolbar" aria-label="Highlight">
          <button type="button" className="btn btn--secondary hl__btn" onMouseDown={(e) => e.preventDefault()} onClick={() => apply(addHighlight(highlights, sel, text.length))}>
            Highlight
          </button>
          {overlaps(highlights, sel) ? (
            <button type="button" className="btn btn--quiet hl__btn" onMouseDown={(e) => e.preventDefault()} onClick={() => apply(removeHighlight(highlights, sel, text.length))}>
              Remove highlight
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
