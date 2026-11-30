'use client';

import { useId, useMemo, type CSSProperties } from 'react';
import * as panthers from '../../assets/panthers';
import { HOUSES, isHouseId, type HouseId } from '../../lib/constants';
import { cn, rgba } from '../../lib/utils';

const runSpriteSvg = panthers.runSprite;

// Each house shows the painted black-panther photo whose pose matches its signature stance
// (see HOUSES[].pantherPose). Files live in /public/panthers.
const POSE: Record<HouseId | 'neutral', string> = {
  neutral: 'standing',
  lumina: 'standing', // head raised, looking ahead
  doron: 'seated', // poised, offering
  ase: 'roar', // roaring mid-leap
  kaizen: 'run-1', // in stride, running forward
};

/** Gives each inlined copy its own gradient ids so several panthers can share a page. */
function scopeIds(svg: string, uid: string) {
  return svg.replace(/lqpid-/g, `lqpid-${uid}-`);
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
        filter: glow ? `drop-shadow(0 0 ${size ? Math.max(6, size / 14) : 14}px ${rgba(color, 0.5)})` : undefined,
        ...style,
      }}
      aria-hidden={decorative || undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/panthers/panther-${pose ?? POSE[key]}.png`} alt="" draggable={false} />
    </span>
  );
}

/** The neutral panther with its CSS-driven run cycle (used by the sorting ceremony). */
export function RunningPantherSvg({ className }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const html = useMemo(() => scopeIds(runSpriteSvg, uid), [uid]);
  return <span className={cn('lq-panther-wrap', className)} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}
