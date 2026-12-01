'use client';

import { useState, useSyncExternalStore } from 'react';
import '../../styles/ceremony.css';
import { useAuth } from '../../hooks/useAuth';
import { isHouseId, type HouseId } from '../../lib/constants';
import { HouseReveal } from '../ceremony/HouseReveal';
import { Panther } from '../shared/Panther';

const seenKey = (id: string, houseId: HouseId) => `house-reveal:${id}:${houseId}`;

function hasSeen(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/**
 * Plays once for a newly sorted student: their house, panther and color, before the dashboard.
 * It covers whichever page they're on, so a student watching the ceremony live is told the moment
 * their name is called. "Seen" lives in this browser only — a new device simply shows it again.
 */
export function HouseRevealOverlay() {
  const { profile } = useAuth();
  const houseId = profile?.sorted && isHouseId(profile.houseId) ? profile.houseId : null;
  const key = profile && houseId ? seenKey(profile.id, houseId) : null;
  const [dismissed, setDismissed] = useState<string | null>(null);
  // localStorage doesn't exist during prerender, so the server snapshot says "already seen" and the client corrects it.
  const seen = useSyncExternalStore(
    () => () => undefined,
    () => (key ? hasSeen(key) : true),
    () => true,
  );

  if (!profile || !houseId || !key || seen || dismissed === key) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(key, '1');
    } catch {
      /* private mode — the overlay just won't remember */
    }
    setDismissed(key);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-royal-night/95 animate-fade-in" onClick={dismiss}>
      <div className="relative h-[60vh] w-full max-w-xl">
        <HouseReveal houseId={houseId} studentName={profile.displayName.split(' ')[0]} onDismiss={dismiss} />
      </div>
      <Panther house={houseId} glow className="pointer-events-none w-56 animate-fade-up" />
      <button type="button" onClick={dismiss} className="btn btn-gold mt-6 px-10">
        Enter your house
      </button>
    </div>
  );
}
