import React, { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
// Remove unused import
// import { eventBus } from '../utils/eventBus';
import FitLifeLogo from './FitLifeLogo';

// Error Boundary Component
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Navigation Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-10 py-3 bg-[#232323] shadow">
          <div className="flex items-center space-x-2">
            <FitLifeLogo />
          </div>
          <nav aria-label="Primary" className="flex flex-wrap items-center text-base font-semibold">
            <Link to="/workouts" className="text-gray-300 hover:bg-gray-700 hover:text-white block px-3 py-2 rounded-md text-base font-medium">
              Workouts
            </Link>
            <Link to="/nutrition" className="text-gray-300 hover:bg-gray-700 hover:text-white block px-3 py-2 rounded-md text-base font-medium">
              Nutrition
            </Link>
            <Link to="/senior-wellness" className="text-gray-300 hover:bg-gray-700 hover:text-white block px-3 py-2 rounded-md text-base font-medium">
              Senior Wellness
            </Link>
          </nav>
        </div>
      );
    }

    return this.props.children;
  }
}

const Navigation = () => {
  const { user, isAuthenticated, loading } = useAuth();
  const [displayName, setDisplayName] = useState('Get Started');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const navigate = useNavigate();
  // Remove unused forceUpdateComponent function

  // Update display name whenever component mounts or auth state changes
  useEffect(() => {
    const token = localStorage.getItem('fitlife_token');
    const isAuthenticated = !!token;
    
    console.log('Navigation auth state:', { isAuthenticated, user });

    // Always reset to 'Get Started' first
    let name = 'Get Started';
    
    if (isAuthenticated && user) {
      try {
        if (typeof user === 'object' && user !== null) {
          name = user.firstName || 
                 user.name || 
                 (user.email ? user.email.split('@')[0] : 'Profile');
        } else if (user) {
          name = String(user);
        }
      } catch (error) {
        console.error('Error getting user name:', error);
      }
    }
    
    console.log('Setting display name to:', name);
    setDisplayName(name);
  }, [user, isAuthenticated, loading]);

  const handleNavigation = (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/register');
    } else {
      setIsDropdownOpen(open => !open);
    }
  };

  return (
    <ErrorBoundary>
      <div className="relative">
        <header className="flex flex-wrap items-center justify-between gap-x-2 px-4 pt-3 lg:gap-x-8 lg:px-10 lg:py-4 bg-[#232323] shadow sticky top-0 z-50">
          <div className="flex items-center space-x-2">
            <FitLifeLogo />
          </div>
          <div
            className="relative lg:order-last"
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setIsDropdownOpen(false);
            }}
            onKeyDown={event => {
              if (event.key === 'Escape' && isDropdownOpen) {
                setIsDropdownOpen(false);
                event.currentTarget.querySelector('button').focus();
              }
            }}
          >
              <button
                onClick={handleNavigation}
                aria-expanded={isAuthenticated ? isDropdownOpen : undefined}
                className="min-h-11 max-w-[8rem] lg:max-w-[12rem] truncate rounded-full border border-[#62E0A1]/40 px-3 lg:px-5 py-2 text-sm font-semibold text-[#62E0A1] hover:bg-[#62E0A1]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#62E0A1]"
              >
                {displayName}
              </button>
            {isDropdownOpen && isAuthenticated && (
            <div className="absolute right-0 top-full z-50 w-40 rounded-md bg-[#2D2D2D] py-2 shadow-lg">
              <NavLink
                to="/preference"
                className="block px-4 py-3 text-sm text-gray-300 hover:bg-[#3D3D3D] hover:text-white transition-colors duration-200"
                onClick={() => setIsDropdownOpen(false)}
              >
                <div className="flex items-center space-x-2">
                  <i className="fas fa-cog w-5 text-center"></i>
                  <span>Preferences</span>
                </div>
              </NavLink>
              <NavLink
                to="/signout"
                className="block px-4 py-3 text-sm text-gray-300 hover:bg-[#3D3D3D] hover:text-white transition-colors duration-200"
                onClick={() => setIsDropdownOpen(false)}
              >
                <div className="flex items-center space-x-2">
                  <i className="fas fa-sign-out-alt w-5 text-center"></i>
                  <span>Sign Out</span>
                </div>
              </NavLink>
            </div>
            )}
          </div>
          <nav aria-label="Primary" className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-1 border-t border-white/10 mt-2 text-sm font-semibold lg:w-auto lg:justify-end lg:gap-x-6 lg:border-0 lg:mt-0 lg:ml-auto lg:text-base [&>a]:inline-flex [&>a]:items-center [&>a]:min-h-11">
            <NavLink to="/" end className={({ isActive }) => `relative transition text-white px-1 pb-1 ${isActive ? 'after:absolute after:left-0 after:bottom-0 after:w-full after:h-[3px] after:bg-[#62E0A1] after:rounded-full after:content-[\'\'] text-white' : 'hover:text-[#62E0A1]'}`}>
              Home
            </NavLink>
            <NavLink to="/profile" className={({ isActive }) => `relative transition text-white px-1 pb-1 ${isActive ? 'after:absolute after:left-0 after:bottom-0 after:w-full after:h-[3px] after:bg-[#62E0A1] after:rounded-full after:content-[\'\'] text-white' : 'hover:text-[#62E0A1]'}`}>
              Profile
            </NavLink>
            <NavLink to="/contact" className={({ isActive }) => `relative transition text-white px-1 pb-1 ${isActive ? 'after:absolute after:left-0 after:bottom-0 after:w-full after:h-[3px] after:bg-[#62E0A1] after:rounded-full after:content-[\'\'] text-white' : 'hover:text-[#62E0A1]'}`}>
              Contact
            </NavLink>
            <NavLink to="/ai-companion" className={({ isActive }) => `relative transition text-white px-1 pb-1 ${isActive ? 'after:absolute after:left-0 after:bottom-0 after:w-full after:h-[3px] after:bg-[#62E0A1] after:rounded-full after:content-[\'\'] text-white' : 'hover:text-[#62E0A1]'}`}>
              AI Companion
            </NavLink>
          </nav>
        </header>
      
      {/* Backdrop for mobile */}
      {(isDropdownOpen && isAuthenticated) && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-40 md:hidden"
          onClick={() => setIsDropdownOpen(false)}
        />
      )}
      </div>
    </ErrorBoundary>
  );
};

export default Navigation;
