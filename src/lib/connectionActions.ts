// Student-to-student house networking: request → accept. One document per pair, keyed by a
// canonical sorted id so either side resolves the same doc. Each step drops a 'connect'
// notification in the other member's inbox, which triggers the panther roar (NotificationSound).
// Firestore rules (connections/* and the student-connect notification rule) enforce that both
// members share a house and that only the recipient may accept.

import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { notify } from './notificationActions';
import type { AppUser } from './types';

/** Canonical document id for the pair — sorted so request(a,b) and request(b,a) collide. */
export function pairKey(a: string, b: string): string {
  return [a, b].sort().join('__');
}

function firstName(displayName: string): string {
  return displayName.split(' ')[0] || displayName;
}

/** Send a connection request to a housemate and notify them. */
export async function requestConnection(me: AppUser, other: AppUser): Promise<void> {
  await setDoc(doc(db, 'connections', pairKey(me.id, other.id)), {
    users: [me.id, other.id].sort(),
    houseId: me.houseId,
    requestedBy: me.id,
    requestedTo: other.id,
    status: 'pending',
    createdAt: serverTimestamp(),
    respondedAt: null,
  });
  await notify(other.id, {
    type: 'connect',
    title: `${firstName(me.displayName)} wants to connect`,
    body: 'Open People to accept the request.',
    link: '/people',
    fromName: me.displayName,
  });
}

/** Accept a pending request from `requester`; notifies them (roar on their device). */
export async function acceptConnection(me: AppUser, requester: AppUser): Promise<void> {
  await updateDoc(doc(db, 'connections', pairKey(me.id, requester.id)), {
    status: 'accepted',
    respondedAt: serverTimestamp(),
  });
  await notify(requester.id, {
    type: 'connect',
    title: `${firstName(me.displayName)} accepted your connection`,
    link: '/dashboard',
    fromName: me.displayName,
  });
}

/** Withdraw a request, decline one, or disconnect — either party may remove the link. No notice. */
export async function removeConnection(meId: string, otherId: string): Promise<void> {
  await deleteDoc(doc(db, 'connections', pairKey(meId, otherId)));
}
