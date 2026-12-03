'use client';

import { useEffect, useRef } from 'react';
import type { CeremonyPhase } from './useSorting';

// Drop these three files into /public/sounds (mp3 or wav — update the extension here if wav).
const SPIN_SRC = '/sounds/wheel-spin.mp3';
const FANFARE_SRC = '/sounds/fanfare.mp3';
const ROAR_SRC = '/sounds/roar.mp3';

// Levels (0–1) and the cut point from fanfare → roar. Set ROAR_CUT_MS to a number to pin the
// cut to an exact moment; left at 0 it cuts at the fanfare's midpoint.
const SPIN_VOLUME = 0.7;
const FANFARE_VOLUME = 0.9;
const ROAR_VOLUME = 1;
const ROAR_CUT_MS = 0;
const ROAR_CUT_FALLBACK_MS = 1500;

/**
 * Plays the ceremony's sound cues off the sorting phase:
 *   spinning → loop the wheel-spin sound; it stops the moment the wheel lands (reveal).
 *   reveal   → play the fanfare, then cut to the roar partway through (the roar rings out).
 * Audio only starts after a user gesture (the Spin click), so it never autoplays on load.
 * Missing files are ignored, so wiring this before the files exist is harmless.
 */
export function useCeremonySound(phase: CeremonyPhase, enabled = true) {
  const spin = useRef<HTMLAudioElement | null>(null);
  const fanfare = useRef<HTMLAudioElement | null>(null);
  const roar = useRef<HTMLAudioElement | null>(null);
  const roarTimer = useRef(0);
  const prev = useRef<CeremonyPhase | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const make = (src: string, volume: number, loop = false) => {
      const a = new Audio(src);
      a.preload = 'auto';
      a.loop = loop;
      a.volume = volume;
      return a;
    };
    spin.current = make(SPIN_SRC, SPIN_VOLUME, true);
    fanfare.current = make(FANFARE_SRC, FANFARE_VOLUME);
    roar.current = make(ROAR_SRC, ROAR_VOLUME);
    return () => {
      window.clearTimeout(roarTimer.current);
      [spin, fanfare, roar].forEach((r) => {
        r.current?.pause();
        r.current = null;
      });
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const was = prev.current;
    prev.current = phase;
    if (was === phase) return;

    const play = (a: HTMLAudioElement | null) => {
      if (!a) return;
      try {
        a.currentTime = 0;
      } catch {
        /* not seekable yet */
      }
      void a.play().catch(() => undefined);
    };

    if (phase === 'spinning') {
      window.clearTimeout(roarTimer.current);
      fanfare.current?.pause();
      roar.current?.pause();
      play(spin.current);
    } else if (phase === 'reveal') {
      // The wheel has landed: cut the spin, sound the fanfare, then hand off to the roar.
      spin.current?.pause();
      const f = fanfare.current;
      play(f);
      const cut = ROAR_CUT_MS > 0 ? ROAR_CUT_MS : f && isFinite(f.duration) && f.duration > 0 ? (f.duration * 1000) / 2 : ROAR_CUT_FALLBACK_MS;
      window.clearTimeout(roarTimer.current);
      roarTimer.current = window.setTimeout(() => {
        fanfare.current?.pause();
        play(roar.current);
      }, cut);
    } else if (phase === 'idle') {
      // Back to resting: hush the spin and fanfare, but let any roar ring out on its own.
      window.clearTimeout(roarTimer.current);
      spin.current?.pause();
      fanfare.current?.pause();
    }
    // 'stopping': the wheel is still decelerating — keep the spin sound going until it lands.
  }, [phase, enabled]);
}
