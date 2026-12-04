'use client';

import { useId } from 'react';
import type { HouseIconKind } from '../../lib/constants';

/**
 * Geometric house sigils drawn on a 48×48 grid. Rendered as an SVG <g> so they can
 * sit inside a shield, or standalone via <HouseIconSvg>.
 */
export function HouseIconGlyph({ kind, color = 'currentColor' }: { kind: HouseIconKind; color?: string; accent?: string }) {
  const maskId = `sigil-${useId().replace(/:/g, '')}`;
  const stroke = { stroke: color, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  switch (kind) {
    case 'sun': {
      // Lumina — a radiant sun representing illumination and knowledge.
      const rayAngles = [0, 45, 90, 135, 180, 225, 270, 315];
      const rays = rayAngles.map((deg) => {
        const r = (deg * Math.PI) / 180;
        const inner = deg % 90 === 0 ? 14 : 12;
        const outer = deg % 90 === 0 ? 21 : 17;
        return {
          x1: 24 + Math.cos(r) * inner,
          y1: 24 + Math.sin(r) * inner,
          x2: 24 + Math.cos(r) * outer,
          y2: 24 + Math.sin(r) * outer,
        };
      });
      return (
        <g>
          {/* Sun rays — cardinal rays longer, diagonals shorter */}
          {rays.map((ray, i) => (
            <line key={i} {...ray} {...stroke} strokeWidth={i % 2 === 0 ? 2.4 : 1.8} />
          ))}
          {/* Sun disc */}
          <circle cx="24" cy="24" r="9" {...stroke} fill={color} opacity={0.15} />
          {/* Inner core */}
          <circle cx="24" cy="24" r="4.5" fill={color} />
        </g>
      );
    }
    case 'diamond':
      // Doron — a faceted gem.
      return (
        <g>
          <path d="M14 12 H34 L43 22 L24 43 L5 22 Z" {...stroke} />
          <path d="M5 22 H43" {...stroke} strokeWidth={1.8} />
          <path d="M14 12 L19 22 L24 43 L29 22 L34 12" {...stroke} strokeWidth={1.8} />
          <path d="M19 22 L24 12 L29 22" {...stroke} strokeWidth={1.8} />
          <path d="M16.5 17 L19 22 L10 22 Z" fill={color} opacity={0.35} />
        </g>
      );
    case 'star':
      // Asé — the wind/breath swirl from public/houses/ase.png.
      return <ImageSigil href="/houses/ase.png?v=2" maskId={maskId} color={color} />;
    case 'triangle':
      // Kaizen — the brush-stroke ring from public/houses/kaizen.png.
      return <ImageSigil href="/houses/kaizen.png?v=2" maskId={maskId} color={color} />;
  }
}

export function HouseIconSvg({ kind, size = 24, color = 'currentColor', className }: { kind: HouseIconKind; size?: number; color?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden="true">
      <HouseIconGlyph kind={kind} color={color} />
    </svg>
  );
}

/**
 * A house sigil drawn from a white-on-transparent PNG. The PNG is used as a stencil (mask)
 * so the icon still takes `color` like the drawn sigils do.
 */
function ImageSigil({ href, maskId, color }: { href: string; maskId: string; color: string }) {
  return (
    <g>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
          <image href={href} x="3" y="3" width="42" height="42" preserveAspectRatio="xMidYMid meet" />
        </mask>
      </defs>
      <rect x="0" y="0" width="48" height="48" fill={color} mask={`url(#${maskId})`} />
    </g>
  );
}
