'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useHouses } from '../../hooks/useHouses';
import { useStudentPoints } from '../../hooks/usePoints';
import { useHouseMembers } from '../../hooks/useStudents';
import { useActiveSeason } from '../../hooks/useSeason';
import { ALL_CATEGORY_KEYS, CATEGORIES, HOUSES, isHouseId, type CategoryKey } from '../../lib/constants';
import { darken, formatPoints, lighten, ordinal, rgba } from '../../lib/utils';
import { AnimatedNumber } from '../shared/AnimatedNumber';
import { CategoryIcon } from '../shared/CategoryIcon';
import { Crown } from '../shared/Crown';
import { GoldBorder } from '../shared/GoldBorder';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { Shield } from '../shared/Shield';
import { Panther } from '../shared/Panther';
import { CaptainBadge } from '../shared/CaptainBadge';
import { StudentRow } from '../roster/StudentRow';
import { EmptyState } from '../shared/States';
import { MemberProfileCard, ProfileView } from '../shared/MemberProfile';
import { BadgeChips } from '../shared/BadgeChips';
import { Avatar } from '../shared/Avatar';
import { ConnectionRequests } from '../connect/ConnectionRequests';
import { ProfileEditor } from '../student/ProfileEditor';
import type { AppUser } from '../../lib/types';
import { PointHistory } from './PointHistory';
import { StatCard } from './StatCard';

