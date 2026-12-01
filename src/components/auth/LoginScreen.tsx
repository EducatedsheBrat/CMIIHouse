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

type Mode = 'student' | 'faculty';

export function LoginScreen() {
  const { status, role, firebaseUser, signInWithEmail, signUpWithEmail, resendVerification, refreshVerification, resetPassword, signOut } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [busy, setBusy] = useState<'email' | 'verify' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('student');
  // Faculty have no Panther ID, so first-timers prove the email is theirs with a confirmation link.
  const [facultySetup, setFacultySetup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  // Once signed in, return to the page that sent us here (same-origin paths only), else the role's home.
  useEffect(() => {
    if (status !== 'ready') return;
    const safeNext = next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : null;
    router.replace(safeNext ?? homeForRole(role));
  }, [status, role, next, router]);

  if ((status === 'loading' && !busy) || status === 'ready') return <FullScreenLoader />;

  const run = async (kind: 'email' | 'verify', fn: () => Promise<void>) => {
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

  const switchMode = (m: Mode) => {
    setMode(m);
    setFacultySetup(false);
    setError(null);
    setInfo(null);
  };

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    void run('email', () => signInWithEmail(email, password));
  };

  const facultyPinOk = /^\d{6}$/.test(pin);
  const facultySetupValid = email.trim().length > 0 && facultyPinOk && pin === confirmPin;

  const submitFacultySetup = (e: FormEvent) => {
    e.preventDefault();
    if (!facultySetupValid) return;
    // Creates the email+PIN account and sends the confirmation link; status then flips to "unverified".
    void run('email', () => signUpWithEmail(email, pin));
  };

  const forgotPassword = () => {
    if (!email.trim()) {
      setError('Type your email above first, then choose “Forgot PIN?”.');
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
          <h1 className="mt-4 font-display text-[28px] font-black leading-tight text-gold-gradient">CMII House Points</h1>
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
              <strong className="break-all">{firebaseUser?.email ?? 'This account'}</strong> hasn’t been added to House Points yet. Contact your instructor or an admin.
            </p>
            <button type="button" onClick={signOut} className="mt-3 font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink underline-offset-4 hover:underline">
              Use a different account
            </button>
          </div>
        ) : (
          <>
            {/* Separate doors: students claim with a Panther ID; faculty/staff set a PIN confirmed by email. */}
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/20 p-1">
              {(['student', 'faculty'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`rounded-lg px-3 py-2 font-heading text-[11px] font-bold uppercase tracking-[0.16em] transition ${
                    mode === m ? 'bg-gold text-black/80 shadow' : 'text-white/50 hover:text-white/80'
                  }`}
                >
                  {m === 'student' ? 'Student' : 'Faculty / Staff'}
                </button>
              ))}
            </div>

            {mode === 'faculty' && facultySetup ? (
              <>
                <p className="mb-4 text-center text-xs leading-relaxed text-white/55">
                  Enter the GSU email an admin added for you and choose a 6-digit PIN. We’ll email you a link to confirm it’s you.
                </p>
                <form onSubmit={submitFacultySetup} className="space-y-3">
                  <div>
                    <label className="label" htmlFor="setup-email">GSU email</label>
                    <input id="setup-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gsu.edu" autoComplete="email" required />
                  </div>
                  <div>
                    <label className="label" htmlFor="setup-pin">Create a 6-digit PIN</label>
                    <input
                      id="setup-pin"
                      type="password"
                      className="input tracking-[0.5em]"
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="● ● ● ● ● ●"
                      inputMode="numeric"
                      autoComplete="new-password"
                      required
                    />
                    {pin.length > 0 && !facultyPinOk && <p className="mt-1 text-xs text-amber-300">Your PIN must be exactly 6 digits.</p>}
                  </div>
                  <div>
                    <label className="label" htmlFor="setup-confirm">Confirm PIN</label>
                    <input
                      id="setup-confirm"
                      type="password"
                      className="input tracking-[0.5em]"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="● ● ● ● ● ●"
                      inputMode="numeric"
                      autoComplete="new-password"
                      required
                    />
                    {confirmPin.length > 0 && pin !== confirmPin && <p className="mt-1 text-xs text-amber-300">The PINs don’t match.</p>}
                  </div>
                  <button type="submit" disabled={busy !== null || !facultySetupValid} className="btn btn-gold w-full">
                    {busy === 'email' && <Spinner size={14} />}
                    Set up my PIN
                  </button>
                </form>
                <p className="mt-3 text-center text-xs">
                  <button type="button" onClick={() => setFacultySetup(false)} className="btn-text">
                    Already set up? Sign in
                  </button>
                </p>
              </>
            ) : (
              <>
                <form onSubmit={submitEmail} className="space-y-3">
                  <div>
                    <label className="label" htmlFor="login-email">GSU email</label>
                    <input
                      id="login-email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={mode === 'student' ? 'name@student.gsu.edu' : 'name@gsu.edu'}
                      autoComplete="email"
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="login-password">PIN</label>
                    <input
                      id="login-password"
                      type="password"
                      className="input tracking-[0.4em]"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      inputMode="numeric"
                      autoComplete="current-password"
                      placeholder="Your 6-digit PIN"
                      required
                    />
                  </div>
                  <button type="submit" disabled={busy !== null} className="btn btn-gold w-full">
                    {busy === 'email' && <Spinner size={14} />}
                    Sign in
                  </button>
                </form>
                <div className="mt-3 flex items-center justify-between text-xs">
                  {mode === 'student' ? (
                    <Link href="/join" className="btn-text">
                      First time? Set up your account
                    </Link>
                  ) : (
                    <button type="button" onClick={() => setFacultySetup(true)} className="btn-text">
                      First time? Set up your PIN
                    </button>
                  )}
                  <button type="button" onClick={forgotPassword} className="btn-text">
                    Forgot PIN?
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {error && <Notice tone="error" className="mt-4">{error}</Notice>}
        {info && <Notice tone="info" className="mt-4">{info}</Notice>}
      </GoldBorder>

      <p className="relative mt-6 text-center text-[11px] text-white/35">Creative Media Industries Institute · Georgia State University</p>
    </div>
  );
}
