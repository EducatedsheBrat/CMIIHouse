'use client';

import { useEffect, useRef } from 'react';
import { useNotifications } from '../../hooks/useNotifications';

/** A short panther roar, synthesized so there's no audio asset to ship: brown-noise body + a low
 *  growling oscillator, shaped by a sweeping low-pass "mouth" and a swelling envelope. Best-effort:
 *  a browser that blocks autoplay (no user interaction yet) simply stays silent. */
function playRoar() {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    void ctx.resume?.();
    const now = ctx.currentTime;
    const dur = 1.05;

    // Master envelope: quick swell, short sustain, decay — the shape of a roar.
    const master = ctx.createGain();
    master.connect(ctx.destination);
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.45, now + 0.16);
    master.gain.setValueAtTime(0.45, now + 0.5);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // A low-pass that opens then closes, like a mouth — gives the roar its "aah" shape.
    const mouth = ctx.createBiquadFilter();
    mouth.type = 'lowpass';
    mouth.Q.value = 6;
    mouth.frequency.setValueAtTime(260, now);
    mouth.frequency.exponentialRampToValueAtTime(1500, now + 0.28);
    mouth.frequency.exponentialRampToValueAtTime(190, now + dur);
    mouth.connect(master);

    // Brown-noise body (integrated white noise) — the breathy texture of the roar.
    const size = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < size; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.connect(mouth);
    noise.start(now);
    noise.stop(now + dur);

    // Low growling oscillator: a downward pitch sweep with a fast wobble for menace.
    const growl = ctx.createOscillator();
    growl.type = 'sawtooth';
    growl.frequency.setValueAtTime(150, now);
    growl.frequency.exponentialRampToValueAtTime(68, now + dur);
    const growlGain = ctx.createGain();
    growlGain.gain.value = 0.5;
    growl.connect(growlGain);
    growlGain.connect(mouth);

    const wobble = ctx.createOscillator();
    wobble.frequency.value = 24;
    const wobbleGain = ctx.createGain();
    wobbleGain.gain.value = 18;
    wobble.connect(wobbleGain);
    wobbleGain.connect(growl.frequency);

    growl.start(now);
    growl.stop(now + dur);
    wobble.start(now);
    wobble.stop(now + dur);

    setTimeout(() => ctx.close().catch(() => undefined), (dur + 0.2) * 1000);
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
    if (arrived) playRoar();
  }, [items]);

  return null;
}
