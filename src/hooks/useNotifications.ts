'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AppNotification } from '../lib/types';
import { useAuth } from './useAuth';

/** The signed-in user's own notifications (newest first), with an unread count. */
export function useNotifications() {
  const { profile } = useAuth();
  const id = profile?.id;
  // Tag the snapshot with the user it belongs to so a stale list never shows for another account.
  const [state, setState] = useState<{ key: string; items: AppNotification[] } | null>(null);

  useEffect(() => {
    if (!id) return;
    const q = query(collection(db, 'users', id, 'notifications'), orderBy('createdAt', 'desc'), limit(30));
    return onSnapshot(
      q,
      (snap) => setState({ key: id, items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) })) }),
      () => setState({ key: id, items: [] }),
    );
  }, [id]);

  const items = useMemo(() => (state && state.key === id ? state.items : []), [state, id]);
  const unread = useMemo(() => items.filter((n) => !n.read).length, [items]);
  const loading = !!id && (!state || state.key !== id);
  return { items, unread, loading, userId: id };
}
