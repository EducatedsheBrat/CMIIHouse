'use client';

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { userKey, type Role } from '../lib/constants';
import type { AppUser } from '../lib/types';
import { toAppUser } from './useStudents';

/**
 * - unverified: signed in with an email/password account whose address isn't confirmed yet.
 *   Security rules ignore unverified emails, so nothing can load until the link is clicked.
 * - unprovisioned: verified, but the email isn't on the roster.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'unverified' | 'unprovisioned' | 'ready';

interface AuthContextValue {
  status: AuthStatus;
  firebaseUser: User | null;
  profile: AppUser | null;
  role: Role | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** Creates an email/password account and sends the verification email. */
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  /** Re-checks verification after the user clicks the emailed link. Resolves true once verified. */
  refreshVerification: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function homeForRole(role: Role | null | undefined): string {
  switch (role) {
    case 'admin':
    case 'viewer':
      return '/admin';
    case 'faculty':
      return '/award';
    case 'student':
      return '/dashboard';
    default:
      return '/';
  }
}

export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'That email and password don’t match an account.';
    case 'auth/email-already-in-use':
      return 'That email already has an account. Use “Sign in” instead, or reset your password.';
    case 'auth/weak-password':
      return 'Choose a password with at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t enabled in Firebase Authentication yet.';
    case 'auth/unauthorized-domain':
      return 'This domain isn’t authorized for sign-in. Add it in Firebase → Authentication → Settings.';
    default:
      return (err as Error)?.message || 'Something went wrong signing in.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  // Mirrors firebaseUser.emailVerified, which the SDK mutates in place (so React can't see it change).
  const [verified, setVerified] = useState(false);
  // The profile snapshot is tagged with the email it belongs to so a stale
  // profile never flashes for a different account.
  const [profileState, setProfileState] = useState<{ key: string; profile: AppUser | null } | null>(null);
  const linkedRef = useRef<string | null>(null);

  useEffect(() => {
    getRedirectResult(auth).catch(() => undefined);
    return onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setVerified(!!user?.emailVerified);
      setAuthResolved(true);
    });
  }, []);

  const email = firebaseUser?.email ? userKey(firebaseUser.email) : null;
  // Don't even try to read the roster until the address is confirmed — the rules would refuse it.
  const profileEmail = verified ? email : null;

  useEffect(() => {
    if (!email || !verified) return;
    return onSnapshot(
      doc(db, 'users', email),
      (snap) => {
        setProfileState({
          key: email,
          profile: snap.exists() ? toAppUser(snap.id, snap.data()) : null,
        });
      },
      () => setProfileState({ key: email, profile: null }),
    );
  }, [email, verified]);

  const profile = profileState && profileState.key === profileEmail ? profileState.profile : null;

  // Record the auth uid + last login once per session.
  useEffect(() => {
    if (!firebaseUser) {
      linkedRef.current = null;
      return;
    }
    if (!profile || linkedRef.current === firebaseUser.uid) return;
    linkedRef.current = firebaseUser.uid;
    // First sign-in matches the account to the imported roster entry: record the uid and mark it linked.
    const patch: Record<string, unknown> = { uid: firebaseUser.uid, authLinked: true, lastLoginAt: serverTimestamp() };
    if (firebaseUser.photoURL) patch.photoURL = firebaseUser.photoURL;
    updateDoc(doc(db, 'users', profile.id), patch).catch(() => undefined);
  }, [firebaseUser, profile]);

  let status: AuthStatus;
  if (!authResolved) status = 'loading';
  else if (!firebaseUser) status = 'signedOut';
  else if (!email) status = 'unprovisioned';
  else if (!verified) status = 'unverified';
  else if (!profileState || profileState.key !== email) status = 'loading';
  else status = profile ? 'ready' : 'unprovisioned';

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (emailInput: string, password: string) => {
    await signInWithEmailAndPassword(auth, emailInput.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (emailInput: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, emailInput.trim(), password);
    await sendEmailVerification(cred.user);
  }, []);

  const resendVerification = useCallback(async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerification = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return false;
    await user.reload();
    if (!user.emailVerified) return false;
    // The verified flag lives in the ID token that Firestore sends; get a fresh one before reading.
    await user.getIdToken(true);
    setVerified(true);
    return true;
  }, []);

  const resetPassword = useCallback(async (emailInput: string) => {
    await sendPasswordResetEmail(auth, emailInput.trim());
  }, []);

  const signOut = useCallback(async () => {
    await fbSignOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      firebaseUser,
      profile: status === 'ready' ? profile : null,
      role: status === 'ready' ? profile?.role ?? null : null,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerification,
      refreshVerification,
      resetPassword,
      signOut,
    }),
    [status, firebaseUser, profile, signInWithGoogle, signInWithEmail, signUpWithEmail, resendVerification, refreshVerification, resetPassword, signOut],
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
