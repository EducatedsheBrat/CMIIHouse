'use client';

import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { BoardPost } from '../lib/types';
import { useAuth } from './useAuth';

/** The opportunity board, newest first. Ordered by createdAt only (single-field index — no
 *  composite index needed). Gated on being signed in so the listener isn't started too early. */
export function usePosts(max = 60) {
  const { profile } = useAuth();
  const ready = !!profile;
  const [posts, setPosts] = useState<BoardPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(max));
    return onSnapshot(
      q,
      (snap) => {
        setPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BoardPost, 'id'>) })));
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [ready, max]);

  return { posts, loading };
}
