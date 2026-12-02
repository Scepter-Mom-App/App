/**
 * A real checkbox (for agreements like "I'm 18 or older"), styled like the large choices.
 * Never pre-checked by default.
 */
export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="choice choice--check">
      <input type="checkbox" className="choice__input" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="choice__box" aria-hidden="true" />
      <span className="choice__text">
        <span className="choice__label choice__label--small">{label}</span>
      </span>
    </label>
  );
}
