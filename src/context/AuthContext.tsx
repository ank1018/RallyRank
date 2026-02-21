import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getCurrentUid, onAuthStateChanged, getUserProfile, ensureUserProfile } from '../services/firebase';
import type { UserProfile } from '../types/firestore';

const LOG_TAG = '[AuthContext]';

type AuthContextValue = {
  uid: string | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoadError: boolean;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  uid: null,
  profile: null,
  loading: true,
  profileLoadError: false,
  refreshProfile: async () => {},
});

const BOOTSTRAP_TIMEOUT_MS = 10000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(() => getCurrentUid());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const authStateReceived = useRef(false);

  useEffect(() => {
    if (__DEV__) console.warn(`${LOG_TAG} registering onAuthStateChanged`);
    const unsub = onAuthStateChanged((newUid) => {
      if (__DEV__) console.warn(`${LOG_TAG} onAuthStateChanged uid=${newUid ?? 'null'}`);
      authStateReceived.current = true;
      setUid(newUid);
      setLoading(false);
      setProfileLoadError(false);
      if (!newUid) {
        setProfile(null);
        return;
      }
      getUserProfile(newUid)
        .then((p) => {
          setProfile(p);
          setProfileLoadError(p === null);
        })
        .catch(() => {
          setProfile(null);
          setProfileLoadError(true);
        });
    });

    const t = setTimeout(() => {
      if (authStateReceived.current) return;
      if (__DEV__) console.warn(`${LOG_TAG} bootstrap timeout: Firebase auth state did not fire, showing app anyway`);
      setLoading(false);
    }, BOOTSTRAP_TIMEOUT_MS);

    return () => {
      clearTimeout(t);
      unsub();
    };
  }, []);

  const refreshProfile = async () => {
    if (!uid) return;
    setProfileLoadError(false);
    try {
      const p = await ensureUserProfile(uid);
      setProfile(p);
      if (p === null) setProfileLoadError(true);
    } catch {
      setProfile(null);
      setProfileLoadError(true);
    }
  };

  return (
    <AuthContext.Provider value={{ uid, profile, loading, profileLoadError, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
