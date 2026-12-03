/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearSession,
  completePasswordReset,
  getStoredSession,
  initiatePasswordReset,
  loginWithCredentials,
  registerNewUser,
  saveOnboardingProfile,
} from '../services/authService';
import { syncWorkspaceFromBackend } from '../services/vyaparApi';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => getStoredSession());

  useEffect(() => {
    if (!user) return;
    syncWorkspaceFromBackend().catch((err) => {
      if (err?.response?.status === 401) {
        clearSession();
        setUser(null);
      }
    });
  }, [user]);

  const login = useCallback(async (credentials) => {
    const loggedInUser = await loginWithCredentials(credentials);
    setUser(loggedInUser);
    await syncWorkspaceFromBackend().catch(() => {});
    return loggedInUser;
  }, []);

  const register = useCallback(async (registrationData) => {
    const registeredUser = await registerNewUser(registrationData);
    setUser(registeredUser);
    await syncWorkspaceFromBackend().catch(() => {});
    return registeredUser;
  }, []);

  const completeOnboarding = useCallback(
    async (onboardingData) => {
      if (!user) throw new Error('No active session.');
      const updatedUser = await saveOnboardingProfile(user, onboardingData);
      setUser(updatedUser);
      await syncWorkspaceFromBackend().catch(() => {});
      return updatedUser;
    },
    [user]
  );

  const logout = useCallback(() => {
    clearSession();
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('vyapardesk_') || k.startsWith('vyapendesk_'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore
    }
    setUser(null);
  }, []);

  const requestPasswordReset = useCallback(async (identifier) => {
    return initiatePasswordReset(identifier);
  }, []);

  const resetPassword = useCallback(async (payload) => {
    return completePasswordReset(payload);
  }, []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    completeOnboarding,
    requestPasswordReset,
    resetPassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
};
