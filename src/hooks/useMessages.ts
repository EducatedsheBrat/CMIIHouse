'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Message } from '../lib/types';

/** Live messages for one thread, oldest first. Null threadId = not viewing a conversation. */
export function useMessages(threadId: string | null, max = 100) {
  const [state, setState] = useState<{ key: string; items: Message[] } | null>(null);

  useEffect(() => {
    if (!threadId) return;
    // Fetch the most recent `max`, then show them oldest-first.
    const q = query(collection(db, 'threads', threadId, 'messages'), orderBy('createdAt', 'desc'), limit(max));
    return onSnapshot(
      q,
      (snap) => setState({ key: threadId, items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) })).reverse() }),
      () => setState({ key: threadId, items: [] }),
    );
  }, [threadId, max]);

  const messages = useMemo(() => (state && state.key === threadId ? state.items : []), [state, threadId]);
  const loading = !!threadId && (!state || state.key !== threadId);
  return { messages, loading };
}
