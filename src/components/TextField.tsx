import { useId } from 'react';
import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';

type Common = { label: string; hint?: string };
type InputProps = Common & InputHTMLAttributes<HTMLInputElement> & { multiline?: false };
type AreaProps = Common & TextareaHTMLAttributes<HTMLTextAreaElement> & { multiline: true };

/** A labelled text input with a single underline, like the landing page form. */
export function TextField(props: InputProps | AreaProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const describedBy = props.hint ? hintId : undefined;

  let control;
  if (props.multiline) {
    const { label: _l, hint: _h, multiline: _m, className: _c, ...rest } = props;
    control = <textarea id={id} className="field__input field__input--area" aria-describedby={describedBy} rows={4} {...rest} />;
  } else {
    const { label: _l, hint: _h, multiline: _m, className: _c, ...rest } = props;
    control = <input id={id} className="field__input" aria-describedby={describedBy} {...rest} />;
  }

  return (
    <div className={`field ${props.className ?? ''}`}>
      <label htmlFor={id} className="field__label">
        {props.label}
      </label>
      {control}
      {props.hint ? (
        <p id={hintId} className="field__hint">
          {props.hint}
        </p>
      ) : null}
    </div>
  );
}
