import React from 'react';
import { Link } from 'react-router-dom';
import { FaBalanceScale, FaUserShield, FaExclamationTriangle, FaSignInAlt } from 'react-icons/fa';

const TermsPage = () => {
  return (
    <main className="journal-wrap journal-page journal-reading">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="journal-page-title">
          <h1>
            Terms of Service
          </h1>
          <p className="text-lg text-[var(--journal-muted)] max-w-3xl mx-auto">
            Last updated: August 1, 2025
          </p>
        </div>
        
        <div className="grid md:grid-cols-3 gap-8 mb-16">
          <div className="bg-[var(--journal-panel)] p-6 rounded-xl border-l-4 border-[var(--journal-accent)] hover:shadow-lg transition-all duration-300">
            <div className="text-[var(--journal-accent)] text-3xl mb-4">
              <FaBalanceScale />
            </div>
            <h2 className="text-xl font-bold text-white mb-3">Legal Agreement</h2>
            <p className="text-[var(--journal-muted)]">
              By accessing or using FitLife, you enter into a binding legal agreement. These terms govern your use of our platform and services.
            </p>
          </div>

          <div className="bg-[var(--journal-panel)] p-6 rounded-xl border-l-4 border-[var(--journal-accent)] hover:shadow-lg transition-all duration-300">
            <div className="text-[var(--journal-accent)] text-3xl mb-4">
              <FaUserShield />
            </div>
            <h2 className="text-xl font-bold text-white mb-3">Your Responsibilities</h2>
            <p className="text-[var(--journal-muted)]">
              You're responsible for maintaining the confidentiality of your account and all activities that occur under your account.
            </p>
          </div>

          <div className="bg-[var(--journal-panel)] p-6 rounded-xl border-l-4 border-[var(--journal-accent)] hover:shadow-lg transition-all duration-300">
            <div className="text-[var(--journal-accent)] text-3xl mb-4">
              <FaExclamationTriangle />
            </div>
            <h2 className="text-xl font-bold text-white mb-3">Service Limitations</h2>
            <p className="text-[var(--journal-muted)]">
              FitLife is not a medical service. Always consult with a healthcare professional before starting any fitness program.
            </p>
          </div>
        </div>

        <div className="bg-[var(--journal-raised)] p-8 rounded-2xl shadow-xl mb-12">
          <h2 className="text-2xl font-bold text-[var(--journal-accent)] mb-6 flex items-center">
            <FaSignInAlt className="mr-3" />
            Acceptance of Terms
          </h2>
          <p className="text-[var(--journal-muted)] mb-6 leading-relaxed">
            By accessing or using the FitLife platform, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service. These terms affect your legal rights and obligations, so please read them carefully. If you do not agree to be bound by all of these terms, you may not access or use our services.
          </p>

          <section className="mb-8">
            <h2 className="text-2xl font-semibold text-white mb-4">2. User Responsibilities</h2>
            <p className="text-[var(--journal-muted)] mb-4">
              You are responsible for maintaining the confidentiality of your account information and for all 
              activities that occur under your account. You agree to notify us immediately of any unauthorized 
              use of your account.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-2xl font-semibold text-white mb-4">3. Service Modifications</h2>
            <p className="text-[var(--journal-muted)] mb-4">
              FitLife reserves the right to modify or discontinue, temporarily or permanently, the service 
              (or any part thereof) with or without notice. We shall not be liable to you or any third party 
              for any modification, suspension, or discontinuance of the service.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-2xl font-semibold text-white mb-4">4. Limitation of Liability</h2>
            <p className="text-[var(--journal-muted)] mb-4">
              In no event shall FitLife, nor its directors, employees, partners, agents, suppliers, or 
              affiliates, be liable for any indirect, incidental, special, consequential, or punitive 
              damages, including without limitation, loss of profits, data, use, goodwill, or other 
              intangible losses, resulting from your access to or use of or inability to access or use 
              the service.
            </p>
          </section>

          <div className="mt-12 text-center">
            <Link 
              to="/" 
              className="bg-[var(--journal-accent)] inline-flex items-center px-6 py-3 text-[var(--journal-accent-ink)] font-semibold rounded-full transition-all duration-300 shadow-lg hover:bg-[var(--journal-hover)]"
            >
              ← Back to Home
            </Link>
            <p className="text-sm text-[var(--journal-muted)] mt-4">
              Need help? <Link to="/contact" className="text-[var(--journal-accent)] hover:underline">Contact our support team</Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
};

export default TermsPage;
