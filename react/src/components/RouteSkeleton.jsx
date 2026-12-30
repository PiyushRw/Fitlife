import { Link, useLocation } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import JournalBrand from './JournalBrand';
import JournalLayout from './JournalLayout';
import './RouteSkeleton.css';

function Piece({ shape = 'line' }) {
  return <span className={`fitlife-skeleton-piece fitlife-skeleton-${shape}`} />;
}

function LoadingRegion({ label, children }) {
  return (
    <div className="fitlife-skeleton">
      <p className="fitlife-skeleton-status" role="status">{label}</p>
      <div className="fitlife-skeleton-body" aria-hidden="true" aria-busy="true">{children}</div>
    </div>
  );
}

function Rows({ count }) {
  return (
    <div className="fitlife-skeleton-rows">
      {Array.from({ length: count }, (_, index) => (
        <div className="fitlife-skeleton-row" key={index}><Piece /><Piece shape="short" /></div>
      ))}
    </div>
  );
}

function Cards({ count, className = '' }) {
  return (
    <div className={`fitlife-skeleton-cards ${className}`}>
      {Array.from({ length: count }, (_, index) => (
        <div className="journal-panel fitlife-skeleton-card" key={index}>
          <Piece shape="short" /><Piece shape="value" /><Piece />
        </div>
      ))}
    </div>
  );
}

export function PanelSkeleton({ label = 'Loading…', rows = 3 }) {
  return <LoadingRegion label={label}><Rows count={rows} /></LoadingRegion>;
}

export function AdminSkeleton({ label = 'Loading admin dashboard…' }) {
  return (
    <LoadingRegion label={label}>
      <Cards count={4} />
      <div className="journal-panel"><Rows count={5} /></div>
    </LoadingRegion>
  );
}

export function ProfileFrame({ children }) {
  return <JournalLayout title="Profile">{children}</JournalLayout>;
}

export function ProfileSkeleton({ label = 'Loading your profile…' }) {
  return (
    <LoadingRegion label={label}>
      <div className="journal-panel fitlife-skeleton-identity">
        <Piece shape="avatar" />
        <div><Piece shape="short" /><Piece /></div>
      </div>
      <Cards count={3} className="fitlife-skeleton-profile-cards" />
      <div className="journal-panel"><Rows count={3} /></div>
    </LoadingRegion>
  );
}

export function NutritionSkeleton({ label = 'Loading your nutrition journal…' }) {
  return (
    <div className="journal-app">
      <JournalLayout title="Today’s nutrition" description="Log what you eat and see how it adds up against your daily targets.">
        <LoadingRegion label={label}>
          <div className="nutrition-overview">
            <div className="journal-panel"><Rows count={3} /></div>
            <div className="journal-panel"><Rows count={4} /></div>
          </div>
          <div className="journal-panel"><Rows count={3} /></div>
        </LoadingRegion>
      </JournalLayout>
    </div>
  );
}

export function PreferencesSkeleton({ label = 'Loading your preferences…' }) {
  return (
    <div className="journal-wrap journal-page journal-app">
      <main className="max-w-4xl mx-auto pb-16">
        <header className="journal-page-title">
          <h1>Preferences</h1>
          <p className="text-lg">Customize your fitness journey and app experience</p>
        </header>
        <LoadingRegion label={label}>
          <div className="journal-panel fitlife-skeleton-settings">
            <Piece shape="photo" /><Rows count={5} />
          </div>
          <div className="journal-panel"><Rows count={3} /></div>
        </LoadingRegion>
      </main>
    </div>
  );
}

function AuthSkeleton({ pathname }) {
  const title = pathname === '/register' ? 'Create an account' : pathname === '/login' ? 'Sign in to FitLife' : 'Your account';
  return (
    <div className="journal-auth">
      <header className="journal-wrap auth-top"><JournalBrand /><Link to="/"><FiArrowLeft aria-hidden="true" /> Back to home</Link></header>
      <main className="journal-wrap auth-spread">
        <div className="auth-binding" aria-hidden="true"><Piece shape="value" /><Piece /></div>
        <div className="auth-entry">
          <h1>{title}</h1>
          <PanelSkeleton label="Loading account page…" rows={4} />
        </div>
      </main>
    </div>
  );
}

export default function RouteSkeleton() {
  const { pathname } = useLocation();
  const route = pathname.replace(/\/+$/, '').toLowerCase();
  if (route === '/profile') return <ProfileFrame><ProfileSkeleton label="Loading profile…" /></ProfileFrame>;
  if (route === '/nutrition') return <NutritionSkeleton label="Loading nutrition…" />;
  if (route === '/preference' || route === '/preferences') return <PreferencesSkeleton label="Loading preferences…" />;
  if (route === '/workout') {
    return (
      <div className="journal-app">
        <JournalLayout title="Today’s workout" description="Build your session, then mark off each exercise as you go.">
          <div className="journal-panel"><PanelSkeleton label="Loading workouts…" rows={5} /></div>
        </JournalLayout>
      </div>
    );
  }
  if (route === '/ai-companion') {
    return (
      <main className="journal-wrap journal-page journal-companion">
        <header className="journal-page-title"><h1>AI Companion</h1><p>Talk through a training session, a meal, or a question about your form.</p></header>
        <LoadingRegion label="Loading AI Companion…">
          <div className="companion-grid">
            <div className="journal-panel"><Rows count={3} /></div>
            <div className="journal-panel"><Rows count={5} /></div>
          </div>
        </LoadingRegion>
      </main>
    );
  }
  if (route === '/admin' || route.startsWith('/admin/')) {
    return (
      <main className="journal-wrap journal-page">
        <header className="journal-page-title"><h1>Admin dashboard</h1></header>
        <AdminSkeleton />
      </main>
    );
  }
  if (['/login', '/register', '/onboarding', '/signout'].includes(route)) return <AuthSkeleton pathname={route} />;
  return (
    <main className="journal-wrap journal-page">
      <div className="journal-panel"><PanelSkeleton label="Loading page…" rows={5} /></div>
    </main>
  );
}