'use client';

import React, { createContext, useEffect, useState, useCallback, useMemo } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import {
  handleGoogleRedirectResult,
  logoutUser as firebaseLogout,
} from '@/lib/auth';
import { upsertUserDocument } from '@/lib/firestore';

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [, setRevision] = useState(0);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    // Handle any pending Google Sign-In redirect result
    handleGoogleRedirectResult().catch(() => {});

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!isMounted) return;
      setUser(firebaseUser);
      setLoading(false);

      if (firebaseUser) {
        upsertUserDocument(firebaseUser).catch(() => {});
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await firebaseLogout();
  }, []);

  const refreshUser = useCallback(async () => {
    if (!auth?.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    setRevision((prev) => prev + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isConfigured: isFirebaseConfigured,
      signOut,
      refreshUser,
    }),
    [user, loading, signOut, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
