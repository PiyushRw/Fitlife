import SearchMetadata from './components/SearchMetadata';
import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import '@fortawesome/fontawesome-free/css/fontawesome.css';
import '@fortawesome/fontawesome-free/css/solid.css';
import './App.css';
import './index.css'; // Import global styles
import './journal.css';
import './athletic.css';
import './wellness-theme.css';
import './wellness/guide.css';
import RouteSkeleton from './components/RouteSkeleton';
import Navigation from './components/Navigation';
import { useAuth } from './contexts/AuthContext';

// Lazy load all the converted components
const Welcome = lazy(() => import('./pages/Welcome'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const SignOut = lazy(() => import('./pages/SignOut'));
const Contact = lazy(() => import('./pages/Contact'));
const AIAssistant = lazy(() => import('./pages/AIAssistant'));
const AICompanion = lazy(() => import('./pages/AICompanion'));
const HomePage = lazy(() => import('./pages/HomePage'));
const Profile = lazy(() => import('./pages/Profile'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const TestPage = lazy(() => import('./pages/TestPage'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Nutrition = lazy(() => import('./pages/Nutrition'));
const Workout = lazy(() => import('./pages/Workout'));
const Preference = lazy(() => import('./pages/Preference'));
const Testimonials = lazy(() => import('./pages/Testimonials'));
const SeniorWellness = lazy(() => import('./pages/SeniorWellness'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));

const isAdminPath = pathname => /^\/admin\/*$/i.test(pathname);

function AdminRoute() {
  const { user, loading } = useAuth();
  if (loading) return <p className="journal-wrap" role="status">Checking session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.isAdmin !== true) return <Navigate to="/profile" replace />;
  return <AdminDashboard />;
}

const NaturalWellness = lazy(() => import('./pages/NaturalWellness'));
const Daily = lazy(() => import('./pages/Daily'));

function MemberPage({ progress = false }) {
  const { user, loading } = useAuth();
  if (loading) return <RouteSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.isAdmin) return <Navigate to="/admin" replace />;
  return <Daily key={user.id || user._id} user={user} progress={progress} />;
}

function AccountSurface({ Component }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return React.createElement(Component,{key:user?.id || user?._id || 'guest'});
}

function AppLayout({ children }) {
  const location = useLocation();
  const hideNavPaths = ['/login', '/register', '/onboarding', '/signout'];
  const hideNav = hideNavPaths.includes(location.pathname) || isAdminPath(location.pathname);

  return (
    <>
      {!hideNav && <Navigation />}
      {children}
    </>
  );
}

function App() {
  return (
    <Router>
      <SearchMetadata />
      <AppLayout>
        <Suspense fallback={<RouteSkeleton />}>
          <Routes>
            <Route path="/today" element={<MemberPage />} />
            <Route path="/progress" element={<MemberPage progress />} />
            <Route path="/" element={<HomePage />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/home" element={<HomePage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/ai-companion" element={<AccountSurface Component={AICompanion} />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin" element={<AdminRoute />} />
            <Route path="/signout" element={<SignOut />} />
            <Route path="/test" element={<TestPage />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/nutrition" element={<Nutrition />} />
            <Route path="/workout" element={<Workout />} />
            <Route path="/preference" element={<Preference />} />
            <Route path="/preferences" element={<Preference />} />
            <Route path="/testimonials" element={<Testimonials />} />
            <Route path="/senior-wellness" element={<AccountSurface Component={SeniorWellness} />} />
            <Route path="/natural-wellness" element={<NaturalWellness />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/faq" element={<FaqPage />} />
            {/* Redirect old HTML routes to React routes */}
            <Route path="/HomePage.html" element={<Navigate to="/" replace />} />
            <Route path="/login.html" element={<Navigate to="/login" replace />} />
            <Route path="/register.html" element={<Navigate to="/register" replace />} />
            <Route path="/welcome.html" element={<Navigate to="/welcome" replace />} />
            <Route path="/contact.html" element={<Navigate to="/contact" replace />} />
            <Route path="/ai-companion-page.html" element={<Navigate to="/ai-companion" replace />} />
            <Route path="/profile.html" element={<Navigate to="/profile" replace />} />
            <Route path="/signout.html" element={<Navigate to="/signout" replace />} />
            {/* Catch all route - redirect to home */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <Suspense fallback={null}>
          <AccountSurface Component={AIAssistant} />
        </Suspense>
      </AppLayout>
    </Router>
  );
}

export default App;