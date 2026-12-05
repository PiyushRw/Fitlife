import { useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { FiChevronDown } from 'react-icons/fi';
import { useAuth } from '../contexts/AuthContext';
import JournalBrand from './JournalBrand';

export default function Navigation() {
  const { user, isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const hasRail = pathname === '/workout' || pathname === '/nutrition';
  const [open, setOpen] = useState(false);
  const account = useRef(null);
  const name = user?.firstName || user?.name || user?.email?.split('@')[0] || 'Account';

  return (
    <header className={`journal-header${hasRail ? ' journal-header-compact' : ''}`}>
      <div className="journal-wrap header-grid">
        <JournalBrand />
        <nav aria-label="Primary" className="primary-links">
          <NavLink to="/workout">Workouts</NavLink>
          <NavLink to="/nutrition">Nutrition</NavLink>
          <NavLink to="/ai-companion">AI Companion</NavLink>
        </nav>
        <div className="header-tools">
          <NavLink className="desktop-profile" to="/profile">Profile</NavLink>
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
              {hasRail && <Link className="compact-companion" to="/ai-companion" onClick={() => setOpen(false)}>AI Companion</Link>}
              {isAuthenticated ? <>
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
