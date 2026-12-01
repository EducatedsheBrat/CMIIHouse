'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../hooks/useAuth';
import { usePeople } from '../../hooks/usePeople';
import { useConnections } from '../../hooks/useConnections';
import { removeConnection } from '../../lib/connectionActions';
import { publicProfileToUser } from '../../lib/profileActions';
import { threadLink } from '../../lib/messageActions';
import { useToast } from '../shared/Toast';
import { HOUSES, HOUSE_IDS, isHouseId, type HouseId } from '../../lib/constants';
import { rgba } from '../../lib/utils';
import type { PublicProfile } from '../../lib/types';
import { Avatar } from '../shared/Avatar';
import { HouseBadge } from '../shared/HouseBadge';
import { LeaderBadge } from '../shared/LeaderBadge';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { PageHeader } from '../shared/PageHeader';
import { EmptyState, SkeletonRows } from '../shared/States';
import { MemberProfileCard } from '../shared/MemberProfile';
import { ConnectionRequests } from '../connect/ConnectionRequests';

export function PeoplePage() {
  const { profile } = useAuth();
  const { people, loading } = usePeople();
  const { accepted } = useConnections();
  const router = useRouter();
  const toast = useToast();
  const [term, setTerm] = useState('');
  const [house, setHouse] = useState<HouseId | 'all'>('all');
  const [viewing, setViewing] = useState<PublicProfile | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const disconnect = async (p: PublicProfile) => {
    if (!profile) return;
    const first = p.displayName.split(' ')[0] || p.displayName;
    setRemovingId(p.id);
    try {
      await removeConnection(profile.id, p.id);
      toast(`Disconnected from ${first}.`, 'success');
    } catch {
      toast('Could not disconnect. Try again.', 'error');
    } finally {
      setRemovingId(null);
    }
  };

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const connections = useMemo(
    () =>
      accepted
        .map((c) => byId.get(c.users.find((u) => u !== profile?.id) ?? ''))
        .filter((p): p is PublicProfile => !!p)
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [accepted, byId, profile?.id],
  );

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

      <ConnectionRequests />

      {connections.length > 0 && (
        <section className="mb-6">
          <OrnamentalDivider label={`My connections · ${connections.length}`} className="mb-3" />
          <ul className="lq-card divide-y divide-white/10 overflow-hidden">
            {connections.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                <button type="button" onClick={() => setViewing(p)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Avatar name={p.displayName} houseId={p.houseId} size={38} photoURL={p.photoURL} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.displayName}</p>
                    {isHouseId(p.houseId) && <HouseBadge houseId={p.houseId} size="xs" className="mt-0.5" />}
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => router.push(threadLink(p.id))}>
                    Message
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm text-white/45 hover:text-red-300"
                    disabled={removingId === p.id}
                    onClick={() => disconnect(p)}
                  >
                    {removingId === p.id ? 'Removing…' : 'Disconnect'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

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

      {viewing && <MemberProfileCard user={publicProfileToUser(viewing)} onClose={() => setViewing(null)} />}
    </div>
  );
}
