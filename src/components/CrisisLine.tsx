/**
 * Always visible in the footer. Required by the spec on every screen.
 * Links open the phone's dialer or messages app directly.
 */
export function CrisisLine() {
  return (
    <p className="crisis-line" data-testid="crisis-line">
      In crisis? <a href="tel:988">Call</a> or <a href="sms:988">text</a> <b>988</b>
    </p>
  );
}
