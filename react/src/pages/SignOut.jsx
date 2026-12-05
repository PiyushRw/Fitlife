import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const SignOut = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleSignOut = async () => {
    try {
      setIsLoggingOut(true);
      await logout();
      // Redirect to home page after successful logout
      window.location.href = '/';
    } catch (error) {
      console.error('Error during sign out:', error);
      setIsLoggingOut(false);
    }
  };

  const handleCancel = () => {
    navigate(-1); // Go back to previous page
  };

  return (
    <main className="journal-wrap journal-page journal-flow">
      <div className="journal-panel space-y-4">
        <header className="journal-page-title"><h1>Sign out?</h1></header>
        <p className="text-sm text-[var(--journal-muted)] mb-6">You'll be logged out and redirected to the login page.</p>

        <div className="flex justify-center gap-4">
          <button 
            onClick={handleSignOut} 
            disabled={isLoggingOut}
            className="bg-[var(--journal-accent)] text-black px-5 py-2 rounded-full font-semibold hover:scale-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoggingOut ? 'Signing Out...' : 'Yes, Sign Out'}
          </button>
          <button 
            onClick={handleCancel} 
            className="bg-gray-700 hover:bg-gray-600 px-5 py-2 rounded-full font-semibold transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </main>
  );
};

export default SignOut; 