// Opportunity-board writes. Faculty, admins, and den leaders create posts; the poster (or an
// admin) edits or deletes their own. Firestore rules (posts/*) enforce who may write and the
// field shapes; these helpers clean the data to match (undefined/empty optionals are omitted,
// since Firestore rejects undefined and the rules cap each field).

import { addDoc, collection, deleteDoc, doc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { POST_LIMITS, type PostType } from './constants';
import type { AppUser } from './types';

export interface PostInput {
  type: PostType;
  title: string;
  description: string;
  link?: string;
  contactEmail?: string;
  deadline?: Date | null;
}

/** Create a board post attributed to `author`. */
export async function createPost(author: AppUser, input: PostInput): Promise<void> {
  const data: Record<string, unknown> = {
    type: input.type,
    title: input.title.trim().slice(0, POST_LIMITS.title),
    description: input.description.trim().slice(0, POST_LIMITS.description),
    postedBy: author.id,
    postedByName: author.displayName,
    createdAt: serverTimestamp(),
  };
  if (author.houseId) data.postedByHouse = author.houseId;
  const link = input.link?.trim();
  if (link) data.link = link.slice(0, POST_LIMITS.link);
  const email = input.contactEmail?.trim();
  if (email) data.contactEmail = email.slice(0, POST_LIMITS.email);
  if (input.deadline) data.deadline = Timestamp.fromDate(input.deadline);
  await addDoc(collection(db, 'posts'), data);
}

/** Edit an existing post. Optional fields set to blank/null are cleared. */
export async function updatePost(postId: string, input: PostInput): Promise<void> {
  const data: Record<string, unknown> = {
    type: input.type,
    title: input.title.trim().slice(0, POST_LIMITS.title),
    description: input.description.trim().slice(0, POST_LIMITS.description),
    link: input.link?.trim() ? input.link.trim().slice(0, POST_LIMITS.link) : null,
    contactEmail: input.contactEmail?.trim() ? input.contactEmail.trim().slice(0, POST_LIMITS.email) : null,
    deadline: input.deadline ? Timestamp.fromDate(input.deadline) : null,
    updatedAt: serverTimestamp(),
  };
  await updateDoc(doc(db, 'posts', postId), data);
}

export async function deletePost(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'posts', postId));
}
