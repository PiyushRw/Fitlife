import { Link } from 'react-router-dom';
import { FiArrowRight, FiArrowUpRight } from 'react-icons/fi';
import heroImage from '../assets/images/workout-hero.webp';

const entries = [
  ['Train', 'Workouts', 'Build a session, browse exercise demos, and mark exercises complete.', '/workout'],
  ['Fuel', 'Nutrition', 'Log a meal from your plan or a food photo, then check your daily intake.', '/nutrition'],
  ['Review', 'Profile & schedule', 'Visit your schedule and review the workout and nutrition plans you’ve made.', '/profile'],
];

const resources = [
  ['Senior Wellness', '/senior-wellness'], ['Testimonials', '/testimonials'],
  ['Contact', '/contact'], ['FAQ', '/faq'], ['Terms', '/terms'], ['Privacy', '/privacy'],
];

export default function HomePage() {
  return (
    <div className="journal-landing">
      <main className="journal-wrap">
        <section className="journal-cover" aria-labelledby="landing-title">
          <div className="cover-copy">
            <h1 id="landing-title">Training<br />Journal<span>.</span></h1>
            <p>Build an AI workout plan, find meals that fit your goals, and log what you eat.</p>
            <Link to="/login" className="journal-action">Sign in to build a plan <FiArrowRight aria-hidden="true" /></Link>
          </div>
          <figure className="cover-photo">
            <img src={heroImage} alt="A person checking their phone beside a dumbbell" width="1200" height="675" fetchPriority="high" />
            <figcaption>FOR THE WORK YOU PUT IN</figcaption>
          </figure>
        </section>
        <section className="landing-index" aria-labelledby="index-title">
          <h2 id="index-title">Inside the journal</h2>
          <dl>
            {entries.map(([step, title, description, path]) => (
              <div key={path}>
                <dt><span>{step}</span><Link to={path}>{title} <FiArrowUpRight aria-hidden="true" /></Link></dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="journal-wrap landing-footer">
        <div><strong>FitLife</strong><p>Workouts, meals, and your schedule in one place.</p></div>
        <nav aria-label="Resources">
          {resources.map(([label, path]) => <Link key={path} to={path}>{label}</Link>)}
          <a href="mailto:hello@fitlife.com">hello@fitlife.com</a>
          <a href="https://instagram.com/fitlife">Instagram</a>
          <a href="https://youtube.com/fitlife">YouTube</a>
          <a href="https://twitter.com/fitlife">X</a>
          <a href="https://tiktok.com/@fitlife">TikTok</a>
        </nav>
      </footer>
    </div>
  );
}
