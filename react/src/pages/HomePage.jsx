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

const firstSteps = [
  ['Create an account', 'Register with your email to get to onboarding.'],
  ['Set your preferences', 'Choose a goal and tell FitLife about your activity and training preferences.'],
  ['Make a first entry', 'Add an exercise to your session or log a meal. Open your profile to find your schedule and saved plans.'],
];

const questions = [
  ['Where should I start?', 'Open Workouts to build a session. If you’re here to track food, open Nutrition to build a meal plan or log from a photo.'],
  ['What do I need an account for?', 'Sign in for your profile, saved plans and food log. You can open the AI Companion and ask a text question without an account.'],
  ['Does food analysis tell me exactly what’s in my meal?', 'No. A photo gives an estimate, not a measurement. Review the results before adding them to your food log.'],
  ['Can the Companion replace a trainer or clinician?', 'No. Use it for general fitness ideas, not for diagnosing an injury, treating a condition or deciding whether an exercise is safe for you.'],
];

function LandingLink({ to, children, primary = false }) {
  return <Link to={to} className={primary ? 'journal-action' : 'journal-secondary'}>{children} <FiArrowRight aria-hidden="true" /></Link>;
}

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
        <section className="landing-section landing-spread" aria-labelledby="landing-day">
          <div className="landing-copy">
            <p className="journal-kicker">The daily loop</p>
            <h2 id="landing-day">A day in the journal</h2>
            <p>Start with a session you can follow. Mark each exercise as you go, log a meal afterwards, then check your schedule before the next session.</p>
            <LandingLink to="/profile">Review your schedule</LandingLink>
          </div>
          <figure className="landing-excerpt">
            <figcaption className="journal-kicker">Example entry · Not account data</figcaption>
            <p className="landing-excerpt-title">Upper-body session</p>
            <dl className="landing-ledger">
              <div><dt>Bench press</dt><dd>4 sets × 10 reps</dd></div>
              <div><dt>Incline dumbbell press</dt><dd>3 sets × 12 reps</dd></div>
              <div><dt>Tricep dips</dt><dd>3 sets × 15 reps</dd></div>
            </dl>
          </figure>
        </section>

        <section className="landing-section landing-feature landing-feature-reverse" aria-labelledby="landing-workout">
          <div className="landing-copy">
            <p className="journal-kicker">01 / Workouts</p>
            <h2 id="landing-workout">Build a session you can follow</h2>
            <p>Add exercises by hand or ask for a workout based on your goals, available equipment and time. Open a demo from the exercise library when you want to see a movement.</p>
            <LandingLink to="/workout">Explore workouts</LandingLink>
          </div>
          <ol className="landing-track" aria-label="What you can do in Workouts">
            <li><strong>Pick a movement</strong><span>Browse the exercise library by body part.</span></li>
            <li><strong>Set up the session</strong><span>Choose the exercise, sets and reps.</span></li>
            <li><strong>Mark what you finish</strong><span>See which exercises are left in the current session.</span></li>
          </ol>
        </section>

        <section className="landing-section landing-feature" aria-labelledby="landing-nutrition">
          <div className="landing-copy">
            <p className="journal-kicker">02 / Nutrition</p>
            <h2 id="landing-nutrition">See what you’ve logged today</h2>
            <p>Build a meal plan with your goals, food preferences and number of days. Log a meal from the plan or review a food-photo estimate before adding it to your day.</p>
            <LandingLink to="/nutrition">Explore nutrition</LandingLink>
          </div>
          <div className="landing-intake">
            <p className="journal-kicker">Daily intake</p>
            <p className="landing-excerpt-title">What your log tracks</p>
            <ul aria-label="Daily intake measures"><li>Calories</li><li>Protein</li><li>Carbs</li><li>Fat</li></ul>
            <p>Daily totals reflect what you log, not every meal in your plan.</p>
          </div>
        </section>

        <section className="landing-section landing-feature landing-feature-reverse" aria-labelledby="landing-companion">
          <div className="landing-copy">
            <p className="journal-kicker">03 / AI Companion</p>
            <h2 id="landing-companion">Ask the AI Companion</h2>
            <p>Ask a fitness question in your own words. Use it to brainstorm workout ideas or think through how to adapt a session to the equipment you have.</p>
            <LandingLink to="/ai-companion">Open AI Companion</LandingLink>
          </div>
          <figure className="landing-prompt">
            <figcaption className="journal-kicker">Example question</figcaption>
            <blockquote>What are some bodyweight alternatives to dumbbell rows?</blockquote>
          </figure>
        </section>

        <section className="landing-section landing-start" aria-labelledby="landing-start">
          <div className="landing-copy">
            <p className="journal-kicker">The first page</p>
            <h2 id="landing-start">Get started</h2>
          </div>
          <ol>
            {firstSteps.map(([title, description]) => (
              <li key={title}><h3>{title}</h3><p>{description}</p></li>
            ))}
          </ol>
          <LandingLink to="/register">Create an account</LandingLink>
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

        <section className="landing-section landing-close" aria-labelledby="landing-close">
          <div className="landing-copy">
            <p className="journal-kicker">FitLife Training Journal</p>
            <h2 id="landing-close">Make your first entry</h2>
            <p>Put your next workout or meal in the journal.</p>
          </div>
          <div className="landing-actions">
            <LandingLink to="/register" primary>Create an account</LandingLink>
            <LandingLink to="/login">Sign in</LandingLink>
          </div>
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
