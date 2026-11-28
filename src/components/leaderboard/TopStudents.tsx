import type { TopStudent } from '../../lib/types';
import { cn, formatPoints, lighten, rgba } from '../../lib/utils';

interface TopStudentsProps {
  students: TopStudent[];
  color: string;
  variant?: 'hall' | 'kiosk';
}

/** A house's three highest-scoring students: name and points, nothing else. */
export function TopStudents({ students, color, variant = 'hall' }: TopStudentsProps) {
  const kiosk = variant === 'kiosk';
  if (students.length === 0) return <div aria-hidden className={kiosk ? 'h-[1vh]' : 'h-1'} />;

  return (
    <ol
      aria-label="Top students"
      className={cn('mx-auto w-full rounded-lg border', kiosk ? 'mt-[1.2vh] max-w-[22vw] space-y-[0.5vh] px-[0.9vw] py-[1vh]' : 'mt-3 space-y-1 px-1.5 py-1.5 sm:px-3 sm:py-2')}
      style={{ borderColor: rgba(color, 0.35), background: rgba(color, 0.08) }}
    >
      {students.slice(0, 3).map((s, i) => (
        <li key={s.id} className={cn('flex items-baseline gap-1.5', kiosk ? 'gap-[0.5vw] text-[1.9vh] leading-tight' : 'text-[10px] leading-tight sm:text-xs')}>
          <span className="font-display font-bold" style={{ color: lighten(color, 0.3) }}>
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold text-white/90">{s.name}</span>
          <span className="scoreboard shrink-0 text-white/70">{formatPoints(s.points)}</span>
        </li>
      ))}
    </ol>
  );
}
