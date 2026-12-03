'use client';

import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { HouseId } from './constants';

/**
 * The single shared "what the wheel is doing right now" record. The admin who is driving the
 * Sorting Ceremony publishes each beat; every other broadcast screen mirrors it, so the media
 * feed shows exactly what the admin does. It never records a sort — the actual house write stays
 * on the student's roster doc. One active ceremony at a time → one fixed doc.
 */
export type LivePhase = 'idle' | 'spinning' | 'stopping' | 'reveal';

export interface CeremonyLive {
  phase: LivePhase;
  studentId: string | null;
  studentName: string | null;
  /** The house the wheel is landing on — set from 'stopping' onward so mirrors land in step. */
  houseId: HouseId | null;
  /** Bumped on every publish so mirrors re-fire even when the phase value repeats. */
  seq: number;
  seasonId: string | null;
  updatedAt?: unknown;
}

const liveRef = () => doc(db, 'control', 'ceremony');

/** Driver only (faculty/admin): write the current beat for mirrors to follow. */
export async function publishCeremonyLive(state: Omit<CeremonyLive, 'updatedAt'>) {
  await setDoc(liveRef(), { ...state, updatedAt: serverTimestamp() }, { merge: true });
}

/** Subscribe to the live beat. Returns the unsubscribe function. */
export function watchCeremonyLive(cb: (live: CeremonyLive | null) => void) {
  return onSnapshot(
    liveRef(),
    (snap) => cb(snap.exists() ? (snap.data() as CeremonyLive) : null),
    () => cb(null),
  );
}
