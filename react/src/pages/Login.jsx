import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import AuthShell from '../components/AuthShell';
const API_BASE_URL = (import.meta.env.VITE_API_URL || 'https://fitlife-backend.vercel.app').replace(/\/$/, '');

const Login = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  
  const { 
    login, 
    error: authError, 
    authLoading,
    clearError
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Check for redirect message from registration and handle auth errors
  useEffect(() => {
    // Show any error from auth context first
    if (authError) {
      setError(authError);
    } 
    // Then check for redirect messages
    else if (location.state?.message) {
      setError(location.state.message);
      // Clear the state to prevent showing the message again on refresh
      window.history.replaceState({}, document.title);
    }
  }, [location, authError]);
  
  // Clear errors when component unmounts
  useEffect(() => {
    return () => {
      setError('');
      clearError();
    };
  }, [clearError]);

  const togglePassword = () => {
    setShowPassword(!showPassword);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    // Clear error when user starts typing
    if (error) setError('');
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Clear any existing errors
    setError('');
    clearError();
    
    // Basic client-side validation
    if (!formData.email || !formData.password) {
      setError('Please enter both email and password');
      return;
    }
    
    try {
      const result = await login(formData);
      if (result?.success) {
        // Show success message and redirect
        navigate(result.data?.isAdmin === true ? '/admin' : '/today', {
          replace: true,
          state: { message: 'Login successful! Welcome back.' }
        });
      }
    } catch (err) {
      // Error is already handled in the AuthContext
      // Use the error from auth context if available
      if (authError) {
        setError(authError);
      } else {
        setError(err.message || 'An unexpected error occurred. Please try again.');
      }
    }
  };

  return (
    <AuthShell title="Sign in to FitLife" description="Pick up where you left off in your training journal."
      googleUrl={`${API_BASE_URL}/api/v1/auth/google/start`}
      alternate={<>New to FitLife? <Link to="/register">Create an account</Link></>}>
      {(error || authError) && <p className="auth-error" role="alert">{error || authError}</p>}
      <form className="auth-form" onSubmit={handleSubmit} aria-busy={authLoading}>
        <div>
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" type="email" name="email" autoComplete="email" value={formData.email} onChange={handleInputChange} required />
        </div>
        <div>
          <label htmlFor="auth-password">Password</label>
          <div className="auth-password">
            <input id="auth-password" type={showPassword ? 'text' : 'password'} name="password" autoComplete="current-password" value={formData.password} onChange={handleInputChange} required />
            <button type="button" onClick={togglePassword} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
            </button>
          </div>
        </div>
        <button type="submit" className="journal-action" disabled={authLoading}>{authLoading ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthShell>
  );
};

export default Login;
