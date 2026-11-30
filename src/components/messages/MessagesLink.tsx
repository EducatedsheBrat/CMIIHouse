'use client';

import Link from 'next/link';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { cn } from '../../lib/utils';
import { NavIcon } from '../layout/NavIcons';

/** Header/sidebar entry point to Messages (students only), with an unread dot. */
export function MessagesLink({ className, size = 20 }: { className?: string; size?: number }) {
  const { role } = useAuth();
  const { items } = useNotifications();
  const unread = items.some((n) => n.type === 'message' && !n.read);

  if (role !== 'student') return null;

  return (
    <Link href="/messages" aria-label="Messages" className={cn('relative rounded-md p-1.5 text-white/60 transition hover:bg-white/5 hover:text-gold-light', className)}>
      <NavIcon name="messages" size={size} />
      {unread && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-gold shadow-[0_0_6px_rgba(212,168,67,0.9)]" aria-hidden />}
    </Link>
  );
}
