'use client';

import { cn } from '../../lib/utils';
import { Avatar } from '../shared/Avatar';

type QueueStudent = { id: string; displayName: string; photoURL?: string | null };

/**
 * Broadcast rail: the checked-in students still waiting for a house, in arrival order — the
 * read-only twin of the operator's "Checked in · to sort" list. The one on deck is flagged
 * "Up next". It fills the cast's right side, opposite House Balance.
 */
export function CeremonyQueueRail({ students, currentId }: { students: QueueStudent[]; currentId?: string | null }) {
  return (
    <section className="lq-card flex h-full flex-col p-3" aria-label="Checked in, waiting to sort">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-gold-light">Checked in · to sort</h2>
        <span className="scoreboard text-lg text-emerald-300">{students.length}</span>
      </div>
      {students.length === 0 ? (
        <p className="px-1 text-sm leading-relaxed text-white/40">Students appear here as they check in.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 scroll-thin">
          {students.map((s) => {
            const onDeck = s.id === currentId;
            return (
              <li
                key={s.id}
                className={cn(
                  'flex items-center gap-3 rounded-lg border px-2.5 py-2 transition',
                  onDeck ? 'border-gold/50 bg-gold/10' : 'border-white/10',
                )}
              >
                <Avatar name={s.displayName} houseId={null} size={34} photoURL={s.photoURL ?? undefined} />
                <span className="min-w-0 flex-1 truncate font-heading text-base font-semibold">{s.displayName}</span>
                {onDeck && (
                  <span className="shrink-0 chip border-gold/40 text-[9px] font-heading uppercase tracking-wider text-gold/90">Up next</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
