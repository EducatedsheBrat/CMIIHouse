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
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { userKey, type Role } from '../lib/constants';
import { isValidEmail } from '../lib/utils';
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
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** Creates an email/password account and sends the verification email. */
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  /**
   * QR / "Join the House" setup: create (or re-use) an email+PIN account and claim the roster
   * entry by proving identity with the matching Panther ID. No email verification needed.
   */
  claimAccount: (email: string, pin: string, pantherId: string) => Promise<void>;
  /**
   * Open self-registration (ceremony backup): create an email+PIN account and the caller's OWN
   * roster entry. A student lands unsorted on the ceremony waitlist. With asStaff, the entry is a
   * POWERLESS pending-faculty request (role stays 'student', pendingRole='faculty') and the caller
   * is signed back out until an admin approves them — self-signup can never grant faculty powers.
   */
  registerStudent: (email: string, pin: string, name: string, seasonId: string, asStaff?: boolean) => Promise<void>;
  resendVerification: () => Promise<void>;
  /** Re-checks verification after the user clicks the emailed link. Resolves true once verified. */
  refreshVerification: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  /** Change the signed-in user's PIN in place: re-checks the current PIN, then sets the new one. */
  changePin: (currentPin: string, newPin: string) => Promise<void>;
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
  // Bumped after a claim so the profile listener re-subscribes: its first read (before the claim
  // wrote the uid) was permission-denied, which permanently ends a Firestore listener.
  const [resub, setResub] = useState(0);
  const linkedRef = useRef<string | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setVerified(!!user?.emailVerified);
      setAuthResolved(true);
    });
  }, []);

  const email = firebaseUser?.email ? userKey(firebaseUser.email) : null;

  // Subscribe to the roster entry whenever signed in. The rules let a verified account OR a
  // claimed PIN account (its stored uid matches this sign-in) read its own doc; an unverified,
  // unclaimed account is refused, which arrives here as "no profile".
  useEffect(() => {
    if (!email) return;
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
  }, [email, resub]);

  const profile = profileState && profileState.key === email ? profileState.profile : null;
  // A PIN student is in once they've claimed: their stored uid matches this sign-in.
  const claimed = !!(profile && firebaseUser && profile.uid === firebaseUser.uid);
  const hasAccess = verified || claimed;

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
  else if (!profileState || profileState.key !== email) status = 'loading';
  else if (profile && hasAccess) status = 'ready';
  else if (!verified) status = 'unverified'; // mid-setup PIN account, or a legacy unverified email account
  else status = 'unprovisioned'; // verified, but the email isn't on the roster

  const signInWithEmail = useCallback(async (emailInput: string, password: string) => {
    await signInWithEmailAndPassword(auth, emailInput.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (emailInput: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, emailInput.trim(), password);
    await sendEmailVerification(cred.user);
  }, []);

  const claimAccount = useCallback(async (emailInput: string, pin: string, pantherId: string) => {
    const id = userKey(emailInput);
    // New account, or re-use an existing one (a retry after a claim that didn't go through).
    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, id, pin);
    } catch (err) {
      if ((err as { code?: string }).code === 'auth/email-already-in-use') {
        cred = await signInWithEmailAndPassword(auth, id, pin);
      } else {
        throw err;
      }
    }
    // Bind this uid to the roster entry; the rules check claimPid against the stored Panther ID.
    try {
      await updateDoc(doc(db, 'users', id), {
        uid: cred.user.uid,
        authLinked: true,
        claimPid: pantherId.trim(),
        lastLoginAt: serverTimestamp(),
      });
    } catch (err) {
      // Don't leave them stranded in a signed-in-but-unclaimed state.
      await fbSignOut(auth).catch(() => undefined);
      throw err;
    }
    // The profile listener that started at sign-in was refused (doc wasn't claimed yet) and is now
    // dead; re-subscribe so it reads the freshly claimed doc and the app advances without a refresh.
    setResub((n) => n + 1);
  }, []);

  const registerStudent = useCallback(async (emailInput: string, pin: string, name: string, seasonId: string, asStaff = false) => {
    // Open self-signup: any valid email. The form enforces this too; guard it here so a bypassed
    // button can't create an account from a malformed address.
    if (!isValidEmail(emailInput)) {
      throw new Error('Please enter a valid email address.');
    }
    const id = userKey(emailInput);
    // New account, or re-use an existing one (a retry, or someone who already made an account).
    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, id, pin);
    } catch (err) {
      if ((err as { code?: string }).code === 'auth/email-already-in-use') {
        cred = await signInWithEmailAndPassword(auth, id, pin);
      } else {
        throw err;
      }
    }
    const ref = doc(db, 'users', id);
    try {
      // Create the roster entry directly — we do NOT read it first. A brand-new, still-unverified
      // account isn't allowed to read its own (missing) roster doc, so a getDoc here would come
      // back permission-denied and abort a perfectly good signup. A valid create always succeeds;
      // Firestore refuses it only when an entry ALREADY exists (an admin pre-add, or a previous
      // signup) — and that refusal leaves the existing entry untouched, which is exactly what we
      // want, so we swallow it and carry on rather than clobbering anyone.
      await setDoc(ref, {
        email: id,
        displayName: name.trim(),
        role: 'student', // self-signup is ALWAYS a student; staff requests are promoted by an admin.
        houseId: null,
        sorted: false,
        sortedAt: null,
        seasonId,
        totalPoints: 0,
        major: null,
        classYear: null,
        pantherId: null,
        phone: null,
        authLinked: true,
        // Staff requests don't wait in the lobby or show on the ceremony waitlist.
        lobbyState: !asStaff,
        createdAt: serverTimestamp(),
        uid: cred.user.uid,
        ...(asStaff ? { pendingRole: 'faculty' } : {}),
      });
    } catch (err) {
      // A create refused because an entry already exists is fine — leave it be. Anything else
      // (e.g. a network failure) is real: don't leave them signed in but unprovisioned.
      if ((err as { code?: string }).code !== 'permission-denied') {
        await fbSignOut(auth).catch(() => undefined);
        throw err;
      }
    }
    if (asStaff) {
      // Hold them out until an admin approves — a pending-faculty account has no app access yet.
      await fbSignOut(auth).catch(() => undefined);
      return;
    }
    // Re-subscribe the profile listener: its first read (before the doc existed) was denied.
    setResub((n) => n + 1);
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

  const changePin = useCallback(async (currentPin: string, newPin: string) => {
    const user = auth.currentUser;
    if (!user?.email) throw new Error('You’re not signed in.');
    // Re-authenticate so Firebase accepts the change (and so a wrong current PIN is caught here).
    const cred = EmailAuthProvider.credential(user.email, currentPin);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPin);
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
      signInWithEmail,
      signUpWithEmail,
      claimAccount,
      registerStudent,
      resendVerification,
      refreshVerification,
      resetPassword,
      changePin,
      signOut,
    }),
    [status, firebaseUser, profile, signInWithEmail, signUpWithEmail, claimAccount, registerStudent, resendVerification, refreshVerification, resetPassword, changePin, signOut],
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
