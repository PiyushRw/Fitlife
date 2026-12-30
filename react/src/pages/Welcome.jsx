import { Link } from 'react-router-dom';

export default function Welcome() {
  return <main className="journal-wrap journal-page journal-flow">
    <section className="journal-panel journal-stack">
      <header className="journal-page-title"><h1>Your journal is ready</h1></header>
      <p>Choose your goals and preferences now, or go straight to your first session.</p>
      <div className="journal-tools">
        <Link className="journal-action" to="/onboarding">Personalize my plan</Link>
        <Link className="journal-secondary" to="/today">Go to Today</Link>
      </div>
    </section>
  </main>;
}
