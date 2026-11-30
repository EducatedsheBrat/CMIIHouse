'use client';

import { isHouseId } from '../../lib/constants';
import type { AppUser } from '../../lib/types';
import { Avatar } from './Avatar';
import { BadgeChips } from './BadgeChips';
import { HouseBadge } from './HouseBadge';
import { LeaderBadge } from './LeaderBadge';
import { ConnectAction } from '../connect/ConnectAction';
import { ContactSection } from '../connect/ContactSection';
import { MessageButton } from '../messages/MessageButton';

function SkillRow({ label, skills }: { label: string; skills: string[] }) {
  if (skills.length === 0) return null;
  return (
    <div>
      <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {skills.map((s) => (
          <span key={s} className="chip text-xs border-white/15 bg-white/5 text-white/80">{s}</span>
        ))}
      </div>
    </div>
  );
}

/** Read-only profile: bio, skills, and badges. Used on the dashboard and in the member modal. */
export function ProfileView({ user }: { user: AppUser }) {
  const allBadges = [...user.badges, ...user.selfBadges];
  const empty = !user.bio && user.skillsSoftware.length === 0 && user.skillsHardware.length === 0 && allBadges.length === 0;

  if (empty) return <p className="text-sm text-white/45">No profile details yet.</p>;

  return (
    <div className="space-y-4">
      {user.bio && <p className="text-sm leading-relaxed text-white/80">{user.bio}</p>}
      {allBadges.length > 0 && <BadgeChips ids={allBadges} />}
      <SkillRow label="Software" skills={user.skillsSoftware} />
      <SkillRow label="Hardware" skills={user.skillsHardware} />
    </div>
  );
}

/** A modal showing one den member's full profile. */
export function MemberProfileCard({ user, onClose }: { user: AppUser; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-royal-night/80 p-4 backdrop-blur-sm animate-fade-in sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${user.displayName}’s profile`}
        className="lq-card max-h-[90vh] w-full max-w-md overflow-y-auto p-6 animate-pop-in scroll-thin"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <Avatar name={user.displayName} houseId={user.houseId} size={48} photoURL={user.photoURL} />
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-bold">
              {user.displayName} {user.leader && <LeaderBadge />}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs text-white/50">
              {isHouseId(user.houseId) && <HouseBadge houseId={user.houseId} size="xs" />}
              {[user.classYear, user.major].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
          <ConnectAction user={user} />
          <MessageButton user={user} onNavigate={onClose} />
        </div>
        <ContactSection key={user.id} user={user} />
        <div className="my-4 h-px bg-white/10" />
        <ProfileView user={user} />
      </div>
    </div>
  );
}
