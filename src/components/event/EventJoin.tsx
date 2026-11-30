'use client';

import { useState } from 'react';
import { Crest } from '../shared/Crest';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { QrCode } from '../shared/QrCode';

/** A full-page, projector-friendly invitation + Join QR. Lives on its own route (no app chrome). */
export function EventJoin() {
  // Client-only route, so reading the origin here is safe.
  const [url] = useState(() => (typeof window === 'undefined' ? '' : `${window.location.origin}/join`));

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-10 text-center">
      <div className="pointer-events-none absolute left-1/2 top-[14%] h-[560px] w-[560px] -translate-x-1/2 rounded-full bg-royal-panel/60 blur-3xl" />

      <div className="relative flex flex-col items-center">
        <Crest size={92} className="drop-shadow-[0_0_28px_rgba(212,168,67,0.4)]" />
        <h1 className="mt-5 font-display text-4xl font-black leading-tight text-gold-gradient sm:text-6xl">Join the House</h1>
        <p className="mt-3 max-w-md font-heading text-xs font-semibold uppercase tracking-[0.24em] text-white/65 sm:text-sm">
          Participate in the House Sorting Ceremony
        </p>

        <OrnamentalDivider className="my-7 w-full max-w-sm" />

        <div className="rounded-2xl bg-white p-4 shadow-2xl sm:p-5">
          {url ? (
            <QrCode value={url} size={360} className="h-auto w-[68vmin] max-w-[360px]" />
          ) : (
            <div className="h-[68vmin] max-h-[360px] w-[68vmin] max-w-[360px]" />
          )}
        </div>

        <p className="mt-6 font-display text-2xl font-bold text-white sm:text-3xl">Scan to sign up</p>
        <p className="mt-1.5 max-w-xs text-sm text-white/60">Set up your account with your Panther ID and a 6-digit PIN.</p>
        <code className="mt-5 rounded bg-royal/60 px-3 py-1 text-sm text-white/60">{url || '…'}</code>
      </div>

      <p className="relative mt-10 text-center text-[11px] text-white/35">Creative Media Industries Institute · Georgia State University</p>
    </div>
  );
}
