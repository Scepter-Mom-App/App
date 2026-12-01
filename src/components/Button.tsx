import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  block?: boolean;
};

/**
 * A real <button>. Primary is ink and turns Tyrian on press, as on scepter.mom.
 * Secondary is outlined. Quiet is an underlined text action.
 */
export function Button({ variant = 'primary', block = false, className = '', type = 'button', ...rest }: Props) {
  const classes = ['btn', `btn--${variant}`, block ? 'btn--block' : '', className].filter(Boolean).join(' ');
  return <button type={type} className={classes} {...rest} />;
}
