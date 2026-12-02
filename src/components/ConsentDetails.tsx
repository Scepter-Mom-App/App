import { CONSENT_POINTS } from '../data/consent';

/** The plain-words health data consent (SAFETY AND LEGAL 2). */
export function ConsentDetails() {
  return (
    <ol className="promises">
      {CONSENT_POINTS.map((p) => (
        <li key={p.title}>
          <strong>{p.title}</strong>
          <span>{p.text}</span>
        </li>
      ))}
    </ol>
  );
}
