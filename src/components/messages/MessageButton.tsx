'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '../../hooks/useAuth';
import { threadLink } from '../../lib/messageActions';
import type { AppUser } from '../../lib/types';

/** Opens a conversation with a den-mate. Renders nothing unless the viewer is a sorted student
 *  looking at a different student in their own den. */
export function MessageButton({ user, onNavigate }: { user: AppUser; onNavigate?: () => void }) {
  const { profile } = useAuth();
  const router = useRouter();

  if (
    !profile ||
    profile.role !== 'student' ||
    !profile.sorted ||
    !profile.houseId ||
    user.id === profile.id ||
    user.role !== 'student' ||
    user.houseId !== profile.houseId
  ) {
    return null;
  }

  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={() => {
        onNavigate?.();
        router.push(threadLink(user.id));
      }}
    >
      Message
    </button>
  );
}
