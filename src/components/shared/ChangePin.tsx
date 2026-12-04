'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../hooks/useAuth';
import { Notice, Spinner } from './States';
import { useToast } from './Toast';

/** Turns a Firebase re-auth / update error into something a signed-in user can act on. */
function changePinError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Your current PIN isn’t right. Try again, or sign out and use “Forgot PIN?”.';
    case 'auth/weak-password':
      return 'Your new PIN must be exactly 6 digits.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and back in, then change your PIN.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return (err as Error)?.message || 'Something went wrong changing your PIN.';
  }
}

const sixDigits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

function Dialog({ onClose }: { onClose: () => void }) {
  const { changePin } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const nextOk = /^\d{6}$/.test(next);
  const valid = current.length === 6 && nextOk && next === confirm && next !== current;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await changePin(current, next);
      toast('Your PIN has been changed.', 'success');
      onClose();
    } catch (err) {
      setError(changePinError(err));
      setBusy(false);
    }
  };

  return createPortal(
    // Portaled to <body>: the header uses backdrop-blur, which would otherwise trap this
    // "fixed" overlay inside the header box and push the dialog off the top of the screen.
    // Top-anchored with generous room (clears the notch + status bar), and the overlay
    // itself scrolls so nothing is ever cut off when the phone keyboard is up.
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-royal-night/80 px-4 pb-8 backdrop-blur-sm animate-fade-in"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 5rem)' }}
      onClick={() => !busy && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="change-pin-title" className="parchment w-full max-w-md p-6 animate-pop-in" onClick={(e) => e.stopPropagation()}>
        <h2 id="change-pin-title" className="font-display text-xl font-bold text-parchment-ink">
          Change your PIN
        </h2>
        <div className="my-3 h-px bg-gradient-to-r from-transparent via-gold-dark/60 to-transparent" />
        <p className="text-sm leading-relaxed text-parchment-ink/75">Enter your current 6-digit PIN, then choose a new one.</p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <div>
            <label className="label text-parchment-ink/70" htmlFor="pin-current">Current PIN</label>
            <input
              id="pin-current"
              type="password"
              className="input tracking-[0.5em]"
              value={current}
              onChange={(e) => setCurrent(sixDigits(e.target.value))}
              placeholder="● ● ● ● ● ●"
              inputMode="numeric"
              autoComplete="current-password"
              autoFocus
              required
            />
          </div>
          <div>
            <label className="label text-parchment-ink/70" htmlFor="pin-new">New PIN</label>
            <input
              id="pin-new"
              type="password"
              className="input tracking-[0.5em]"
              value={next}
              onChange={(e) => setNext(sixDigits(e.target.value))}
              placeholder="● ● ● ● ● ●"
              inputMode="numeric"
              autoComplete="new-password"
              required
            />
            {next.length > 0 && !nextOk && <p className="mt-1 text-xs text-amber-700">Your PIN must be exactly 6 digits.</p>}
            {nextOk && next === current && <p className="mt-1 text-xs text-amber-700">Choose a PIN different from your current one.</p>}
          </div>
          <div>
            <label className="label text-parchment-ink/70" htmlFor="pin-confirm">Confirm new PIN</label>
            <input
              id="pin-confirm"
              type="password"
              className="input tracking-[0.5em]"
              value={confirm}
              onChange={(e) => setConfirm(sixDigits(e.target.value))}
              placeholder="● ● ● ● ● ●"
              inputMode="numeric"
              autoComplete="new-password"
              required
            />
            {confirm.length > 0 && next !== confirm && <p className="mt-1 text-xs text-amber-700">The PINs don’t match.</p>}
          </div>

          {error && <Notice tone="error">{error}</Notice>}

          <div className="flex justify-end gap-3 pt-1">
            <button type="button" className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink/60 hover:text-parchment-ink" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-color" style={{ ['--btn' as string]: '#1A2940', color: '#fff' }} disabled={!valid || busy}>
              {busy && <Spinner size={14} className="border-white/30 border-t-white" />}
              Change PIN
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export const KeyIcon = ({ size = 17 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="M10.7 12.3 21 2m-4 4 2 2m-5 1 2 2" />
  </svg>
);

/** Controlled dialog, for callers that own the open state (e.g. a dropdown that must close first). */
export function ChangePinDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Dialog onClose={onClose} /> : null;
}

/**
 * Self-contained "Change PIN" control: its own trigger + dialog.
 * - variant="menu": a full-width row (for the account dropdown).
 * - variant="icon": a compact icon button (for the desktop sidebar card).
 */
export function ChangePin({ variant = 'menu', onOpen }: { variant?: 'menu' | 'icon'; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);

  const trigger =
    variant === 'icon' ? (
      <button
        type="button"
        onClick={() => { onOpen?.(); setOpen(true); }}
        className="shrink-0 rounded-md p-1.5 text-white/40 transition hover:bg-white/5 hover:text-gold-light"
        title="Change PIN"
        aria-label="Change PIN"
      >
        <KeyIcon size={18} />
      </button>
    ) : (
      <button
        type="button"
        onClick={() => { onOpen?.(); setOpen(true); }}
        className="flex w-full items-center gap-2 py-1.5 text-sm text-white/70 hover:text-gold-light"
      >
        <KeyIcon /> Change PIN
      </button>
    );

  return (
    <>
      {trigger}
      {open && <Dialog onClose={() => setOpen(false)} />}
    </>
  );
}
