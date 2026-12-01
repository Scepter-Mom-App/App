import { Link } from 'react-router-dom';
import { greetingFor } from '../lib/greeting';

/** Placeholder home until Milestone 2 adds sign-in and Milestone 3 the daily prayer. */
export function Home() {
  return (
    <div className="home">
      <p className="marker">
        <i>{greetingFor()}.</i>
      </p>
      <h1 className="h1 home__title">Come boldly.</h1>
      <div className="bar home__bar" aria-hidden="true" />
      <p className="lede">A personal prayer each morning, a private place to write, and calm at night.</p>
      <p className="muted home__soon">Scepter is being prepared. Your daily prayer will be here soon.</p>
      <Link to="/design" className="btn btn--secondary">
        See the design preview
      </Link>
    </div>
  );
}
