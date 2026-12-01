type Props = { number?: string; children: string };

/** Small section marker, e.g. "01  Today". */
export function Marker({ number, children }: Props) {
  return (
    <p className="marker">
      {number ? <i>{number}</i> : null}
      <span>{children}</span>
    </p>
  );
}
