import type { ReactNode } from 'react';

type ChoiceProps = {
  label: string;
  hint?: string;
  /** A short tag after the label, e.g. "Best value". */
  tag?: string;
  selected: boolean;
  onToggle: () => void;
};

/**
 * A large tappable option (for "What's on your heart today?").
 * It is a toggle button: screen readers announce "selected" / "not selected".
 */
export function Choice({ label, hint, tag, selected, onToggle }: ChoiceProps) {
  return (
    <button type="button" className="choice" aria-pressed={selected} onClick={onToggle}>
      <span className="choice__box" aria-hidden="true" />
      <span className="choice__text">
        <span className="choice__label">
          {label}
          {tag ? (
            <>
              {' '}
              <span className="choice__tag">· {tag}</span>
            </>
          ) : null}
        </span>
        {hint ? <span className="choice__hint">{hint}</span> : null}
      </span>
    </button>
  );
}

type GroupProps = { title: string; children: ReactNode };

/** A titled group of choices, e.g. "Carrying" or "Celebrating". */
export function ChoiceGroup({ title, children }: GroupProps) {
  const id = `choice-group-${title.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div className="choice-group" role="group" aria-labelledby={id}>
      <h3 id={id} className="choice-group__title">
        {title}
      </h3>
      <div className="choice-group__list">{children}</div>
    </div>
  );
}
