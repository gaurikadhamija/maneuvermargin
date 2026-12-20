import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  updatePassword,
  deleteUser,
  signOut,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  isFileProtocol,
  testFirestoreConnection,
} from '../firebase/config';
import {
  ensureUserProfile,
  updateUserProfileDoc,
} from '../firebase/services';
import { UserProfileRecord } from '../firebase/types';
import { deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase/config';

const LOCAL_ACCOUNTS_KEY = 'mm_local_accounts_v1';
const LOCAL_SESSION_KEY = 'mm_local_session_v1';

interface LocalAccountRecord {
  uid: string;
  displayName: string;
  email: string;
  password: string;
  photoURL?: string;
}

function readLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function writeLocalAccounts(accounts: LocalAccountRecord[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage errors
  }
}

function makeLocalUser(acc: LocalAccountRecord): User {
  return {
    uid: acc.uid,
    displayName: acc.displayName,
    email: acc.email,
    photoURL: acc.photoURL || null,
    emailVerified: true,
    isAnonymous: false,
  } as unknown as User;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  authReady: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  updateUserDisplayName: (name: string) => Promise<void>;
  updateUserPhotoUrl: (url: string) => Promise<void>;
  changeUserPassword: (newPassword: string) => Promise<void>;
  deleteUserAccount: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (isFileProtocol()) {
      try {
        const savedEmail = localStorage.getItem(LOCAL_SESSION_KEY);
        if (savedEmail) {
          const found = readLocalAccounts().find((a) => a.email === savedEmail);
          if (found) {
            setUser(makeLocalUser(found));
            setProfile({
              userId: found.uid,
              displayName: found.displayName,
              email: found.email,
              photoURL: found.photoURL,
            });
          }
        }
      } catch {
        // ignore storage errors
      }
      setAuthReady(true);
      return;
    }

    testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile(nextUser);
          setProfile(prof);
        } catch {
          setProfile({
            userId: nextUser.uid,
            displayName: nextUser.displayName || nextUser.email?.split('@')[0] || 'Engineer',
            email: nextUser.email || '',
            photoURL: nextUser.photoURL || undefined,
          });
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    if (isFileProtocol()) {
      throw new Error('Google Sign-In requires an HTTP/HTTPS server. Use Local Demo Workspace or Email/Password offline.');
    }
    const res = await signInWithPopup(auth, googleProvider);
    const prof = await ensureUserProfile(res.user);
    setProfile(prof);
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (isFileProtocol()) {
      const normalized = email.trim().toLowerCase();
      const found = readLocalAccounts().find((a) => a.email === normalized);
      if (!found || found.password !== password) {
        throw new Error('Incorrect email or password for local offline account.');
      }
      try { localStorage.setItem(LOCAL_SESSION_KEY, found.email); } catch { /* ignore */ }
      setUser(makeLocalUser(found));
      setProfile({
        userId: found.uid,
        displayName: found.displayName,
        email: found.email,
        photoURL: found.photoURL,
      });
      return;
    }
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    if (isFileProtocol()) {
      const normalized = email.trim().toLowerCase();
      const accounts = readLocalAccounts();
      if (accounts.some((a) => a.email === normalized)) {
        throw new Error('A local account already exists with that email address.');
      }
      const next: LocalAccountRecord = {
        uid: `local-${Date.now()}`,
        displayName: name.trim() || normalized.split('@')[0],
        email: normalized,
        password,
      };
      writeLocalAccounts([...accounts, next]);
      try { localStorage.setItem(LOCAL_SESSION_KEY, next.email); } catch { /* ignore */ }
      setUser(makeLocalUser(next));
      setProfile({
        userId: next.uid,
        displayName: next.displayName,
        email: next.email,
      });
      return;
    }
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    await sendEmailVerification(cred.user).catch(() => {});
    const prof = await ensureUserProfile({
      uid: cred.user.uid,
      displayName: name.trim(),
      email: cred.user.email,
      photoURL: cred.user.photoURL,
    });
    setProfile(prof);
  };

  const sendPasswordReset = async (email: string) => {
    if (isFileProtocol()) {
      throw new Error('Password reset emails require an online server. Local accounts are stored in this browser.');
    }
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (isFileProtocol()) return;
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const updateUserDisplayName = async (name: string) => {
    const trimmed = name.trim();
    if (isFileProtocol()) {
      if (!user) return;
      const accounts = readLocalAccounts().map((a) =>
        a.uid === user.uid ? { ...a, displayName: trimmed } : a
      );
      writeLocalAccounts(accounts);
      setProfile((prev) => (prev ? { ...prev, displayName: trimmed } : prev));
      return;
    }
    if (!auth.currentUser) return;
    await updateProfile(auth.currentUser, { displayName: trimmed });
    await updateUserProfileDoc(auth.currentUser.uid, { displayName: trimmed });
    setProfile((prev) => (prev ? { ...prev, displayName: trimmed } : prev));
  };

  const updateUserPhotoUrl = async (url: string) => {
    const trimmed = url.trim();
    if (isFileProtocol()) {
      if (!user) return;
      const accounts = readLocalAccounts().map((a) =>
        a.uid === user.uid ? { ...a, photoURL: trimmed } : a
      );
      writeLocalAccounts(accounts);
      setProfile((prev) => (prev ? { ...prev, photoURL: trimmed } : prev));
      return;
    }
    if (!auth.currentUser) return;
    await updateProfile(auth.currentUser, { photoURL: trimmed });
    await updateUserProfileDoc(auth.currentUser.uid, { photoURL: trimmed });
    setProfile((prev) => (prev ? { ...prev, photoURL: trimmed } : prev));
  };

  const changeUserPassword = async (newPassword: string) => {
    if (isFileProtocol()) {
      if (!user) return;
      const accounts = readLocalAccounts().map((a) =>
        a.uid === user.uid ? { ...a, password: newPassword } : a
      );
      writeLocalAccounts(accounts);
      return;
    }
    if (!auth.currentUser) return;
    await updatePassword(auth.currentUser, newPassword);
  };

  const deleteUserAccount = async () => {
    if (isFileProtocol()) {
      if (!user) return;
      const accounts = readLocalAccounts().filter((a) => a.uid !== user.uid);
      writeLocalAccounts(accounts);
      try { localStorage.removeItem(LOCAL_SESSION_KEY); } catch { /* ignore */ }
      setUser(null);
      setProfile(null);
      return;
    }
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    await deleteDoc(doc(db, 'users', uid)).catch(() => {});
    await deleteUser(auth.currentUser);
    setProfile(null);
  };

  const logout = async () => {
    if (isFileProtocol()) {
      try { localStorage.removeItem(LOCAL_SESSION_KEY); } catch { /* ignore */ }
      setUser(null);
      setProfile(null);
      return;
    }
    await signOut(auth);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerification,
        updateUserDisplayName,
        updateUserPhotoUrl,
        changeUserPassword,
        deleteUserAccount,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
