'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Connection } from '../lib/types';
import { useAuth } from './useAuth';

/** The signed-in student's connections (house networking). `array-contains` on `users` is
 *  single-field indexed automatically, so no composite index is needed. */
export function useConnections() {
  const { profile } = useAuth();
  const id = profile?.id;
  // Tag the snapshot with its owner so a stale list never shows for another account.
  const [state, setState] = useState<{ key: string; items: Connection[] } | null>(null);

  useEffect(() => {
    if (!id) return;
    const q = query(collection(db, 'connections'), where('users', 'array-contains', id));
    return onSnapshot(
      q,
      (snap) => setState({ key: id, items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Connection, 'id'>) })) }),
      () => setState({ key: id, items: [] }),
    );
  }, [id]);

  const items = useMemo(() => (state && state.key === id ? state.items : []), [state, id]);

  // Map the OTHER member's id → the connection, for quick per-profile lookups.
  const byOther = useMemo(() => {
    const m = new Map<string, Connection>();
    if (!id) return m;
    for (const c of items) {
      const other = c.users.find((u) => u !== id);
      if (other) m.set(other, c);
    }
    return m;
  }, [items, id]);

  const incoming = useMemo(() => items.filter((c) => c.status === 'pending' && c.requestedTo === id), [items, id]);
  const accepted = useMemo(() => items.filter((c) => c.status === 'accepted'), [items]);
  const loading = !!id && (!state || state.key !== id);

  return { items, byOther, incoming, accepted, loading, myId: id };
}
