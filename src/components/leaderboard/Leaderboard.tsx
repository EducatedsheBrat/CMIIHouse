'use client';

import Link from 'next/link';
import { useHouses } from '../../hooks/useHouses';
import { useFlip } from '../../hooks/useFlip';
import { useSeasonById } from '../../hooks/useSeason';
import { HOUSES } from '../../lib/constants';
import type { RankedHouse } from '../../lib/types';
import { cn, seasonLabel } from '../../lib/utils';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { Panther } from '../shared/Panther';
import { EmptyState, Notice } from '../shared/States';
import { Trophy } from '../shared/Trophy';
import { NavIcon } from '../layout/NavIcons';
import { HouseBanner } from './HouseBanner';
import { OverallTopStudents } from './OverallTopStudents';

// Overall top-3 students feed at the bottom of the board. Built, NOT yet activated — flip to true to show it.
const SHOW_OVERALL_TOP = false;

export function LiveIndicator({ live, className }: { live: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-heading text-[10px] font-bold uppercase tracking-[0.25em]', live ? 'text-emerald-300' : 'text-white/45', className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', live ? 'animate-live-dot bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]' : 'bg-white/40')} />
      {live ? 'Live' : 'Offline'}
    </span>
  );
}

/** The four banners hanging from a gilded rod. */
export function BannerHall({ houses, live, variant = 'hall' }: { houses: RankedHouse[]; live: boolean; variant?: 'hall' | 'kiosk' }) {
  const register = useFlip<HTMLDivElement>(houses.map((h) => h.id).join('|'));
  const max = Math.max(0, ...houses.map((h) => h.totalPoints));
  const kiosk = variant === 'kiosk';

  return (
    <div className={cn('banner-hall relative mx-auto w-full', kiosk ? 'h-full px-[3vw]' : 'max-w-4xl px-1 sm:px-4')}>
      <div className={cn('relative', kiosk && 'flex h-full flex-col')}>
        {/* The rod */}
        <div className={cn('absolute inset-x-0 z-0', kiosk ? 'top-[5.5vh]' : 'top-[34px] sm:top-[47px]')}>
          <div className={cn('relative mx-auto rounded-full', kiosk ? 'h-[1.2vh]' : 'h-2 sm:h-2.5')} style={{ background: 'linear-gradient(180deg, #F7E2A6 0%, #D4A843 45%, #7A5C1C 100%)' }}>
            <span className={cn('absolute -left-1 top-1/2 -translate-y-1/2 rotate-45 border border-gold-light bg-gold', kiosk ? 'h-[2.4vh] w-[2.4vh]' : 'h-3.5 w-3.5 sm:h-4 sm:w-4')} />
            <span className={cn('absolute -right-1 top-1/2 -translate-y-1/2 rotate-45 border border-gold-light bg-gold', kiosk ? 'h-[2.4vh] w-[2.4vh]' : 'h-3.5 w-3.5 sm:h-4 sm:w-4')} />
          </div>
        </div>

        <div className={cn('relative flex items-stretch', kiosk ? 'flex-1 gap-[2.2vw] px-[2vw]' : 'gap-2 px-3 sm:gap-6 sm:px-8')}>
          {houses.map((house) => {
            const isLeader = house.rank === 1 && house.totalPoints > 0;
            const ratio = max > 0 ? house.totalPoints / max : 0.5;
            return (
              <div key={house.id} ref={register(house.id)} className={cn('flex min-w-0 flex-col', isLeader ? 'flex-[1.14]' : 'flex-1')}>
                <HouseBanner house={house} ratio={ratio} isLeader={isLeader} live={live} variant={variant} />
                {/* Each house's seated panther rests on the ledge beneath its banner, glowing its house color. */}
                <div className={cn('mt-auto flex items-end justify-center', kiosk ? 'pt-[1.5vh]' : 'pt-3 sm:pt-4')}>
                  <Panther house={house.id} pose="seated-ledge" glow className={cn(kiosk ? 'w-[min(8.5vw,11vh)]' : 'w-full max-w-[72px] sm:max-w-[120px]')} />
                </div>
              </div>
            );
          })}
        </div>
        {/* The ledge — the seated panthers rest directly on this line (no gap). */}
        <div
          className={cn('mx-auto rounded-full', kiosk ? 'h-[0.6vh] w-[92%]' : 'h-1 w-[94%]')}
          style={{ background: 'linear-gradient(90deg, transparent, #9A7628 12%, #EBCB7A 50%, #9A7628 88%, transparent)' }}
        />
      </div>
    </div>
  );
}

export function Leaderboard() {
  const { houses, loading, error, fromCache } = useHouses();
  const season = useSeasonById(houses[0]?.seasonId);
  const live = !fromCache && !error;
  const closed = season?.status === 'closed';
  const champion = closed && houses[0]?.totalPoints > 0 ? houses[0] : null;

  return (
    <div className="animate-fade-in">
      <section className="relative text-center">
        <p className="eyebrow text-white/50">Georgia State University · Creative Media Industries Institute</p>
        <div className="mt-1.5 flex items-center justify-center gap-3 sm:gap-5">
          <Trophy size={44} className="hidden drop-shadow-[0_0_14px_rgba(212,168,67,0.5)] sm:block" />
          <h1 className="font-display text-[34px] font-black leading-none text-gold-gradient sm:text-6xl">CMII House Points</h1>
          <Trophy size={44} className="hidden drop-shadow-[0_0_14px_rgba(212,168,67,0.5)] sm:block" />
        </div>
        <OrnamentalDivider
          label={season ? seasonLabel(season) : houses[0]?.seasonId ? seasonLabel({ id: houses[0].seasonId }) : 'House Standings'}
          className="mx-auto mt-3 max-w-lg"
        />
        <div className="mt-1.5 flex items-center justify-center gap-4">
          {closed ? (
            <span className="font-heading text-[10px] font-bold uppercase tracking-[0.25em] text-gold">Final standings</span>
          ) : (
            !loading && <LiveIndicator live={live} />
          )}
        </div>
      </section>

      {error && <Notice tone="error" className="mt-6">Couldn’t load the standings: {error}</Notice>}

      {loading ? (
        <div className="mt-10 flex justify-center gap-3 px-6 sm:gap-6">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-[260px] flex-1 sm:h-[380px]" />
          ))}
        </div>
      ) : houses.length === 0 ? (
        <EmptyState title="The houses have not yet been founded" className="mt-10">
          An admin can create the four houses from the Admin panel, or run the seed script to load demo data.
        </EmptyState>
      ) : (
        <>
          {champion && (
            <div className="mx-auto mt-6 max-w-md text-center animate-pop-in">
              <p className="font-heading text-xs uppercase tracking-[0.3em] text-white/50">Champions of the Cup</p>
              <p className="font-display text-2xl font-black" style={{ color: champion.color }}>
                House {HOUSES[champion.id].name}
              </p>
            </div>
          )}

          <div className="mt-2 sm:mt-3">
            <BannerHall houses={houses} live={live} />
          </div>

          {SHOW_OVERALL_TOP && <OverallTopStudents houses={houses} />}
        </>
      )}

      <div className="mt-6 flex justify-center">
        <Link href="/kiosk" className="btn-text">
          <NavIcon name="kiosk" size={16} /> Open kiosk display
        </Link>
      </div>
    </div>
  );
}
