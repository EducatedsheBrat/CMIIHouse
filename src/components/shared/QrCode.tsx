'use client';

import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** Renders `value` as an inline SVG QR code. Dark navy on a white quiet zone for reliable scanning. */
export function QrCode({ value, size = 220, className }: { value: string; size?: number; className?: string }) {
  const { path, extent } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    const margin = 4;
    let d = '';
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.isDark(row, col)) d += `M${col + margin} ${row + margin}h1v1h-1z`;
      }
    }
    return { path: d, extent: count + margin * 2 };
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${extent} ${extent}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR code"
      className={className}
    >
      <rect width={extent} height={extent} fill="#ffffff" />
      <path d={path} fill="#0F1B2D" />
    </svg>
  );
}
