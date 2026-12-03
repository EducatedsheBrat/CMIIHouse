'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useActiveSeason } from '../../hooks/useSeason';
import { useStudents } from '../../hooks/useStudents';
import { setCheckedIn } from '../../lib/adminActions';
import type { AppUser } from '../../lib/types';
import { cn, seasonLabel } from '../../lib/utils';
import { Avatar } from '../shared/Avatar';
import { HouseBadge } from '../shared/HouseBadge';
import { PageHeader } from '../shared/PageHeader';
import { EmptyState, Notice, SkeletonRows } from '../shared/States';
import { useToast } from '../shared/Toast';

type Filter = 'all' | 'in' | 'out';

export function CheckInView() {
  const toast = useToast();
  const { season, loading: seasonLoading } = useActiveSeason();
  const { users: students, loading } = useStudents(seasonLoading ? null : season?.id ?? null);
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pending, setPending] = useState<string | null>(null);

  const checkedInCount = useMemo(() => students.filter((s) => s.checkedIn).length, [students]);

  const visible = useMemo(() => {
    const q = term.trim().toLowerCase();
    return students
      .filter((s) => (filter === 'all' ? true : filter === 'in' ? s.checkedIn : !s.checkedIn))
      .filter((s) => !q || s.displayName.toLowerCase().includes(q) || s.email.includes(q) || (s.pantherId?.includes(q) ?? false))
      .slice(0, 400);
  }, [students, term, filter]);

  const toggle = async (s: AppUser) => {
    setPending(s.id);
    try {
      await setCheckedIn(s, !s.checkedIn);
      toast(`${s.displayName} ${s.checkedIn ? 'checked out' : 'checked in'}.`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setPending(null);
    }
  };

  const filters: Array<{ key: Filter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: students.length },
    { key: 'in', label: 'Checked in', count: checkedInCount },
    { key: 'out', label: 'Not yet', count: students.length - checkedInCount },
  ];

  return (
    <div>
      <Link href="/ceremony" className="btn-text mb-3">
        ← Sorting ceremony
      </Link>
      <PageHeader
        eyebrow={season ? seasonLabel(season) : 'Ceremony'}
        title="Ceremony check-in"
        subtitle="Mark students present as they arrive. Search by name or Panther ID."
        actions={
          <div className="flex items-center gap-3">
            <a
              href="/broadcast"
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost btn-sm whitespace-nowrap"
              title="Open the livestream feed (the media cast) in a new tab"
            >
              Media cast ↗
            </a>
            <div className="rounded-card border border-gold/25 bg-royal/50 px-4 py-2 text-center">
              <p className="scoreboard text-2xl text-gold-light">
                {checkedInCount}
                <span className="text-white/40"> / {students.length}</span>
              </p>
              <p className="font-heading text-[10px] uppercase tracking-[0.16em] text-white/45">checked in</p>
            </div>
          </div>
        }
      />

      {!season && !seasonLoading && <Notice tone="error" className="mb-5">There’s no active season yet.</Notice>}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search name or Panther ID…"
          className="input max-w-[280px] py-2 text-sm"
          aria-label="Search students"
        />
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn('chip font-heading uppercase tracking-wider', filter === f.key ? 'border-gold bg-gold/15 text-gold-light' : 'border-white/15 text-white/50 hover:text-white')}
            >
              {f.label} <span className="scoreboard opacity-70">{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {loading || seasonLoading ? (
        <SkeletonRows rows={6} />
      ) : visible.length === 0 ? (
        <EmptyState title={students.length ? 'No students match' : 'No students yet'} />
      ) : (
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/10">
          {visible.map((s) => (
            <li key={s.id} className={cn('flex items-center gap-3 px-3 py-2.5 transition', s.checkedIn && 'bg-emerald-500/[0.06]')}>
              <Avatar name={s.displayName} houseId={s.houseId} size={36} photoURL={s.photoURL} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{s.displayName}</p>
                <p className="truncate text-xs text-white/40">{s.pantherId ? `#${s.pantherId}` : s.email}</p>
              </div>
              {s.sorted ? <HouseBadge houseId={s.houseId} size="xs" /> : <span className="chip border-gold/40 text-[10px] font-heading uppercase tracking-wider text-gold/80">Unsorted</span>}
              <button
                type="button"
                onClick={() => toggle(s)}
                disabled={pending === s.id}
                className={cn(
                  'btn btn-sm min-w-[104px] justify-center',
                  s.checkedIn ? 'btn-ghost text-emerald-300' : 'btn-gold',
                )}
                aria-pressed={s.checkedIn}
              >
                {s.checkedIn ? '✓ Checked in' : 'Check in'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
