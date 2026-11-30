'use client';

import { useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useInterests } from '../../hooks/useInterests';
import { publicProfileToUser } from '../../lib/profileActions';
import { HOUSES, isHouseId } from '../../lib/constants';
import type { AppUser, BoardInterest, BoardPost, PublicProfile } from '../../lib/types';
import { Avatar } from '../shared/Avatar';
import { MemberProfileCard } from '../shared/MemberProfile';

/** Shown to a post's author (and admins): the students who tapped "I'm interested", each tappable
 *  to open their full profile (skills included) to reach out. */
export function InterestsSection({ post }: { post: BoardPost }) {
  const interests = useInterests(post.id, true);
  const [viewing, setViewing] = useState<AppUser | null>(null);

  if (interests.length === 0) return null;

  const openProfile = async (i: BoardInterest) => {
    const fallback: PublicProfile = {
      id: i.id, displayName: i.name, houseId: i.houseId, major: i.major, classYear: null,
      bio: null, skillsSoftware: [], skillsHardware: [], badges: [], selfBadges: [], leader: false,
    };
    try {
      const snap = await getDoc(doc(db, 'profiles', i.id));
      setViewing(publicProfileToUser(snap.exists() ? { id: i.id, ...(snap.data() as Omit<PublicProfile, 'id'>) } : fallback));
    } catch {
      setViewing(publicProfileToUser(fallback));
    }
  };

  return (
    <div className="mt-4 rounded-lg border border-gold/25 bg-gold/5 p-3">
      <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light">
        {interests.length} interested
      </p>
      <ul className="mt-2 space-y-1">
        {interests.map((i) => (
          <li key={i.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 transition hover:bg-white/5">
            <button type="button" onClick={() => openProfile(i)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
              <Avatar name={i.name} houseId={i.houseId} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{i.name}</span>
                <span className="block truncate text-xs text-white/45">
                  {[isHouseId(i.houseId) ? HOUSES[i.houseId].name : null, i.major].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
            <a href={`mailto:${i.id}`} className="btn btn-ghost btn-sm shrink-0" onClick={(e) => e.stopPropagation()}>
              ✉ Email
            </a>
          </li>
        ))}
      </ul>
      {viewing && <MemberProfileCard user={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
