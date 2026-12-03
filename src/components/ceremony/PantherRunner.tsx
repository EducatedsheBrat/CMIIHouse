'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from 'react';
import { HOUSES, type HouseId } from '../../lib/constants';
import { bezierVelocityRatio, WHEEL_STOP_EASING, WHEEL_STOP_MS } from '../../lib/sorting';
import { cn, lighten, rgba } from '../../lib/utils';
import { Panther } from '../shared/Panther';

// One full gallop stride, extracted from the run video and pre-keyed to transparency with
// ffmpeg (lumakey). Flipbooking these gives the video's smoothness with real per-frame alpha —
// so there's no white box and no runtime filter for the browser to drop mid-run (Chrome drops
// `filter: url()` on a *playing* <video>, which is what caused the harsh white box before). The
// GSU-blue glow is a plain CSS drop-shadow on the <img>, which hugs the transparent silhouette.
const FRAME_COUNT = 13;
const FRAMES = Array.from(
  { length: FRAME_COUNT },
  (_, i) => `/panthers/run-frames/run-${String(i + 1).padStart(2, '0')}.png`,
);
// 24fps at full tilt; the stride stretches toward ~200→340ms/frame as the rate ramps to zero.
const BASE_FRAME_MS = 1000 / 24;
// At rest the panther holds on a gathered-leg frame — reads as a poised, ready stance.
const POSTER_FRAME = 4;

export interface PantherRunnerHandle {
  run: () => void;
  /** Slows the run along the wheel's deceleration curve, then freezes. */
  stop: () => void;
  reset: () => void;
}

type Mode = 'idle' | 'running' | 'slowing' | 'stopped';

/**
 * The black panther that runs while the wheel spins — a transparent-PNG flipbook whose frame
 * cadence is ramped down with the wheel so it slows and settles together, then crossfades to
 * the winning house pose.
 */
export const PantherRunner = forwardRef<PantherRunnerHandle, { reveal: HouseId | null; className?: string }>(function PantherRunner(
  { reveal, className },
  ref,
) {
  const track = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const frameRef = useRef(POSTER_FRAME);
  const accRef = useRef(0);
  const lastRef = useRef(0);
  const rateRef = useRef(0);
  const [frame, setFrame] = useState(POSTER_FRAME);
  const [mode, setMode] = useState<Mode>('idle');
  const [revealStanding, setRevealStanding] = useState(false);

  // Keep the dust/ground CSS animations in step with the flipbook's speed.
  const syncCssRate = (rate: number) => {
    track.current?.getAnimations({ subtree: true }).forEach((a) => {
      a.playbackRate = rate;
    });
  };

  const stopLoop = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
  };

  // Advance the stride by however much time has passed, scaled by the current rate, so a lower
  // rate simply means fewer frames per second (down to a crawl) — the same curve the wheel uses.
  const step = (now: number) => {
    const dt = lastRef.current ? now - lastRef.current : 0;
    lastRef.current = now;
    accRef.current += dt * rateRef.current;
    let next = frameRef.current;
    while (accRef.current >= BASE_FRAME_MS) {
      accRef.current -= BASE_FRAME_MS;
      next = (next + 1) % FRAME_COUNT;
    }
    if (next !== frameRef.current) {
      frameRef.current = next;
      setFrame(next);
    }
  };

  const loop = (now: number) => {
    step(now);
    raf.current = requestAnimationFrame(loop);
  };

  useEffect(() => () => stopLoop(), []);

  // Class changes mount the dust/ground animations; apply full rate once they exist.
  useEffect(() => {
    if (mode === 'running') requestAnimationFrame(() => syncCssRate(1));
  }, [mode]);

  // Reveal: show the roar for ~2s, then settle to the standing pose.
  useEffect(() => {
    if (!reveal) {
      setRevealStanding(false);
      return;
    }
    const t = setTimeout(() => setRevealStanding(true), 2000);
    return () => clearTimeout(t);
  }, [reveal]);

  useImperativeHandle(ref, () => ({
    run() {
      stopLoop();
      rateRef.current = 1;
      accRef.current = 0;
      lastRef.current = 0;
      setMode('running');
      raf.current = requestAnimationFrame(loop);
    },
    stop() {
      stopLoop();
      setMode('slowing');
      const [x1, y1, x2, y2] = WHEEL_STOP_EASING;
      const t0 = performance.now();
      lastRef.current = 0;
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / WHEEL_STOP_MS);
        const rate = bezierVelocityRatio(t, x1, y1, x2, y2);
        // Below ~2% speed the legs visibly stutter, so settle to a full stop.
        rateRef.current = rate < 0.02 ? 0 : rate;
        step(now);
        syncCssRate(rateRef.current);
        if (t < 1 && rate >= 0.02) raf.current = requestAnimationFrame(tick);
        else {
          rateRef.current = 0;
          setMode('stopped');
          raf.current = 0;
        }
      };
      raf.current = requestAnimationFrame(tick);
    },
    reset() {
      stopLoop();
      rateRef.current = 0;
      accRef.current = 0;
      frameRef.current = POSTER_FRAME;
      setFrame(POSTER_FRAME);
      setMode('idle');
    },
  }));

  const house = reveal ? HOUSES[reveal] : null;
  const moving = mode === 'running' || mode === 'slowing';

  return (
    <div
      ref={track}
      className={cn('lq-track', moving && 'is-running', house && 'is-revealed', !moving && 'is-paused', className)}
      style={house ? ({ '--win-color': house.color, '--win-light': lighten(house.color, 0.3), '--win-glow': rgba(house.color, 0.5) } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      <div className="lq-track__ground" />
      {[18, 30, 42].map((left, i) => (
        <span key={left} className="lq-track__dust" style={{ left: `${left}%`, animationDelay: `${i * -0.15}s` }} />
      ))}
      <div className="lq-track__runner">
        <div className="lq-track__runner-drift">
          {/* Pre-keyed transparent stride frame; the GSU-blue glow is a CSS drop-shadow on the img. */}
          <img className="lq-run-img" src={FRAMES[frame]} alt="" aria-hidden="true" draggable={false} />
        </div>
      </div>
      {/* Warm the whole stride into the cache so the first run doesn't stutter. */}
      <div className="lq-run-preload" aria-hidden="true">
        {FRAMES.map((src) => (
          <img key={src} src={src} alt="" />
        ))}
      </div>
      {house && (
        <div className="lq-track__house">
          <Panther house={house.id} pose={revealStanding ? 'standing' : 'roar'} glow />
        </div>
      )}
    </div>
  );
});
