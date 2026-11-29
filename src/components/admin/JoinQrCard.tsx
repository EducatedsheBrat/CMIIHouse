'use client';

import { useState } from 'react';
import { QrCode } from '../shared/QrCode';
import { useToast } from '../shared/Toast';
import { AdminSection } from './AdminSection';

/** Shows the QR code students scan to reach the account-setup page, plus a big projectable view. */
export function JoinQrCard() {
  const toast = useToast();
  // Client-only (behind the admin gate, which renders after hydration), so reading the origin here is safe.
  const [url] = useState(() => (typeof window === 'undefined' ? '' : `${window.location.origin}/join`));
  const [present, setPresent] = useState(false);

  const copy = () => {
    if (!url) return;
    navigator.clipboard?.writeText(url).then(
      () => toast('Join link copied.', 'success'),
      () => toast('Couldn’t copy — select the link and copy it manually.', 'error'),
    );
  };

  return (
    <AdminSection title="Join QR code" description="Students scan this at the ceremony to set up their account with their Panther ID and a PIN.">
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-xl bg-white p-3 shadow-lg">{url ? <QrCode value={url} size={196} /> : <div className="h-[196px] w-[196px]" />}</div>
        <code className="max-w-full truncate rounded bg-royal/60 px-2 py-1 text-xs text-white/70">{url || '…'}</code>
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={copy} disabled={!url}>
            Copy link
          </button>
          <button type="button" className="btn btn-gold btn-sm" onClick={() => setPresent(true)} disabled={!url}>
            Present
          </button>
        </div>
      </div>

      {present && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-royal-night/95 p-6 animate-fade-in"
          onClick={() => setPresent(false)}
          role="dialog"
          aria-modal="true"
        >
          <h2 className="font-display text-3xl font-black text-gold-gradient sm:text-5xl">Join the House</h2>
          <p className="font-heading text-sm uppercase tracking-[0.24em] text-white/60">Scan to set up your account</p>
          <div className="rounded-2xl bg-white p-5 shadow-2xl">
            <QrCode value={url} size={Math.min(440, typeof window !== 'undefined' ? window.innerWidth - 80 : 440)} />
          </div>
          <code className="text-sm text-white/70">{url}</code>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPresent(false)}>
            Close
          </button>
        </div>
      )}
    </AdminSection>
  );
}
