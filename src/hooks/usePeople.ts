'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { PublicProfile } from '../lib/types';
import { useAuth } from './useAuth';

/** All public student profiles for the People directory, A→Z. Read-gated on being signed in.
 *  No orderBy (single collection scan, no index); sorted client-side. */
export function usePeople(max = 500) {
  const { profile } = useAuth();
  const ready = !!profile;
  const [raw, setRaw] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    const q = query(collection(db, 'profiles'), limit(max));
    return onSnapshot(
      q,
      (snap) => {
        setRaw(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicProfile, 'id'>) })));
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [ready, max]);

  const people = useMemo(() => [...raw].sort((a, b) => a.displayName.localeCompare(b.displayName)), [raw]);
  return { people, loading };
}
