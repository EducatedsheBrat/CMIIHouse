'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Message } from '../lib/types';

/** Live messages for one thread, oldest first. Null threadId = not viewing a conversation.
 *  A thread that doesn't exist yet denies the read (there's no `users` to match) and kills the
 *  listener, so we re-subscribe a few times — once the first message creates the thread, it works.
 *  `resubKey` lets the sender force an immediate re-subscribe right after they send. */
export function useMessages(threadId: string | null, max = 100, resubKey = 0) {
  const [state, setState] = useState<{ key: string; items: Message[] } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const attemptsRef = useRef(0);

  // Fresh retry budget whenever the conversation changes.
  useEffect(() => {
    attemptsRef.current = 0;
    setAttempt(0);
  }, [threadId]);

  useEffect(() => {
    if (!threadId) return;
    const q = query(collection(db, 'threads', threadId, 'messages'), orderBy('createdAt', 'desc'), limit(max));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = onSnapshot(
      q,
      (snap) => {
        attemptsRef.current = 0;
        setState({ key: threadId, items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) })).reverse() });
      },
      () => {
        setState({ key: threadId, items: [] });
        if (attemptsRef.current < 6) {
          attemptsRef.current += 1;
          timer = setTimeout(() => setAttempt((a) => a + 1), 1500);
        }
      },
    );
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [threadId, max, resubKey, attempt]);

  const messages = useMemo(() => (state && state.key === threadId ? state.items : []), [state, threadId]);
  const loading = !!threadId && (!state || state.key !== threadId);
  return { messages, loading };
}
