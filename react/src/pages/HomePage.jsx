import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiArrowUpRight } from 'react-icons/fi';
import heroImage from '../assets/images/workout-hero.webp';

const entries = [
  ['01', 'Training', 'Build your session, log each set and time your rests.', '/workout'],
  ['02', 'Food diary', 'Track calories and macros from meals or a photo estimate.', '/nutrition'],
  ['03', 'Progress', 'Review saved reps, holds and coaching cues.', '/progress'],
  ['04', 'Ask the Companion', 'Find exercise alternatives that work with your equipment.', '/ai-companion'],
];

const resources = [
  ['Senior Wellbeing', '/senior-wellness'], ['Natural Wellness', '/natural-wellness'], ['Testimonials', '/testimonials'],
  ['Contact', '/contact'], ['FAQ', '/faq'], ['Terms', '/terms'], ['Privacy', '/privacy'],
];

const questions = [
  ['Where should I start?', 'Open Training to build a session. If you’re here to track food, open Nutrition to build a meal plan or log from a photo.'],
  ['What do I need an account for?', 'Sign in for your profile, saved plans and food log. You can open the AI Companion and ask a text question without an account.'],
  ['Does food analysis tell me exactly what’s in my meal?', 'No. A photo gives an estimate, not a measurement. Review the results before adding them to your food log.'],
  ['Can the Companion replace a trainer or clinician?', 'No. Use it for general fitness ideas, not for diagnosing an injury, treating a condition or deciding whether an exercise is safe for you.'],
];

function LandingLink({ to, children, primary = false }) {
  return <Link to={to} className={primary ? 'journal-action' : 'journal-secondary'}>{children} <FiArrowRight aria-hidden="true" /></Link>;
}

export default function HomePage() {
  const { user } = useAuth();
  const dashboard = user?.isAdmin ? '/admin' : '/today';
  return (
    <div className="journal-landing">
      <main className="journal-wrap">
        <section className="journal-cover" aria-labelledby="landing-title">
          <div className="cover-copy">
            <h1 id="landing-title">Make it<br />count<span>.</span></h1>
            <p>Track your sets, get live form cues and log meals in one training journal.</p>
            <Link to={user ? dashboard : '/login'} className="journal-action">{user ? 'Open dashboard' : 'Sign in to build a plan'} <FiArrowRight aria-hidden="true" /></Link>
          </div>
          <figure className="cover-photo">
            <img src={heroImage} alt="A person checking their phone beside a dumbbell" width="1200" height="675" fetchPriority="high" />

          </figure>
        </section>
        <section className="landing-index" aria-labelledby="index-title">
          <h2 id="index-title">Training tools</h2>
          <dl>
            {entries.map(([step, title, description, path]) => (
              <div key={path}>
                <dt><span>{step}</span><Link to={path}>{title} <FiArrowUpRight aria-hidden="true" /></Link></dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="landing-section landing-feature" aria-labelledby="landing-coach">
          <div className="landing-copy">
            <p className="journal-kicker">Camera off until you start</p>
            <h2 id="landing-coach">Form Coach</h2>
            <p>Keep your hands free. FitLife counts reps, times planks and speaks form cues when it has a clear view. Camera frames stay on your device.</p>
            <LandingLink to="/workout?coach=1">Explore Form Coach</LandingLink>
          </div>
          <ul className="ath-movements">{['Squat', 'Push-up', 'Lunge', 'Bicep curl', 'Shoulder press', 'Plank'].map(move => <li key={move}>{move}</li>)}</ul>
        </section>

        <section className="landing-section landing-feature landing-trust" aria-labelledby="landing-trust">
          <div className="landing-copy">
            <p className="journal-kicker">Privacy &amp; AI</p>
            <h2 id="landing-trust">What to know before you log</h2>
            <LandingLink to="/privacy">Read the privacy policy</LandingLink>
          </div>
          <dl className="landing-disclosures">
            <div><dt>Your account</dt><dd>FitLife uses your account to retrieve your profile, saved plans and food log when you sign in.</dd></div>
            <div><dt>This browser</dt><dd>Companion conversations can be saved in this browser, including when you’re signed out. Use Clear history in the Companion on a shared device.</dd></div>
            <div><dt>What you send to AI</dt><dd>Questions and photos you submit may be sent to an AI service to produce a response. Leave out personal details you don’t need to share.</dd></div>
          </dl>
        </section>

        <section className="landing-section landing-feature landing-faq" aria-labelledby="landing-faq">
          <div className="landing-copy">
            <p className="journal-kicker">Before you start</p>
            <h2 id="landing-faq">Common questions</h2>
            <div className="landing-actions">
              <LandingLink to="/faq">View all FAQs</LandingLink>
              <LandingLink to="/contact">Contact FitLife</LandingLink>
            </div>
          </div>
          <div className="landing-questions">
            {questions.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </div>
        </section>

        {!user && <section className="landing-section landing-close" aria-labelledby="landing-close">
          <div className="landing-copy">
            <p className="journal-kicker">FitLife Training Journal</p>
            <h2 id="landing-close">Make your first entry</h2>
            <p>Put your next workout or meal in the journal.</p>
          </div>
          <div className="landing-actions">
            <LandingLink to="/register" primary>Create an account</LandingLink>
            <LandingLink to="/login">Sign in</LandingLink>
          </div>
        </section>}
      </main>
      <footer className="journal-wrap landing-footer">
        <div><strong>FitLife</strong><p>Workouts, meals, and your schedule in one place.</p></div>
        <nav aria-label="Resources">
          {resources.map(([label, path]) => <Link key={path} to={path}>{label}</Link>)}
        </nav>
      </footer>
    </div>
  );
}