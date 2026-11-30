// Profile photo upload. The image lands in Cloud Storage at avatars/{userId}/profile
// (a single, fixed path, so a re-upload overwrites the old one), and its download URL is
// written to the user doc's photoURL — which the existing self-update rule already permits.
// Storage rules (storage.rules) restrict writes to the owner.

import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './firebase';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB — mirrored in storage.rules

function avatarRef(userId: string) {
  return ref(storage, `avatars/${userId}/profile`);
}

/** Upload (or replace) the student's profile photo; returns the new download URL. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  if (file.size > MAX_BYTES) throw new Error('That image is larger than 5 MB. Please choose a smaller one.');
  const r = avatarRef(userId);
  await uploadBytes(r, file, { contentType: file.type });
  const url = await getDownloadURL(r);
  await updateDoc(doc(db, 'users', userId), { photoURL: url });
  return url;
}

/** Remove the student's profile photo (falls back to their initials medallion). */
export async function removeAvatar(userId: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId), { photoURL: deleteField() });
  await deleteObject(avatarRef(userId)).catch(() => undefined); // best-effort; the doc is the source of truth
}
