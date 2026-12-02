'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { homeForRole, useAuth } from '../../hooks/useAuth';
import { useActiveSeason } from '../../hooks/useSeason';
import { isGsuEmail, isValidEmail } from '../../lib/utils';
import { Crest } from '../shared/Crest';
import { GoldBorder } from '../shared/GoldBorder';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { FullScreenLoader, Notice, Spinner } from '../shared/States';

/** Turns the raw error from claimAccount into something a student can act on. */
function joinErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'permission-denied':
      return 'That Panther ID doesn’t match this email — or this account is already set up. Double-check your Panther ID, or if you’ve joined before, sign in instead.';
    case 'not-found':
      return 'We couldn’t find that email on the roster. Check for typos and use the exact GSU email you were given, or ask your instructor.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'An account for this email already exists. If it’s yours, sign in with your PIN; if you forgot it, use “Forgot PIN?” on the sign-in page.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return (err as Error)?.message || 'Something went wrong setting up your account.';
  }
}

export function JoinScreen() {
  const { status, role, claimAccount, registerStudent } = useAuth();
  const { season: activeSeason } = useActiveSeason();
  const router = useRouter();
  const [mode, setMode] = useState<'claim' | 'new'>('claim');
  const [kind, setKind] = useState<'student' | 'staff'>('student');
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pantherId, setPantherId] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Once claimed, useAuth flips to ready — send them to their home (the lobby until they're sorted).
  useEffect(() => {
    if (status === 'ready') router.replace(homeForRole(role));
  }, [status, role, router]);

  if (status === 'ready') return <FullScreenLoader />;

  const pinOk = /^\d{6}$/.test(pin);
  const valid = isValidEmail(email) && pantherId.trim().length > 0 && pinOk && pin === confirmPin;
  const validNew = name.trim().length > 0 && isGsuEmail(email) && pinOk && pin === confirmPin && (kind === 'staff' || !!activeSeason);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await claimAccount(email, pin, pantherId);
      // The effect above redirects once the profile loads as claimed.
    } catch (err) {
      setError(joinErrorMessage(err));
      setBusy(false);
    }
  };

  const submitNew = async (e: FormEvent) => {
    e.preventDefault();
    if (!validNew || busy || (kind === 'student' && !activeSeason)) return;
    setBusy(true);
    setError(null);
    try {
      await registerStudent(email, pin, name, activeSeason?.id ?? '', kind === 'staff');
      // Students: the redirect effect fires once the new profile loads.
      // Staff: they're signed back out pending approval — show a confirmation instead.
      if (kind === 'staff') {
        setSubmitted(true);
        setBusy(false);
      }
    } catch (err) {
      setError(joinErrorMessage(err));
      setBusy(false);
    }
  };

  const switchMode = (m: 'claim' | 'new') => {
    setMode(m);
    setError(null);
    setSubmitted(false);
  };

  const switchKind = (k: 'student' | 'staff') => {
    setKind(k);
    setError(null);
    setSubmitted(false);
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute left-1/2 top-[18%] h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-royal-panel/60 blur-3xl" />

      <GoldBorder className="relative w-full max-w-sm px-6 pb-7 pt-8 animate-fade-up">
        <div className="flex flex-col items-center text-center">
          <Crest size={84} className="drop-shadow-[0_0_24px_rgba(212,168,67,0.35)]" />
          <h1 className="mt-4 font-display text-[26px] font-black leading-tight text-gold-gradient">Join the House</h1>
          <p className="mt-1 font-heading text-[11px] uppercase tracking-[0.24em] text-white/55">Set up your account</p>
        </div>

        <OrnamentalDivider className="my-6" />

        {/* Two doors: claim a roster entry an admin pre-loaded, or (ceremony backup) create a brand-new account. */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/20 p-1">
          {([['claim', 'I’m on the roster'], ['new', 'Create account']] as const).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`rounded-lg px-3 py-2 font-heading text-[11px] font-bold uppercase tracking-[0.14em] transition ${
                mode === m ? 'bg-gold text-black/80 shadow' : 'text-white/50 hover:text-white/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'claim' ? (
          <>
            <p className="mb-4 text-center text-xs leading-relaxed text-white/55">
              Confirm it’s you with your GSU email and Panther ID, then choose a 6-digit PIN. You’ll sign in with your email and PIN from now on.
            </p>

            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="label" htmlFor="join-email">GSU email</label>
                <input id="join-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@student.gsu.edu" autoComplete="email" required />
              </div>
              <div>
                <label className="label" htmlFor="join-panther">Panther ID</label>
                <input
                  id="join-panther"
                  className="input tabular-nums"
                  value={pantherId}
                  onChange={(e) => setPantherId(e.target.value)}
                  placeholder="e.g. 002XXXXXX"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="join-pin">Create a 6-digit PIN</label>
                <input
                  id="join-pin"
                  type="password"
                  className="input tracking-[0.5em]"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="● ● ● ● ● ●"
                  inputMode="numeric"
                  autoComplete="new-password"
                  required
                />
                {pin.length > 0 && !pinOk && <p className="mt-1 text-xs text-amber-300">Your PIN must be exactly 6 digits.</p>}
              </div>
              <div>
                <label className="label" htmlFor="join-confirm">Confirm PIN</label>
                <input
                  id="join-confirm"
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
              <button type="submit" disabled={!valid || busy} className="btn btn-gold w-full">
                {busy && <Spinner size={14} />}
                Create my account
              </button>
            </form>
          </>
        ) : (
          <>
            {/* Student vs Faculty/Staff. Faculty come in powerless until an organizer approves them. */}
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/20 p-1">
              {([['student', 'Student'], ['staff', 'Faculty / Staff']] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => switchKind(k)}
                  className={`rounded-lg px-3 py-2 font-heading text-[11px] font-bold uppercase tracking-[0.14em] transition ${
                    kind === k ? 'bg-gold text-black/80 shadow' : 'text-white/50 hover:text-white/80'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {submitted ? (
              <Notice tone="info">
                Thanks, {name.trim().split(/\s+/)[0] || 'there'}! Your staff request has been sent. An organizer will approve it, then you can sign in with your email and PIN.
              </Notice>
            ) : (
              <>
                <p className="mb-4 text-center text-xs leading-relaxed text-white/55">
                  {kind === 'student'
                    ? 'New to CMII House? Create your account with your GSU email and a 6-digit PIN. You’ll join the ceremony waiting list, then be sorted into a house.'
                    : 'Faculty or staff? Create your account with your GSU email and a 6-digit PIN. An organizer approves staff access before you can sign in.'}
                </p>

                {kind === 'student' && !activeSeason ? (
                  <Notice tone="info">The season hasn’t opened yet. Check with an organizer before creating your account.</Notice>
                ) : (
                  <form onSubmit={submitNew} className="space-y-3">
                    <div>
                      <label className="label" htmlFor="new-name">Full name</label>
                      <input id="new-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" required />
                    </div>
                    <div>
                      <label className="label" htmlFor="new-email">GSU email</label>
                      <input id="new-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={kind === 'staff' ? 'name@gsu.edu' : 'name@student.gsu.edu'} autoComplete="email" required />
                      {email.length > 0 && !isGsuEmail(email) && <p className="mt-1 text-xs text-amber-300">Use your GSU email (…@student.gsu.edu or …@gsu.edu).</p>}
                    </div>
                    <div>
                      <label className="label" htmlFor="new-pin">Create a 6-digit PIN</label>
                      <input
                        id="new-pin"
                        type="password"
                        className="input tracking-[0.5em]"
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="● ● ● ● ● ●"
                        inputMode="numeric"
                        autoComplete="new-password"
                        required
                      />
                      {pin.length > 0 && !pinOk && <p className="mt-1 text-xs text-amber-300">Your PIN must be exactly 6 digits.</p>}
                    </div>
                    <div>
                      <label className="label" htmlFor="new-confirm">Confirm PIN</label>
                      <input
                        id="new-confirm"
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
                    <button type="submit" disabled={!validNew || busy} className="btn btn-gold w-full">
                      {busy && <Spinner size={14} />}
                      {kind === 'staff' ? 'Request staff access' : 'Create my account'}
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}

        {error && <Notice tone="error" className="mt-4">{error}</Notice>}

        <p className="mt-4 text-center text-xs text-white/45">
          Already set up?{' '}
          <Link href="/login" className="btn-text align-baseline">
            Sign in
          </Link>
        </p>
      </GoldBorder>

      <p className="relative mt-6 text-center text-[11px] text-white/35">Creative Media Industries Institute · Georgia State University</p>
    </div>
  );
}
