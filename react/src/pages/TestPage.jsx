import React from 'react';
import { Link } from 'react-router-dom';

const TestPage = () => {
  return (
    <main className="journal-wrap journal-page journal-flow">
      <div className="journal-panel space-y-4">
        <header className="journal-page-title"><h1>Test page</h1></header>
        <p className="text-xl text-[var(--journal-muted)]">If you can see this styled text, Tailwind CSS is working!</p>
        <div className="space-y-4">
          <div className="bg-[var(--journal-panel)] p-6 rounded-xl shadow-xl">
            <h2 className="text-2xl font-bold text-[var(--journal-accent)] mb-4">Navigation Test</h2>
            <div className="space-y-2">
              <Link to="/" className="block bg-[var(--journal-accent)] text-black px-4 py-2 rounded hover:bg-[#4CAF50] transition">
                Go to Welcome
              </Link>
              <Link to="/home" className="block bg-[var(--journal-accent)] text-black px-4 py-2 rounded hover:bg-[#FFA726] transition">
                Go to HomePage
              </Link>
              <Link to="/login" className="block bg-[var(--journal-accent)] text-black px-4 py-2 rounded hover:bg-[#2196F3] transition">
                Go to Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default TestPage; 