import { useState } from 'react';
import { Button, Choice, ChoiceGroup, Leaf, Marker, Scripture, TextField, Wordmark } from '../components';
import { CATEGORIES, GROUP_TITLES, type CategoryGroup } from '../data/categories';

const SWATCHES = [
  { name: 'Tyrian', hex: '#66023C', note: 'Primary' },
  { name: 'Secondary', hex: '#7E1250', note: '' },
  { name: 'Gilt', hex: '#A88550', note: 'Sparingly' },
  { name: 'Ink', hex: '#1B1320', note: 'Text' },
  { name: 'Paper', hex: '#F5F4F2', note: 'Background' },
  { name: 'Grey', hex: '#6E6672', note: 'Secondary text' },
  { name: 'Rule', hex: '#D8D3D6', note: 'Thin lines' },
];

/**
 * A page for Barbara to review the look on her phone.
 * Not linked from the real app once Milestone 2 ships.
 */
export function DesignPreview() {
  const [picked, setPicked] = useState<string[]>(['exhaustion', 'gratitude']);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const groups: CategoryGroup[] = ['carrying', 'celebrating'];

  return (
    <div className="preview">
      <Marker number="00">Design preview</Marker>
      <h1 className="h2 preview__title">The pieces every screen is built from.</h1>

      <section className="section" aria-labelledby="pv-wordmark">
        <Marker number="01">Wordmark</Marker>
        <h2 id="pv-wordmark" className="visually-hidden">
          Wordmark
        </h2>
        <p className="preview__wordmark">
          <Wordmark asLink={false} className="wordmark--large" />
        </p>
      </section>

      <section className="section" aria-labelledby="pv-colors">
        <Marker number="02">Colors</Marker>
        <h2 id="pv-colors" className="visually-hidden">
          Colors
        </h2>
        <ul className="swatches">
          {SWATCHES.map((s) => (
            <li key={s.hex} className="swatch">
              <span className="swatch__chip" style={{ background: s.hex }} aria-hidden="true" />
              <span className="swatch__name">{s.name}</span>
              <span className="swatch__hex">
                {s.hex}
                {s.note ? ` · ${s.note}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section stack" aria-labelledby="pv-type">
        <Marker number="03">Type</Marker>
        <h2 id="pv-type" className="visually-hidden">
          Type
        </h2>
        <p className="h1">Come boldly.</p>
        <p className="h-serif">Good morning, Sarah.</p>
        <p className="lede">Schibsted Grotesk for the interface: buttons, labels, menus.</p>
        <p className="prayer">EB Garamond for prayers, set in italic, warm and unhurried.</p>
        <p className="fine">Fine print and references are small and grey.</p>
      </section>

      <section className="section stack" aria-labelledby="pv-scripture">
        <Marker number="04">Scripture</Marker>
        <h2 id="pv-scripture" className="visually-hidden">
          Scripture
        </h2>
        <Scripture
          text="Scripture will appear here in EB Garamond. The verse text itself arrives from the World English Bible in Milestone 3."
          reference="The reference sits beneath it"
        />
      </section>

      <section className="section stack" aria-labelledby="pv-buttons">
        <Marker number="05">Buttons</Marker>
        <h2 id="pv-buttons" className="visually-hidden">
          Buttons
        </h2>
        <Button block>Begin today's prayer</Button>
        <Button variant="secondary" block>
          Save to my prayers
        </Button>
        <Button variant="quiet">Not now</Button>
      </section>

      <section className="section" aria-labelledby="pv-choices">
        <Marker number="06">Choices</Marker>
        <h2 id="pv-choices" className="h-serif preview__question">
          What's on your heart today?
        </h2>
        {groups.map((g) => (
          <ChoiceGroup key={g} title={GROUP_TITLES[g]}>
            {CATEGORIES.filter((c) => c.group === g).map((c) => (
              <Choice key={c.id} label={c.label} selected={picked.includes(c.id)} onToggle={() => toggle(c.id)} />
            ))}
          </ChoiceGroup>
        ))}
      </section>

      <section className="section stack" aria-labelledby="pv-fields">
        <Marker number="07">Fields</Marker>
        <h2 id="pv-fields" className="visually-hidden">
          Fields
        </h2>
        <TextField label="Your first name" autoComplete="given-name" placeholder="" />
        <TextField
          multiline
          label="Anything else on your heart? (optional)"
          hint="One sentence is plenty."
        />
      </section>

      <section className="section" aria-labelledby="pv-leaf">
        <Marker number="08">A prayer, printed</Marker>
        <h2 id="pv-leaf" className="visually-hidden">
          A prayer, printed
        </h2>
        <Leaf meta={['Tuesday', 'Exhaustion']}>
          <div className="stack">
            <Scripture text="The verse for the day sits here, from the World English Bible." reference="Reference" />
            <p className="prayer">
              Lord, this is where her prayer will be set: a short, warm prayer written for today, ending with
              Amen.
            </p>
            <hr className="rule" />
            <p>
              <b className="preview__step">Step for today.</b> One small, doable thing.
            </p>
          </div>
        </Leaf>
      </section>
    </div>
  );
}
