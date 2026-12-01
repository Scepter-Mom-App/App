import type { ReactNode } from 'react';

type Props = { children: ReactNode; meta?: [string, string]; className?: string };

/** A white "printed leaf" surface, used for a prayer, as on the landing page. */
export function Leaf({ children, meta, className = '' }: Props) {
  return (
    <article className={`leaf ${className}`}>
      {meta ? (
        <div className="leaf__head">
          <span>{meta[0]}</span>
          <span>{meta[1]}</span>
        </div>
      ) : null}
      {children}
    </article>
  );
}
