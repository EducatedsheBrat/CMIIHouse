'use client';

import { useMemo, useState } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { useAuth } from '../../hooks/useAuth';
import { usePeople } from '../../hooks/usePeople';
import { HOUSES, HOUSE_IDS, isHouseId, type HouseId } from '../../lib/constants';
import { rgba } from '../../lib/utils';
import type { AppUser, PublicProfile } from '../../lib/types';
import { Avatar } from '../shared/Avatar';
import { HouseBadge } from '../shared/HouseBadge';
import { LeaderBadge } from '../shared/LeaderBadge';
import { PageHeader } from '../shared/PageHeader';
import { EmptyState, SkeletonRows } from '../shared/States';
import { MemberProfileCard } from '../shared/MemberProfile';

/** Adapt a public profile to the shape MemberProfileCard (and its Connect/Message/Contact
 *  controls) expects. Only shareable fields are present; the rest are inert defaults. */
function asUser(p: PublicProfile): AppUser {
  return {
    id: p.id,
    email: p.id,
    displayName: p.displayName,
    role: 'student',
    houseId: p.houseId,
    sorted: true,
    sortedAt: null,
    seasonId: '',
    totalPoints: 0,
    major: p.major,
    classYear: p.classYear,
    pantherId: null,
    phone: null,
    checkedIn: false,
    checkedInAt: null,
    bio: p.bio,
    skillsSoftware: p.skillsSoftware ?? [],
    skillsHardware: p.skillsHardware ?? [],
    badges: p.badges ?? [],
    selfBadges: p.selfBadges ?? [],
    profileVisibility: 'app',
    authLinked: true,
    lobbyState: false,
    leader: p.leader,
    createdAt: null as unknown as Timestamp,
    photoURL: p.photoURL,
  };
}

export function PeoplePage() {
  const { profile } = useAuth();
  const { people, loading } = usePeople();
  const [term, setTerm] = useState('');
  const [house, setHouse] = useState<HouseId | 'all'>('all');
  const [viewing, setViewing] = useState<PublicProfile | null>(null);

  const visible = useMemo(() => {
    const q = term.trim().toLowerCase();
    return people.filter((p) => {
      if (house !== 'all' && p.houseId !== house) return false;
      if (!q) return true;
      const hay = [p.displayName, p.major ?? '', ...(p.skillsSoftware ?? []), ...(p.skillsHardware ?? [])].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [people, term, house]);

  if (!profile) return null;

  return (
    <div>
      <PageHeader eyebrow="CMII" title="People" subtitle="Find students across every house — see their skills, then connect or message." />

      <div className="mb-4 space-y-3">
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search by name, major, or skill…"
          className="input text-sm"
          aria-label="Search people"
        />
        <div className="flex flex-wrap gap-2">
          {(['all', ...HOUSE_IDS] as const).map((h) => {
            const on = house === h;
            const color = h === 'all' ? '#D4A843' : HOUSES[h].color;
            const label = h === 'all' ? 'All houses' : HOUSES[h].name;
            return (
              <button
                key={h}
                type="button"
                onClick={() => setHouse(h)}
                className="chip text-xs font-heading font-semibold uppercase tracking-wider transition"
                style={on ? { borderColor: color, background: rgba(color, 0.18), color } : { borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' }}
                aria-pressed={on}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <SkeletonRows rows={5} height={76} />
      ) : visible.length === 0 ? (
        <EmptyState title={people.length === 0 ? 'No one here yet' : 'No one matches'}>
          {people.length === 0 ? 'Student profiles appear here once students sign in.' : 'Try a different name, skill, or house.'}
        </EmptyState>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {visible.map((p) => {
            const skills = [...(p.skillsSoftware ?? []), ...(p.skillsHardware ?? [])];
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setViewing(p)}
                  className="lq-card flex w-full items-start gap-3 p-3.5 text-left transition hover:border-gold/40"
                >
                  <Avatar name={p.displayName} houseId={p.houseId} size={46} photoURL={p.photoURL} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {p.displayName} {p.leader && <LeaderBadge />}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-white/50">
                      {isHouseId(p.houseId) && <HouseBadge houseId={p.houseId} size="xs" />}
                      <span className="truncate">{p.major ?? ''}</span>
                    </div>
                    {skills.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {skills.slice(0, 4).map((s) => (
                          <span key={s} className="chip border-white/15 bg-white/5 text-[11px] text-white/75">{s}</span>
                        ))}
                        {skills.length > 4 && <span className="text-[11px] text-white/40">+{skills.length - 4}</span>}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {viewing && <MemberProfileCard user={asUser(viewing)} onClose={() => setViewing(null)} />}
    </div>
  );
}
