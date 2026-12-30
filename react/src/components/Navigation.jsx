import { useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { FiChevronDown, FiMoon, FiSun, FiFeather, FiHeart, FiActivity, FiVideo, FiPieChart, FiTrendingUp } from 'react-icons/fi';
import { useAuth } from '../contexts/AuthContext';
import JournalBrand from './JournalBrand';

export function ThemeSwitch() {
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light');
  const label = light ? 'Switch to dark theme' : 'Switch to light theme';
  function toggle() {
    const theme = light ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    setLight(!light);
    try {
      localStorage.setItem('fitlife_theme', theme);
    } catch {
      // Storage can be disabled. Keep the current document usable.
    }
  }
  return <button className="journal-icon theme-switch" type="button" role="switch"
    aria-label="Light theme" aria-checked={light} title={label} onClick={toggle}>
    {light ? <FiMoon aria-hidden="true" /> : <FiSun aria-hidden="true" />}
  </button>;
}

function WellnessMenu({ active }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  return <div className="journal-disclosure wellness-menu" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <button type="button" ref={trigger} className="wellness-toggle" data-active={active}
      aria-expanded={open} aria-controls="wellness-links" onClick={() => setOpen(value => !value)}>
      Wellness <FiChevronDown aria-hidden="true" />
    </button>
    <div className="journal-popover" id="wellness-links" hidden={!open}>
      <NavLink to="/senior-wellness" onClick={() => setOpen(false)}><FiHeart aria-hidden="true" />Senior Wellbeing</NavLink>
      <NavLink to="/natural-wellness" onClick={() => setOpen(false)}><FiFeather aria-hidden="true" />Natural Wellness</NavLink>
    </div>
  </div>;
}

export default function Navigation() {
  const { user, isAuthenticated } = useAuth();
  const { pathname, search } = useLocation();
  const workspace = ['/workout', '/today', '/nutrition', '/profile', '/progress', '/ai-companion', '/preference', '/preferences'].includes(pathname);
  const coaching = pathname === '/workout' && new URLSearchParams(search).get('coach') === '1';
  const [open, setOpen] = useState(false);
  const account = useRef(null);
  const name = user?.firstName || user?.name || user?.email?.split('@')[0] || 'Account';

  return (
    <header className={`journal-header${workspace ? ' journal-header-compact' : ''}`}>
      <div className="journal-wrap header-grid">
        <JournalBrand />
        {workspace ? <nav aria-label="Training journal" className="ath-nav">
          <NavLink to="/today"><FiSun aria-hidden="true" />Today</NavLink>
          <Link aria-current={pathname === '/workout' && !coaching ? 'page' : undefined} to="/workout"><FiActivity aria-hidden="true" />Training</Link>
          <Link aria-current={coaching ? 'page' : undefined} to="/workout?coach=1" aria-label="Form Coach"><FiVideo aria-hidden="true" />Coach</Link>
          <NavLink to="/nutrition"><FiPieChart aria-hidden="true" />Nutrition</NavLink>
          <NavLink to="/progress"><FiTrendingUp aria-hidden="true" />Progress</NavLink>
        </nav> : <nav aria-label="Primary" className="primary-links">
          <NavLink to="/workout">Workouts</NavLink>
          <NavLink to="/nutrition">Nutrition</NavLink>
          <NavLink to="/ai-companion">AI Companion</NavLink>
        </nav>}
        <div className="header-tools">
          {workspace && <NavLink className="ath-companion" to="/ai-companion">AI Companion</NavLink>}
          <WellnessMenu active={['/senior-wellness', '/natural-wellness'].includes(pathname)} />
          <ThemeSwitch />
          <div className="journal-disclosure" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
          }} onKeyDown={event => {
            if (event.key === 'Escape' && open) {
              setOpen(false);
              account.current?.focus();
            }
          }}>
            <button type="button" ref={account} className="journal-secondary account-toggle" aria-expanded={open}
              aria-controls="journal-account" onClick={() => setOpen(value => !value)}>
              <span>{isAuthenticated ? name : 'Menu'}</span><FiChevronDown aria-hidden="true" />
            </button>
            <div id="journal-account" className="journal-popover" hidden={!open}>
              <Link to="/profile" onClick={() => setOpen(false)}>Profile</Link>
              <Link to="/contact" onClick={() => setOpen(false)}>Contact</Link>
              {workspace && <Link className="compact-companion" to="/ai-companion" onClick={() => setOpen(false)}>AI Companion</Link>}
              {isAuthenticated ? <>
                {user.isAdmin === true && <Link to="/admin" onClick={() => setOpen(false)}>Admin dashboard</Link>}
                <Link to="/preference" onClick={() => setOpen(false)}>Preferences</Link>
                <Link to="/signout" onClick={() => setOpen(false)}>Sign Out</Link>
              </> : <>
                <Link to="/login" onClick={() => setOpen(false)}>Sign in</Link>
                <Link to="/register" onClick={() => setOpen(false)}>Create an account</Link>
              </>}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}