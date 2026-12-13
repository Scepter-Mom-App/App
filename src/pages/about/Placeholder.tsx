/** A line Barbara will write herself (2026-12-13): shown clearly marked so it can't be mistaken for finished text. */
export function Placeholder({ children }: { children: string }) {
  return (
    <span className="placeholder">
      <span className="placeholder__tag">Placeholder</span> {children}
    </span>
  );
}
