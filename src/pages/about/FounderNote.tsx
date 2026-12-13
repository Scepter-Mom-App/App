import { Placeholder } from './Placeholder';

/** "A note from Barbara" (2026-12-13), her words exactly. Public; linked from Settings. Same text on the landing page. */
export function FounderNote() {
  return (
    <article className="about stack">
      <h1 className="h-serif">A note from me</h1>
      <div className="about__letter stack">
        <p>I’m Barbara, and I’m a single mom.</p>
        <p>
          I know the mornings when there’s no time to pray, and the nights when you can’t stop thinking long enough to sleep. I know what
          it’s like to carry everything and have no one ask how you’re doing.
        </p>
        <p>
          I built Scepter for those moments. Each morning, it gives you a verse and a prayer for what you’re actually carrying that day. At
          night, it gives you a quiet place to set it all down. I wrote the night prayers myself, for the nights I’ve lived through, and for
          yours.
        </p>
        <p>
          Scepter isn’t meant to replace your own prayers, your church or your people. It’s meant to help you begin, on the days when
          beginning feels hard.
        </p>
        <p>
          <Placeholder>[One or two sentences only you can write: why this matters to you, or what you hope a mom feels when she opens it.]</Placeholder>
        </p>
        <p className="about__close">You are seen. You are not carrying this alone.</p>
        <p className="about__sig">
          With love,
          <br />
          Barbara
        </p>
      </div>
    </article>
  );
}
