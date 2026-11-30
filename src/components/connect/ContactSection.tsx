'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { getContactCard } from '../../lib/profileActions';
import type { AppUser, ContactCard } from '../../lib/types';

/** Shows a den-mate's shared contact — but only when the viewer is allowed to read it
 *  (staff, or an ACCEPTED connection). The Firestore rules enforce this too; this just
 *  avoids a guaranteed permission-denied fetch for everyone else. */
export function ContactSection({ user }: { user: AppUser }) {
  const { profile, role } = useAuth();
  const { byOther } = useConnections();
  const [card, setCard] = useState<ContactCard | null>(null);

  const isStaff = role === 'admin' || role === 'faculty' || role === 'viewer';
  const connected = byOther.get(user.id)?.status === 'accepted';
  const isSelf = profile?.id === user.id;
  const allowed = isStaff || connected || isSelf;

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    getContactCard(user.id).then((c) => {
      if (live) setCard(c);
    });
    return () => {
      live = false;
    };
  }, [allowed, user.id]);

  if (!allowed || !card || (!card.email && !card.phone)) return null;

  return (
    <div className="mt-4 rounded-lg border border-emerald-400/25 bg-emerald-400/5 p-3">
      <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
        {connected && !isSelf ? 'Contact · shared with you' : 'Contact'}
      </p>
      <div className="mt-2 space-y-1.5 text-sm">
        {card.email && (
          <a href={`mailto:${card.email}`} className="flex items-center gap-2 text-white/85 hover:text-white">
            <span aria-hidden className="text-emerald-300/70">✉</span>
            <span className="truncate">{card.email}</span>
          </a>
        )}
        {card.phone && (
          <a href={`tel:${card.phone}`} className="flex items-center gap-2 text-white/85 hover:text-white">
            <span aria-hidden className="text-emerald-300/70">☎</span>
            <span className="truncate">{card.phone}</span>
          </a>
        )}
      </div>
    </div>
  );
}
