'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authErrorMessage, homeForRole, useAuth } from '../../hooks/useAuth';
import { HOUSE_IDS } from '../../lib/constants';
import { Crest } from '../shared/Crest';
import { GoldBorder } from '../shared/GoldBorder';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { Shield } from '../shared/Shield';
import { FullScreenLoader, Notice, Spinner } from '../shared/States';

export function LoginScreen() {
  const { status, role, firebaseUser, signInWithGoogle, signInWithEmail, signUpWithEmail, resendVerification, refreshVerification, resetPassword, signOut } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [busy, setBusy] = useState<'gsu' | 'email' | 'verify' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Once signed in, return to the page that sent us here (same-origin paths only), else the role's home.
  useEffect(() => {
    if (status !== 'ready') return;
    const safeNext = next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : null;
    router.replace(safeNext ?? homeForRole(role));
  }, [status, role, next, router]);

  if ((status === 'loading' && !busy) || status === 'ready') return <FullScreenLoader />;

  const run = async (kind: 'gsu' | 'email' | 'verify', fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    void run('email', () => (mode === 'signup' ? signUpWithEmail(email, password) : signInWithEmail(email, password)));
  };

  const forgotPassword = () => {
    if (!email.trim()) {
      setError('Type your email above first, then choose “Forgot password?”.');
      return;
    }
    void run('email', async () => {
      await resetPassword(email);
      setInfo('If that email has an account, a reset link is on its way.');
    });
  };

  const checkVerified = () =>
    run('verify', async () => {
      const ok = await refreshVerification();
      if (!ok) setError('We haven’t seen the confirmation yet. Click the link in the email, then try again.');
    });

  const resend = () =>
    run('verify', async () => {
      await resendVerification();
      setInfo('Sent again. Check your inbox (and spam).');
    });

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Royal backdrop: a soft halo and the four house shields keeping watch. */}
      <div className="pointer-events-none absolute left-1/2 top-[18%] h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-royal-panel/60 blur-3xl" />
      <div className="pointer-events-none absolute inset-x-0 top-8 hidden justify-center gap-[46vw] opacity-20 lg:flex">
        <div className="flex flex-col gap-10">
          <Shield houseId={HOUSE_IDS[0]} size={70} />
          <Shield houseId={HOUSE_IDS[2]} size={70} />
        </div>
        <div className="flex flex-col gap-10">
          <Shield houseId={HOUSE_IDS[1]} size={70} />
          <Shield houseId={HOUSE_IDS[3]} size={70} />
        </div>
      </div>

      <Link href="/" className="relative mb-6 btn-text">
        ← Leaderboard
      </Link>

      <GoldBorder className="relative w-full max-w-sm px-6 pb-7 pt-8 animate-fade-up">
        <div className="flex flex-col items-center text-center">
          <Crest size={84} className="drop-shadow-[0_0_24px_rgba(212,168,67,0.35)]" />
          <h1 className="mt-4 font-display text-[28px] font-black leading-tight text-gold-gradient">CMII Den Points</h1>
          <p className="mt-1 font-heading text-[11px] uppercase tracking-[0.28em] text-white/55">The CMII House System</p>
        </div>

        <OrnamentalDivider className="my-6" />

        {status === 'unverified' ? (
          <div className="parchment p-4 text-center">
            <p className="font-heading text-sm font-bold">Check your email</p>
            <p className="mt-1.5 text-xs leading-relaxed text-parchment-ink/75">
              We sent a confirmation link to <strong className="break-all">{firebaseUser?.email}</strong>. Click it, then come back and continue.
            </p>
            <button type="button" onClick={checkVerified} disabled={busy !== null} className="btn btn-gold mt-3 w-full">
              {busy === 'verify' && <Spinner size={14} />}
              I’ve confirmed my email
            </button>
            <div className="mt-3 flex justify-center gap-4">
              <button type="button" onClick={resend} className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink underline-offset-4 hover:underline">
                Resend email
              </button>
              <button type="button" onClick={signOut} className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink underline-offset-4 hover:underline">
                Use a different email
              </button>
            </div>
          </div>
        ) : status === 'unprovisioned' ? (
          <div className="parchment p-4 text-center">
            <p className="font-heading text-sm font-bold">Your email is not registered</p>
            <p className="mt-1.5 text-xs leading-relaxed text-parchment-ink/75">
              Your email is not registered. Contact your instructor. <strong className="break-all">{firebaseUser?.email ?? 'This account'}</strong> hasn’t been added to Den Points yet.
            </p>
            <button type="button" onClick={signOut} className="mt-3 font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink underline-offset-4 hover:underline">
              Use a different account
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => run('gsu', signInWithGoogle)}
              disabled={busy !== null}
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-gold/50 bg-white px-4 py-3 text-[15px] font-semibold text-[#1f1f1f] transition hover:bg-parchment disabled:opacity-60"
            >
              {busy === 'gsu' && <Spinner size={18} className="border-black/20 border-t-black/70" />}
              Sign in with Google
            </button>
            <p className="mt-2 text-center text-[11px] text-white/40">Faculty and staff: use the email your invite was sent to</p>

            <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-white/35">
              <span className="h-px flex-1 bg-white/15" />
              Students
              <span className="h-px flex-1 bg-white/15" />
            </div>

            <form onSubmit={submitEmail} className="space-y-3">
              <div>
                <label className="label" htmlFor="login-email">GSU email</label>
                <input id="login-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@student.gsu.edu" autoComplete="email" required />
              </div>
              <div>
                <label className="label" htmlFor="login-password">{mode === 'signup' ? 'Create a password' : 'Password'}</label>
                <input
                  id="login-password"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'signup' ? 8 : undefined}
                  required
                />
              </div>
              <button type="submit" disabled={busy !== null} className="btn btn-gold w-full">
                {busy === 'email' && <Spinner size={14} />}
                {mode === 'signup' ? 'Create my account' : 'Sign in'}
              </button>
            </form>
            <div className="mt-3 flex items-center justify-between text-xs">
              <button type="button" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(null); setInfo(null); }} className="btn-text">
                {mode === 'signup' ? 'I already have an account' : 'First time? Create account'}
              </button>
              {mode === 'signin' && (
                <button type="button" onClick={forgotPassword} className="btn-text">
                  Forgot password?
                </button>
              )}
            </div>
          </>
        )}

        {error && <Notice tone="error" className="mt-4">{error}</Notice>}
        {info && <Notice tone="info" className="mt-4">{info}</Notice>}
      </GoldBorder>

      <p className="relative mt-6 text-center text-[11px] text-white/35">Creative Media Industries Institute · Georgia State University</p>
    </div>
  );
}
