import { Scripture } from '../../components';
import { AI_NOTE } from '../../data/disclosures';
import type { WisdomAnswer } from '../../lib/wisdom';

/** Verses, things to weigh, and a prayer. Used for live answers, saved ones and the example. */
export function WisdomAnswerView({ answer, headingLevel = 2 }: { answer: WisdomAnswer; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className="wisdom-answer stack">
      <div className="wisdom-answer__verses stack">
        {answer.verses.map((v) => (
          <Scripture key={v.ref} text={v.text} reference={v.ref} />
        ))}
      </div>
      <section className="stack" aria-label="Things to weigh">
        <H className="choice-group__title">Things to weigh</H>
        <ul className="plain-list wisdom-answer__weigh">
          {answer.weigh.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </section>
      <section className="stack" aria-label="A prayer">
        <H className="choice-group__title">A prayer</H>
        <p className="prayer">{answer.prayer}</p>
      </section>
      {answer.helpNote ? <p className="notice notice--calm">{answer.helpNote}</p> : null}
      {answer.source === 'ai' ? <p className="fine ai-note">{AI_NOTE}</p> : null}
    </div>
  );
}
