import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { SiGoogle } from 'react-icons/si';
import JournalBrand from './JournalBrand';

export default function AuthShell({ title, description, googleUrl, alternate, children }) {
  const [googleError, setGoogleError] = useState('');
  const startGoogle = () => {
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const flow = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
      sessionStorage.setItem('fitlife_google_flow', flow);
      const destination = new URL(googleUrl, window.location.origin);
      destination.searchParams.set('flow', flow);
      window.location.assign(destination);
    } catch {
      setGoogleError('Google sign-in could not start. Please try signing in with email.');
    }
  };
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
          <button className="journal-secondary auth-google" type="button" onClick={startGoogle}><SiGoogle aria-hidden="true" /> Continue with Google</button>
          {googleError && <p role="alert">{googleError}</p>}
          <p className="auth-alternate">{alternate}</p>
        </section>
      </main>
    </div>
  );
}
