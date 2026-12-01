'use client';

import { CATEGORIES, JOURNEY_GROUPS, JOURNEY_GROUP_LABELS, type JourneyItem } from '../../lib/constants';
import { cn, lighten, rgba } from '../../lib/utils';

/** The Journey Map award items, grouped (Points / XP), as selectable chips on the Award screen. */
export function JourneyItemPicker({ items, value, onChange }: { items: JourneyItem[]; value: JourneyItem | null; onChange: (item: JourneyItem) => void }) {
  return (
    <div className="space-y-3">
      {JOURNEY_GROUPS.map((group) => {
        const list = items.filter((i) => i.group === group);
        if (list.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-2 font-heading text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">{JOURNEY_GROUP_LABELS[group]}</p>
            <div className="flex flex-wrap gap-2">
              {list.map((it) => {
                const color = CATEGORIES[it.category].color;
                const selected = value?.id === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange(it)}
                    className={cn('chip px-3 py-2 text-sm font-semibold transition active:scale-[0.97]', selected ? 'text-white' : 'text-white/75 hover:border-white/25')}
                    style={selected ? { borderColor: color, background: rgba(color, 0.2), boxShadow: `0 0 0 1px ${color}` } : { borderColor: 'rgba(255,255,255,0.12)' }}
                  >
                    {it.label}
                    <span className="ml-1.5 font-heading text-[11px] font-bold tracking-wide" style={{ color: selected ? lighten(color, 0.4) : rgba(color, 0.85) }}>
                      {it.rate}/{it.unit}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
