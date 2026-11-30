'use client';

import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { HOUSES, HOUSE_IDS, type HouseId } from '../../lib/constants';
import { setMyCheckIn } from '../../lib/profileActions';
import { lighten, rgba } from '../../lib/utils';
import { Crest } from '../shared/Crest';
import { GoldBorder } from '../shared/GoldBorder';
import { NavIcon } from '../layout/NavIcons';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { SHIELD_PATH } from '../shared/Shield';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

/** A house-colored shield with the house hidden behind a "?". Deliberately reveals no names. */
function MysteryShield({ houseId, size = 72 }: { houseId: HouseId; size?: number }) {
  const color = HOUSES[houseId].color;
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" role="img" aria-label="A house yet to be revealed" style={{ filter: `drop-shadow(0 0 12px ${rgba(color, 0.4)})` }}>
      <path d={SHIELD_PATH} fill={rgba(color, 0.22)} stroke={lighten(color, 0.1)} strokeWidth="4" />
      <path d={SHIELD_PATH} fill="none" stroke="#D4A843" strokeWidth="1.5" transform="translate(50 60) scale(0.88) translate(-50 -60)" opacity="0.6" />
      <text x="50" y="76" textAnchor="middle" style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }} fontSize="52" fontWeight="700" fill={lighten(color, 0.35)}>?</text>
    </svg>
  );
}

/**
 * Where an unsorted student waits. Nothing else in the app is reachable from here — no
 * leaderboard, no roster — so the houses stay a surprise until the Sorting Ceremony.
 */
export function Lobby() {
  const { profile, signOut } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const firstName = profile.displayName.split(' ')[0];

  const checkIn = async () => {
    setBusy(true);
    try {
      await setMyCheckIn(profile.id, true);
      toast('You’re checked in. Welcome!', 'success');
    } catch {
      toast('Couldn’t check you in — please find a staff member.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute left-1/2 top-[20%] h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-royal-panel/60 blur-3xl" />

      <GoldBorder className="relative w-full max-w-md px-6 pb-8 pt-8 text-center animate-fade-up">
        <div className="flex flex-col items-center">
          <Crest size={72} className="drop-shadow-[0_0_24px_rgba(212,168,67,0.35)]" />
          <h1 className="mt-3 font-display text-[26px] font-black leading-tight text-gold-gradient">CMII Den Points</h1>
          <p className="mt-1 font-heading text-[11px] uppercase tracking-[0.28em] text-white/55">The CMII House System</p>
        </div>

        <OrnamentalDivider className="my-6" />

        <p className="eyebrow">Welcome</p>
        <p className="mt-1 font-display text-3xl font-black text-white">{profile.displayName}</p>
        <p className="mx-auto mt-4 max-w-xs text-[15px] leading-relaxed text-white/70">
          Welcome to the Den. Your house will be revealed at the Sorting Ceremony.
        </p>

        {profile.checkedIn ? (
          <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-300">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 6 L9 17 L4 12" />
            </svg>
            You’re checked in — welcome!
          </div>
        ) : (
          <button type="button" onClick={checkIn} disabled={busy} className="btn btn-gold mx-auto mt-6 px-8 py-3 text-base">
            {busy && <Spinner size={16} />}
            I’m here — check me in
          </button>
        )}

        <div className="mt-7 flex justify-center gap-3 sm:gap-4">
          {HOUSE_IDS.map((id) => (
            <MysteryShield key={id} houseId={id} size={56} />
          ))}
        </div>
        <p className="mt-6 text-xs text-white/40">Hang tight, {firstName}. This page updates on its own the moment you’re sorted.</p>
      </GoldBorder>

      <button type="button" onClick={signOut} className="btn-text relative mt-6">
        <NavIcon name="signout" size={16} /> Sign out
      </button>
    </div>
  );
}
