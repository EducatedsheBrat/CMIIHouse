// Notification writes. A user manages their OWN notifications (mark read / delete);
// staff create them for a recipient (the rules enforce both). No backend required.

import { addDoc, collection, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import type { NotificationType } from './types';

export async function markNotificationRead(userId: string, notifId: string) {
  await updateDoc(doc(db, 'users', userId, 'notifications', notifId), { read: true });
}

export async function markAllNotificationsRead(userId: string, ids: string[]) {
  if (ids.length === 0) return;
  const batch = writeBatch(db);
  for (const id of ids.slice(0, 400)) batch.update(doc(db, 'users', userId, 'notifications', id), { read: true });
  await batch.commit();
}

export interface NewNotification {
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  fromName?: string;
  postId?: string;
}

/** Create a notification in `userId`'s inbox. Undefined optional fields are omitted (Firestore rejects them). */
export async function notify(userId: string, n: NewNotification) {
  const data: Record<string, unknown> = { type: n.type, title: n.title.slice(0, 120), read: false, createdAt: serverTimestamp() };
  if (n.body) data.body = n.body.slice(0, 280);
  if (n.link) data.link = n.link;
  if (n.fromName) data.fromName = n.fromName;
  if (n.postId) data.postId = n.postId;
  await addDoc(collection(db, 'users', userId, 'notifications'), data);
}
