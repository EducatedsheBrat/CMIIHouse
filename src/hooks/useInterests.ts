'use client';

import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { BoardInterest } from '../lib/types';

/** Students who tapped "I'm interested" on a post, newest first. Only the post's author (and
 *  admins) can read these, so `enabled` gates the listener to avoid guaranteed-denied reads. */
export function useInterests(postId: string, enabled: boolean) {
  const [interests, setInterests] = useState<BoardInterest[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const q = query(collection(db, 'posts', postId, 'interests'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => setInterests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BoardInterest, 'id'>) }))),
      () => setInterests([]),
    );
  }, [postId, enabled]);

  return interests;
}
