import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import AuthShell from '../components/AuthShell';
const API_BASE_URL = (import.meta.env.VITE_API_URL || 'https://fitlife-backend.vercel.app').replace(/\/$/, '');

const Register = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  });
  
  const { 
    register, 
    error: authError, 
    authLoading,
    loading,
    clearError 
  } = useAuth();
  
  const navigate = useNavigate();
  const location = useLocation();

  // Handle auth errors and location state messages
  useEffect(() => {
    // Show any error from auth context first
    if (authError) {
      setError(authError);
    } 
    // Then check for any redirect messages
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
    if (!formData.name || !formData.email || !formData.password) {
      setError('Please fill in all fields');
      return;
    }
    
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }
    
    try {
      const result = await register(formData);
      if (result?.success) {
        // Navigate to welcome page instead of login
        navigate('/welcome');
      }
    } catch (err) {
      // Error is already handled in the AuthContext
      console.error('Registration error:', err);
      // Use the error from auth context if available
      if (authError) {
        setError(authError);
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
    }
  };

  return (
    <AuthShell title="Create an account" description="Start your journal for workouts and meals."
      googleUrl={`${API_BASE_URL}/api/v1/auth/google/start`}
      alternate={<>Already have an account? <Link to="/login">Sign in</Link></>}>
      {(error || authError) && <p className="auth-error" role="alert">{error || authError}</p>}
      <form className="auth-form" onSubmit={handleSubmit} aria-busy={authLoading || loading}>
        <div>
          <label htmlFor="auth-name">Name</label>
          <input id="auth-name" name="name" autoComplete="name" value={formData.name} onChange={handleInputChange} required />
        </div>
        <div>
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" type="email" name="email" autoComplete="email" value={formData.email} onChange={handleInputChange} required />
        </div>
        <div>
          <label htmlFor="auth-password">Password</label>
          <div className="auth-password">
            <input id="auth-password" type={showPassword ? 'text' : 'password'} name="password" autoComplete="new-password" value={formData.password} onChange={handleInputChange} required />
            <button type="button" onClick={togglePassword} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
            </button>
          </div>
        </div>
        <button type="submit" className="journal-action" disabled={authLoading || loading}>{authLoading || loading ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthShell>
  );
};

export default Register;
