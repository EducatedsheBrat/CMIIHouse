'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useNotifications } from '../../hooks/useNotifications';
import { markAllNotificationsRead, markNotificationRead } from '../../lib/notificationActions';
import { cn } from '../../lib/utils';
import type { AppNotification } from '../../lib/types';

function timeAgo(n: AppNotification): string {
  const ms = n.createdAt?.toMillis?.();
  if (!ms) return 'just now';
  const s = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

/** Bell icon with an unread badge and a dropdown notification center. `drop` sets the panel direction. */
export function NotificationBell({ drop = 'down' }: { drop?: 'down' | 'up' }) {
  const { items, unread, userId } = useNotifications();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!userId) return null;

  const openNotif = (n: AppNotification) => {
    if (!n.read) void markNotificationRead(userId, n.id).catch(() => undefined);
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  const markAll = () =>
    void markAllNotificationsRead(userId, items.filter((n) => !n.read).map((n) => n.id)).catch(() => undefined);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-full p-2 text-white/70 transition hover:bg-white/5 hover:text-gold-light"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className={cn('lq-card absolute z-40 w-80 max-w-[calc(100vw-2rem)] overflow-hidden p-0 animate-fade-in', drop === 'up' ? 'bottom-full left-0 mb-2' : 'right-0 mt-2')}>
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <p className="font-heading text-sm font-bold uppercase tracking-[0.14em] text-gold-light">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="btn-text text-xs">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-auto scroll-thin">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-white/45">Nothing yet. Points and updates will show up here.</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openNotif(n)}
                      className={cn('flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left transition hover:bg-white/5', !n.read && 'bg-gold/[0.06]')}
                    >
                      <div className="flex w-full items-start gap-2">
                        {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" />}
                        <span className="flex-1 text-sm font-semibold text-white">{n.title}</span>
                        <span className="shrink-0 text-[11px] text-white/40">{timeAgo(n)}</span>
                      </div>
                      {n.body && <span className={cn('text-xs text-white/55', !n.read && 'pl-4')}>{n.body}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
