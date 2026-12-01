import { HOUSES, isHouseId } from '../../lib/constants';
import type { RankedHouse } from '../../lib/types';
import { rgba } from '../../lib/utils';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';

/**
 * The three highest-scoring students across every house — a single overall feed, not per house.
 * Derived from each house's public top-3 list, so it needs no extra reads or permissions.
 *
 * BUILT BUT NOT YET ACTIVATED: the Leaderboard gates this behind SHOW_OVERALL_TOP (false).
 * Flip that flag to true to show it at the bottom of the board.
 */
export function OverallTopStudents({ houses }: { houses: RankedHouse[] }) {
  const top = houses
    .flatMap((h) => h.topStudents.map((s) => ({ ...s, houseId: h.id })))
    .sort((a, b) => b.points - a.points)
    .slice(0, 3);

  if (top.length === 0) return null;

  return (
    <section className="mx-auto mt-10 max-w-md">
      <OrnamentalDivider label="Top students" className="mb-3" />
      <ol className="space-y-2">
        {top.map((s, i) => {
          const color = isHouseId(s.houseId) ? HOUSES[s.houseId].color : '#D4A843';
          return (
            <li key={s.id} className="lq-card flex items-center gap-3 px-4 py-2.5" style={{ borderColor: rgba(color, 0.3) }}>
              <span className="w-5 shrink-0 font-display text-lg font-black" style={{ color }}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold text-white/90">{s.name}</span>
              {isHouseId(s.houseId) && (
                <span className="shrink-0 font-heading text-[11px] uppercase tracking-wider text-white/45">{HOUSES[s.houseId].name}</span>
              )}
              <span className="scoreboard shrink-0 text-white/85">{s.points}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
