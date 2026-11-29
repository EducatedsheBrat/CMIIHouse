'use client';

import { BADGES_BY_ID } from '../../lib/constants';
import { rgba } from '../../lib/utils';

/** Renders earned badges (by catalog id) as colored chips. Unknown ids are skipped. */
export function BadgeChips({ ids, className }: { ids: string[]; className?: string }) {
  const badges = ids.map((id) => BADGES_BY_ID[id]).filter(Boolean);
  if (badges.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${className ?? ''}`}>
      {badges.map((b) => (
        <span
          key={b.id}
          title={b.description}
          className="chip text-[11px] font-heading font-semibold uppercase tracking-wider"
          style={{ borderColor: rgba(b.color, 0.5), background: rgba(b.color, 0.14), color: b.color }}
        >
          {b.label}
        </span>
      ))}
    </div>
  );
}
