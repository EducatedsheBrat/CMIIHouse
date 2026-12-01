// House-only direct messaging. A thread lives at threads/{pairId} (pairId = the two student ids
// sorted + joined by '__', shared with connections), with messages in its `messages` subcollection.
// Sending appends a message, refreshes the thread's last-message summary, and drops a 'message'
// notification in the recipient's inbox (bell + roar). Firestore rules (threads/*) enforce that
// both participants are housemates and that only a participant may read or write.

import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { pairKey } from './connectionActions';
import { markAllNotificationsRead, notify } from './notificationActions';
import type { AppNotification, AppUser } from './types';

export const MESSAGE_MAX = 2000;

export function threadId(a: string, b: string): string {
  return pairKey(a, b);
}

export function threadLink(otherId: string): string {
  return `/messages?with=${encodeURIComponent(otherId)}`;
}

/** Send a message to a housemate; creates the thread on first send and notifies the recipient. */
export async function sendMessage(me: AppUser, other: AppUser, text: string): Promise<void> {
  const body = text.trim().slice(0, MESSAGE_MAX);
  if (!body) return;
  const id = threadId(me.id, other.id);
  const tref = doc(db, 'threads', id);
  const summary = { lastText: body, lastFrom: me.id, lastAt: serverTimestamp() };
  // Reading a thread that doesn't exist yet is denied by the rules (there's no `users` to match),
  // so a failed/empty read means "no thread yet" — create it; otherwise just refresh the summary.
  let exists = false;
  try {
    exists = (await getDoc(tref)).exists();
  } catch {
    exists = false;
  }
  if (exists) {
    await updateDoc(tref, summary);
  } else {
    await setDoc(tref, { users: [me.id, other.id].sort(), houseId: me.houseId, createdAt: serverTimestamp(), ...summary });
  }
  await addDoc(collection(db, 'threads', id, 'messages'), { from: me.id, text: body, createdAt: serverTimestamp() });
  await notify(other.id, {
    type: 'message',
    title: `${me.displayName.split(' ')[0] || me.displayName} sent you a message`,
    body,
    link: threadLink(me.id),
    fromName: me.displayName,
  });
}

/** Clear the unread message pings from `otherId` once their conversation is opened. */
export async function markMessagesRead(myId: string, otherId: string, notifications: AppNotification[]): Promise<void> {
  const link = threadLink(otherId);
  const ids = notifications.filter((n) => n.type === 'message' && !n.read && n.link === link).map((n) => n.id);
  await markAllNotificationsRead(myId, ids);
}
