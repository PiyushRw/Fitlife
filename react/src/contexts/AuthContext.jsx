import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import ApiService from '../utils/api';
import { eventBus } from '../utils/eventBus';

const AuthContext = createContext();

// The provider and its context hook intentionally share one module.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);
  const clearError = useCallback(() => setError(null), []);

  // Check if user is authenticated on app load
  useEffect(() => {
    const checkAuth = async () => {
      let googleToken = null;
      try {
        if (window.location.pathname === '/login') {
          const params = new URLSearchParams(window.location.hash.slice(1));
          if (params.has('google_token') || params.has('google_error')) {
            window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
            const expectedFlow = sessionStorage.getItem('fitlife_google_flow');
            if (expectedFlow && params.get('flow') === expectedFlow) {
              sessionStorage.removeItem('fitlife_google_flow');
              googleToken = params.get('google_token');
              if (googleToken) ApiService.setToken(googleToken);
            }
            if (!googleToken) setError('Google sign-in did not complete. Please try again or sign in with email.');
          }
        }
        if (ApiService.isAuthenticated()) {
          const userData = await ApiService.getProfile();
          setUser(userData);
          if (googleToken) window.location.replace(userData.isAdmin === true ? '/admin' : '/today');
        }
      } catch {
        ApiService.logout();
        if (googleToken) setError('Google sign-in did not complete. Please try again or sign in with email.');
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (credentials) => {
    try {
      setError(null);
      setAuthLoading(true);

      // Validate credentials before making the request
      if (!credentials.email || !credentials.password) {
        const error = new Error('Email and password are required');
        error.status = 400;
        throw error;
      }

      try {
        const data = await ApiService.login(credentials);

        // Handle the correct response structure
        const userData = data.data?.user || data.user || data;
        if (!userData) {
          const error = new Error('No user data received from server');
          error.status = 500;
          throw error;
        }

        setUser(userData);

        // Store user data in localStorage for persistence
        localStorage.setItem('fitlife_user', JSON.stringify(userData));

        // Emit login event for other components
        eventBus.emit('auth:login', userData);

        return { success: true, data: userData };

      } catch (apiError) {
        // Set error state with user-friendly message
        const userFriendlyMessage = apiError.status === 401
          ? 'Invalid email or password. Please try again.'
          : apiError.message || 'Login failed. Please try again.';

        setError(userFriendlyMessage);

        // Re-throw the error to be caught by the outer catch
        throw new Error(userFriendlyMessage);
      } finally {
        setAuthLoading(false);
      }

    } catch (err) {
      let errorMessage = 'Login failed. Please try again.';

      // Handle specific error cases with more detailed messages
      if (err.message.includes('NetworkError') || err.message.includes('Failed to fetch')) {
        errorMessage = 'Unable to connect to the server. Please check your internet connection and try again.';
      } else if (err.message.includes('ECONNREFUSED')) {
        errorMessage = 'The server is not responding. Please try again later or contact support.';
      } else if (err.status === 401 || err.message.includes('Invalid credentials')) {
        errorMessage = 'Invalid email or password. Please try again.';
      } else if (err.status === 405) {
        errorMessage = 'Login method not allowed. Please contact support if this issue persists.';
      } else if (err.status === 500) {
        errorMessage = 'Server error. Please try again later or contact support.';
      } else if (err.message.includes('No user data received')) {
        errorMessage = 'Invalid server response. Please try again or contact support.';
      } else if (err.message.includes('Email and password are required')) {
        errorMessage = 'Please enter both email and password.';
      } else if (err.message.includes('Network')) {
        errorMessage = 'Network error. Please check your connection.';
      } else {
        errorMessage = err.message || 'Login failed. Please try again.';
      }

      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setAuthLoading(false);
    }
  };

  const register = async (userData) => {
    try {
      setError(null);
      setAuthLoading(true);

      const data = await ApiService.register(userData);

      // After successful registration, automatically log in the user
      if (data.data?.token) {
        const userData = data.data.user || data.user || data;
        setUser(userData);
      }
      return data;
    } catch (err) {
      const message = err.status === 503 ? 'Service unavailable. Please try again later.' : err.message;
      setError(message);
      throw new Error(message);
    } finally {
      setAuthLoading(false);
    }
  };

  const updateProfile = async (profileData) => {
    try {
      setError(null);
      const updatedUser = await ApiService.updateProfile(profileData);
      setUser(updatedUser);
      return updatedUser;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const changePassword = async (passwordData) => {
    try {
      setError(null);
      await ApiService.changePassword(passwordData);
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const refreshUser = async () => {
    const userData = await ApiService.getProfile();
    setUser(userData);
    return userData;
  };

  // Create the context value object
  const contextValue = {
    user,
    loading,
    error,
    authLoading,
    isAuthenticated: !!user,
    // Auth methods
    login,
    register,
    logout: ApiService.logout,
    // User methods
    updateUser: setUser,
    updateProfile,
    changePassword,
    refreshUser,
    // Error handling
    clearError,
    setError,
    // Token
    token: ApiService.getToken()
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