export function StudentDash() {
  const { profile } = useAuth();
  const { season } = useActiveSeason();
  const { houses } = useHouses();
  const { points, loading } = useStudentPoints(profile?.id, season?.id ?? profile?.seasonId);
  const { members, loading: membersLoading } = useHouseMembers(profile?.sorted && isHouseId(profile.houseId) ? profile.houseId : null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [viewing, setViewing] = useState<AppUser | null>(null);

  const byCategory = useMemo(() => {
    const totals = Object.fromEntries(ALL_CATEGORY_KEYS.map((k) => [k, { total: 0, count: 0 }])) as Record<CategoryKey, { total: number; count: number }>;
    for (const p of points) {
      if (!totals[p.category]) continue;
      totals[p.category].total += p.amount;
      totals[p.category].count += 1;
    }
    return totals;
  }, [points]);

  if (!profile) return null;

  // Unsorted students never reach this page — the app shell holds them in the lobby.
  if (!profile.sorted || !isHouseId(profile.houseId)) return null;

  const meta = HOUSES[profile.houseId];
  const house = houses.find((h) => h.id === profile.houseId);
  const houseTotal = house?.totalPoints ?? 0;
  const share = houseTotal > 0 ? Math.round((profile.totalPoints / houseTotal) * 100) : 0;
  const captainId = house?.captainId ?? null;
  const isCaptain = captainId === profile.id;
  // Rank inside the house, by points (members arrive sorted that way). Ties share a rank.
  const denRank = members.length ? 1 + members.filter((m) => m.totalPoints > profile.totalPoints).length : null;
  const orderedMembers = [...members].sort((a, b) => Number(b.id === captainId) - Number(a.id === captainId));
  const firstName = profile.displayName.split(' ')[0];

  return (
    <div className="space-y-6">
      <GoldBorder glow={meta.color} className="overflow-hidden animate-fade-up">
        <div className="pointer-events-none absolute inset-0 rounded-card" style={{ background: `radial-gradient(ellipse 80% 90% at 15% 0%, ${rgba(meta.color, 0.3)}, transparent 60%)` }} />
        <Panther house={meta.id} glow className="pointer-events-none absolute bottom-2 right-3 w-32 sm:bottom-auto sm:right-6 sm:top-1/2 sm:w-56 sm:-translate-y-1/2" />
        <div className="relative flex items-center gap-4 p-5 pb-24 sm:gap-6 sm:p-7 sm:pr-64">
          {/* Shield + student photo, side by side, inside the card. */}
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <Shield houseId={meta.id} size={92} glow className="hidden sm:block" />
            <Shield houseId={meta.id} size={60} glow className="sm:hidden" />
            <Avatar name={profile.displayName} houseId={profile.houseId} photoURL={profile.photoURL} ring size={72} className="hidden sm:inline-flex" />
            <Avatar name={profile.displayName} houseId={profile.houseId} photoURL={profile.photoURL} ring size={48} className="sm:hidden" />
          </div>
          <div className="min-w-0">
            <p className="eyebrow">
              Welcome back, {firstName}
              {isCaptain && <CaptainBadge className="ml-2" />}
            </p>
            <h1 className="mt-1 font-display text-[32px] font-black leading-none sm:text-5xl" style={{ color: lighten(meta.color, 0.1), textShadow: `0 0 28px ${rgba(meta.color, 0.5)}` }}>
              {meta.name}
            </h1>
            <p className="mt-1.5 font-heading text-xs font-semibold uppercase tracking-[0.22em] text-white/65">{meta.motto}</p>
            {(profile.classYear || profile.major) && (
              <p className="mt-2 text-xs text-white/60 sm:text-sm">{[profile.classYear, profile.major].filter(Boolean).join(' · ')}</p>
            )}
            <p className="mt-2.5 hidden max-w-lg text-sm text-white/55 sm:block">{meta.description}</p>
          </div>
        </div>
      </GoldBorder>

      {isCaptain && (
        <div className="lq-card flex items-center gap-3 border-gold/50 px-4 py-3">
          <Crown size={30} />
          <div>
            <p className="font-heading text-sm font-bold uppercase tracking-[0.16em] text-gold-light">House Captain</p>
            <p className="text-xs text-white/55">You lead {meta.name}. Set the example.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        <StatCard label="Your Points" accent={meta.color} sub={share > 0 ? `${share}% of house` : 'this season'}>
          <AnimatedNumber value={profile.totalPoints} from={0} />
        </StatCard>
        <StatCard label="My Rank" sub={members.length ? `of ${members.length} members` : undefined}>
          {denRank ? `#${denRank}` : '—'}
        </StatCard>
        <StatCard label="House Rank" sub={house ? `of ${houses.length} houses` : undefined}>
          <span className="inline-flex items-center gap-1.5">
            {house?.rank === 1 && houseTotal > 0 && <Crown size={24} />}
            {house ? ordinal(house.rank) : '—'}
          </span>
        </StatCard>
        <StatCard label="House Total" accent={meta.color} sub="points">
          <AnimatedNumber value={houseTotal} from={0} />
        </StatCard>
      </div>

      <section>
        <OrnamentalDivider label="By category" className="mb-3" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ALL_CATEGORY_KEYS.map((key) => {
            const cat = CATEGORIES[key];
            const { total, count } = byCategory[key];
            return (
              <div
                key={key}
                className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5 last:col-span-2 sm:flex-col sm:gap-1.5 sm:py-3 sm:text-center sm:last:col-span-1"
                style={{
                  borderColor: rgba(cat.color, total > 0 ? 0.5 : 0.18),
                  background: total > 0 ? `linear-gradient(180deg, ${rgba(cat.color, 0.16)}, ${darken(cat.color, 0.85)})` : 'rgba(255,255,255,0.02)',
                }}
              >
                <span style={{ color: total > 0 ? lighten(cat.color, 0.3) : 'rgba(255,255,255,0.3)' }}>
                  <CategoryIcon category={key} size={22} />
                </span>
                <div className="min-w-0">
                  <p className="scoreboard text-lg leading-none" style={{ color: total > 0 ? '#fff' : 'rgba(255,255,255,0.35)' }}>
                    {formatPoints(total)}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-wider text-white/45">
                    {cat.shortLabel}
                    {count > 0 && <span className="text-white/30"> · {count}</span>}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        {(profile.badges.length > 0 || profile.selfBadges.length > 0) && (
          <div className="mt-3">
            <p className="mb-1.5 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">Your badges</p>
            <BadgeChips ids={[...profile.badges, ...profile.selfBadges]} />
          </div>
        )}
      </section>

      <section>
        <OrnamentalDivider label="Your profile" className="mb-3" />
        <div className="lq-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <ProfileView user={profile} />
            </div>
            <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => setEditingProfile(true)}>
              Edit
            </button>
          </div>
        </div>
      </section>

      <ConnectionRequests />

      <section>
        <OrnamentalDivider label="Your house" className="mb-3" />
        {membersLoading ? (
          <div className="skeleton h-40" />
        ) : orderedMembers.length === 0 ? (
          <EmptyState title="No one here yet" />
        ) : (
          <ul className="lq-card overflow-hidden" style={{ borderColor: rgba(meta.color, 0.3) }}>
            {orderedMembers.map((m) => (
              <StudentRow key={m.id} student={m} rank={members.indexOf(m) + 1} captain={m.id === captainId} canAward={false} showEmail={false} onOpenProfile={setViewing} />
            ))}
          </ul>
        )}
      </section>

      {editingProfile && <ProfileEditor user={profile} onClose={() => setEditingProfile(false)} />}
      {viewing && <MemberProfileCard user={viewing} onClose={() => setViewing(null)} />}

      <section>
        <OrnamentalDivider label="Your deeds" className="mb-3" />
        <PointHistory points={points} loading={loading} />
      </section>
    </div>
  );
}
