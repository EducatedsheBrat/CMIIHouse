'use client';

import { useEffect, useRef } from 'react';
import { useNotifications } from '../../hooks/useNotifications';

/** A short two-note chime, synthesized so there's no audio asset to ship. Best-effort: a browser
 *  that blocks autoplay (no user interaction yet) simply stays silent. */
function playChime() {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    void ctx.resume?.();
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = now + i * 0.12;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.start(t);
      osc.stop(t + 0.37);
    });
    setTimeout(() => ctx.close().catch(() => undefined), 900);
  } catch {
    /* unsupported or blocked — stay silent */
  }
}

/** Mounted once: plays a chime when a new unread notification arrives (not on first load). */
export function NotificationSound() {
  const { items } = useNotifications();
  const known = useRef<Set<string> | null>(null);

  useEffect(() => {
    const ids = new Set(items.map((n) => n.id));
    if (known.current === null) {
      known.current = ids; // establish a baseline without chiming for existing notifications
      return;
    }
    const prev = known.current;
    const arrived = items.some((n) => !n.read && !prev.has(n.id));
    known.current = ids;
    if (arrived) playChime();
  }, [items]);

  return null;
}
