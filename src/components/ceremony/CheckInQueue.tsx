'use client';

import type { AppUser } from '../../lib/types';
import { cn } from '../../lib/utils';
import { Avatar } from '../shared/Avatar';

/**
 * The live "who's here and still needs a house" list for the ceremony. Students appear as they
 * tap "I'm here" in the lobby; clicking one loads them onto the wheel; sorting drops them off.
 */
export function CheckInQueue({
  students,
  onSelect,
  currentId,
  disabled,
}: {
  students: AppUser[];
  onSelect: (student: AppUser) => void;
  currentId?: string | null;
  disabled?: boolean;
}) {
  return (
    <div className="lq-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-heading text-xs font-bold uppercase tracking-[0.16em] text-white/70">Checked in · to sort</h3>
        <span className="scoreboard text-sm text-emerald-300">{students.length}</span>
      </div>
      {students.length === 0 ? (
        <p className="text-xs leading-relaxed text-white/40">No one’s checked in yet. As students tap “I’m here” in the lobby, they’ll line up here.</p>
      ) : (
        <ul className="max-h-[360px] space-y-1 overflow-auto scroll-thin">
          {students.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelect(s)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50',
                  s.id === currentId && 'bg-gold/15 ring-1 ring-gold/40',
                )}
                title={`Sort ${s.displayName}`}
              >
                <Avatar name={s.displayName} houseId={null} size={30} photoURL={s.photoURL} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
