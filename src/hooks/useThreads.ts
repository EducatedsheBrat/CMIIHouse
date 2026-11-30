'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Thread } from '../lib/types';
import { useAuth } from './useAuth';

/** The signed-in student's message threads, newest activity first. Sorted client-side so no
 *  composite index is needed for the array-contains query. */
export function useThreads() {
  const { profile } = useAuth();
  const id = profile?.id;
  const [state, setState] = useState<{ key: string; items: Thread[] } | null>(null);

  useEffect(() => {
    if (!id) return;
    const q = query(collection(db, 'threads'), where('users', 'array-contains', id));
    return onSnapshot(
      q,
      (snap) => setState({ key: id, items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Thread, 'id'>) })) }),
      () => setState({ key: id, items: [] }),
    );
  }, [id]);

  const threads = useMemo(() => {
    const items = state && state.key === id ? state.items : [];
    return [...items].sort((a, b) => (b.lastAt?.toMillis() ?? 0) - (a.lastAt?.toMillis() ?? 0));
  }, [state, id]);

  const loading = !!id && (!state || state.key !== id);
  return { threads, loading };
}
