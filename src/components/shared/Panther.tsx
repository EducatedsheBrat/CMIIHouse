'use client';

import { type CSSProperties } from 'react';
import { HOUSES, isHouseId, type HouseId } from '../../lib/constants';
import { cn, lighten, rgba } from '../../lib/utils';

// Each house shows the painted black-panther photo whose pose matches its signature stance
// (see HOUSES[].pantherPose). Files live in /public/panthers.
const POSE: Record<HouseId | 'neutral', string> = {
  neutral: 'standing',
  lumina: 'standing', // head raised, looking ahead
  doron: 'seated', // poised, offering
  ase: 'roar', // roaring mid-leap
  kaizen: 'run-1', // in stride, running forward
};

/** A house-color halo that compensates for darker colors (Doron blue, Asé purple) reading weakly
 *  against the dark UI: the dimmer the color, the brighter and stronger its glow. Bright houses
 *  (Lumina gold, Kaizen green) are left essentially as-is. */
function glowFilter(color: string, size?: number): string {
  const h = color.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255; // Lumina .665, Kaizen .567, Doron .516, Asé .501
  const boost = Math.max(0, 0.56 - brightness); // 0 for the bright houses, up to ~.06 for the dim ones
  const glowColor = lighten(color, 0.12 + boost * 4); // lift dim colors toward light so the halo reads
  const base = size ? Math.max(6, size / 14) : 14;
  const inner = `drop-shadow(0 0 ${base.toFixed(1)}px ${rgba(glowColor, Math.min(0.85, 0.5 + boost * 5))})`;
  // A second, wider halo only for the dim houses.
  const outerOp = Math.min(0.6, boost * 7);
  const outer = outerOp > 0.02 ? ` drop-shadow(0 0 ${(base * 2).toFixed(1)}px ${rgba(glowColor, outerOp)})` : '';
  return inner + outer;
}

interface PantherProps {
  /** A house for its signature pose (and glow color), or null/undefined for the neutral panther. */
  house?: HouseId | string | null;
  /** Override the pose asset (filename stem after "panther-"), e.g. "seated-ledge". */
  pose?: string;
  /** Rendered width in px. Omit to fill the container. */
  size?: number;
  glow?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Decorative panthers are hidden from screen readers. */
  decorative?: boolean;
}

/** A house panther mascot — the painted black panther in the house's signature pose. */
export function Panther({ house, pose, size, glow = false, className, style, decorative = true }: PantherProps) {
  const key = isHouseId(house) ? house : 'neutral';
  const color = key === 'neutral' ? '#8E97AA' : HOUSES[key].color;

  return (
    <span
      className={cn('lq-panther-wrap', className)}
      style={{
        width: size,
        filter: glow ? glowFilter(color, size) : undefined,
        ...style,
      }}
      aria-hidden={decorative || undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/panthers/panther-${pose ?? POSE[key]}.png`} alt="" draggable={false} />
    </span>
  );
}

/** The running panther for the sorting ceremony: a 3-frame flipbook of the painted run art.
 *  The CSS step-animation (lq-run-cycle) is what the ceremony's deceleration slows via the
 *  Web Animations API, so it ramps to a stop in lockstep with the wheel. */
export function RunningPantherSvg({ className }: { className?: string }) {
  return (
    <span className={cn('lq-run', className)} aria-hidden="true">
      <span className="lq-run__strip">
        {/* Registered frames (feet aligned to a common baseline) so the gallop cycles in place. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/panthers/panther-run-1s.png" alt="" draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/panthers/panther-run-2s.png" alt="" draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/panthers/panther-run-3s.png" alt="" draggable={false} />
      </span>
    </span>
  );
}
