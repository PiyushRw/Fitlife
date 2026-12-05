import { Link } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { SiGoogle } from 'react-icons/si';
import JournalBrand from './JournalBrand';

export default function AuthShell({ title, description, googleUrl, alternate, children }) {
  return (
    <div className="journal-auth">
      <header className="journal-wrap auth-top"><JournalBrand /><Link to="/"><FiArrowLeft aria-hidden="true" /> Back to home</Link></header>
      <main className="journal-wrap auth-spread">
        <div className="auth-binding" aria-hidden="true">
          <span>FITLIFE / TRAINING JOURNAL</span>
          <strong>Make it<br />a habit<span>.</span></strong>
          <p>Plan your session. Log your meals. See what you’ve done.</p>
        </div>
        <section className="auth-entry" aria-labelledby="auth-title">
          <h1 id="auth-title">{title}</h1>
          <p className="journal-muted">{description}</p>
          {children}
          <div className="auth-or">or</div>
          <a className="journal-secondary auth-google" href={googleUrl}><SiGoogle aria-hidden="true" /> Continue with Google</a>
          <p className="auth-alternate">{alternate}</p>
        </section>
      </main>
    </div>
  );
}
