import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../api/client';
import { cancelGwangLabNotifications } from '../utils/notifications';

export interface UserInfo {
  id: string;
  name: string;
  email: string;
  avatarDataUrl?: string | null;
  avatarUpdatedAt?: string | null;
  createdAt?: string;
}

export interface SkinProfileInfo {
  _id?: string;
  ageRange?: string;
  skinType?: string;
  concerns: string[];
  sensitivities: string[];
  currentRoutine?: string;
  goals: string[];
  budget?: string;
  routineComplexity?: string;
  planManagement?: {
    pacing?: 'gentle' | 'balanced' | 'progressive';
    checkInCadence?: 'daily' | 'every_other_day' | 'weekly';
    maxAmSteps?: number;
    maxPmSteps?: number;
  };
  onboardingCompleted: boolean;
}

interface AuthContextValue {
  user: UserInfo | null;
  skinProfile: SkinProfileInfo | null;
  loading: boolean;
  googleEnabled: boolean;
  googleClientId: string | null;
  refreshSession: () => Promise<void>;
  signInWithToken: (token: string, user: UserInfo, profile: SkinProfileInfo | null) => Promise<void>;
  updateSessionToken: (token: string) => Promise<void>;
  updateUser: (nextUser: UserInfo) => void;
  setSkinProfile: (profile: SkinProfileInfo | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [skinProfile, setSkinProfile] = useState<SkinProfileInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || null
  );

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    setSkinProfile(null);
  }, []);

  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const refreshSession = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const task = (async () => {
      try {
        const cfg = await apiRequest<{ googleEnabled: boolean; googleClientId?: string | null }>(
          '/auth/config',
          { timeoutMs: 4000 }
        ).catch(() => ({
          googleEnabled: Boolean(process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID),
          googleClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || null,
        }));
        setGoogleEnabled(cfg.googleEnabled);
        if (cfg.googleClientId) {
          setGoogleClientId(cfg.googleClientId);
        }

        const token = await getStoredToken();
        if (!token) {
          setUser(null);
          setSkinProfile(null);
          return;
        }

        const data = await apiRequest<{
          user: UserInfo;
          skinProfile: SkinProfileInfo | null;
        }>('/auth/me', { timeoutMs: 5000 }, handleUnauthorized);

        setUser(data.user);
        setSkinProfile(data.skinProfile);
      } catch {
        setUser(null);
        setSkinProfile(null);
      } finally {
        setLoading(false);
        refreshInFlightRef.current = null;
      }
    })();
    refreshInFlightRef.current = task;
    return task;
  }, [handleUnauthorized]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const signInWithToken = useCallback(
    async (token: string, nextUser: UserInfo, nextProfile: SkinProfileInfo | null) => {
      await setStoredToken(token);
      setUser(nextUser);
      setSkinProfile(nextProfile);
    },
    []
  );

  const updateSessionToken = useCallback(async (token: string) => {
    await setStoredToken(token);
  }, []);

  const updateUser = useCallback((nextUser: UserInfo) => {
    setUser((prev) => (prev ? { ...prev, ...nextUser } : nextUser));
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error during logout
    }
    try {
      await cancelGwangLabNotifications();
    } catch {
      // ignore notification cancellation error during logout
    }
    await clearStoredToken();
    setUser(null);
    setSkinProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        skinProfile,
        loading,
        googleEnabled,
        googleClientId,
        refreshSession,
        signInWithToken,
        updateSessionToken,
        updateUser,
        setSkinProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
