import { Email } from '../legal/LegalPage';

/** "How your prayers are written" (Barbara, 2026-12-13), her words exactly. Public; linked from Settings and the landing page. */
export function HowPrayersAreWritten() {
  return (
    <article className="about stack">
      <h1 className="h-serif">How your prayers are written</h1>
      <section className="about__part stack">
        <h2 className="about__h">Scripture is always real Scripture.</h2>
        <p>
          Every verse comes word for word from the World English Bible. AI never writes, changes or chooses a verse’s words, and every verse
          in Scepter was reviewed by a person.
        </p>
      </section>
      <section className="about__part stack">
        <h2 className="about__h">Your daily prayer is written with AI help.</h2>
        <p>
          Each morning, AI helps write a prayer around your verse and what you shared, so it fits your day. It follows guidelines I wrote:
          grounded in Scripture, warm and humble, with no promises God hasn’t made, no shame and no denominational debates. A second check
          reviews every prayer before you see it. If anything falls short, it’s written again, and if it still falls short, you get a prayer I wrote instead.
        </p>
      </section>
      <section className="about__part stack">
        <h2 className="about__h">Your night prayers were written by me.</h2>
        <p>All 30 of them, one at a time, polished with editing help, and every word approved by me.</p>
      </section>
      <section className="about__part stack">
        <h2 className="about__h">It’s a starting point, not a substitute.</h2>
        <p>
          AI can’t pray, and it can’t know God. Scepter’s prayers are words to help you begin, like a devotional book written for your day.
          The prayer that matters most is the one you add in your own words.
        </p>
      </section>
      <section className="about__part stack">
        <h2 className="about__h">Your words stay private.</h2>
        <p>
          Your journal and what you share are yours. I never sell your data, and you decide whether your journal shapes your prayers.
        </p>
      </section>
      <p className="about__help">
        If you’re ever in danger, please reach out to someone right away. Call or text 988, or call 911 in an emergency.
      </p>
      <p>
        Questions? Write to me anytime at <Email />.
      </p>
    </article>
  );
}
