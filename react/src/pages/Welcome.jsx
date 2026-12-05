import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const Welcome = () => {
  const [seconds, setSeconds] = useState(3);
  const [progress, setProgress] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const interval = setInterval(() => {
      setSeconds(prev => {
        if (prev === 1) {
          clearInterval(interval);
          navigate('/onboarding');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [navigate]);

  useEffect(() => {
    setProgress(((3 - seconds) / 3) * 100);
  }, [seconds]);

  return (
    <main className="journal-wrap journal-page journal-flow">
      <div className="journal-panel space-y-4">
        <header className="journal-page-title"><h1>Your journal is ready</h1></header>
        <p className="text-sm text-[var(--journal-muted)]">Your account has been created successfully.</p>
        <p className="text-sm text-[var(--journal-muted)]">We're redirecting you to personalize your fitness & wellness plan...</p>
        <div className="w-full h-2 bg-gray-700 rounded-full overflow-hidden">
          <div 
            className="h-full bg-[var(--journal-accent)] transition-all duration-1000"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        <p className="text-xs text-[var(--journal-muted)]">Redirecting to onboarding in <span>{seconds}</span> seconds...</p>
      </div>
    </main>
  );
};

export default Welcome; 