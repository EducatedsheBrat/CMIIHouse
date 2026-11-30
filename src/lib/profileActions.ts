// Student self-service writes to their OWN profile. Firestore rules enforce that
// the caller owns users/{userId} and may touch only these fields; these helpers
// clean the data so the write matches what the rules allow.

import { doc, getDoc, serverTimestamp, setDoc, updateDoc, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { PROFILE_LIMITS, SELF_BADGE_IDS, isProfileVisibility, type ProfileVisibility } from './constants';
import type { AppUser, ContactCard, PublicProfile } from './types';

/** Adapt a public profile to the AppUser shape that MemberProfileCard (and its Connect/Message/
 *  Contact controls) expects. Only shareable fields are present; the rest are inert defaults. */
export function publicProfileToUser(p: PublicProfile): AppUser {
  return {
    id: p.id,
    email: p.id,
    displayName: p.displayName,
    role: 'student',
    houseId: p.houseId,
    sorted: true,
    sortedAt: null,
    seasonId: '',
    totalPoints: 0,
    major: p.major,
    classYear: p.classYear,
    pantherId: null,
    phone: null,
    checkedIn: false,
    checkedInAt: null,
    bio: p.bio,
    skillsSoftware: p.skillsSoftware ?? [],
    skillsHardware: p.skillsHardware ?? [],
    badges: p.badges ?? [],
    selfBadges: p.selfBadges ?? [],
    profileVisibility: 'app',
    authLinked: true,
    lobbyState: false,
    leader: p.leader,
    createdAt: null as unknown as Timestamp,
    photoURL: p.photoURL,
  };
}

export interface ProfilePatch {
  bio?: string;
  skillsSoftware?: string[];
  skillsHardware?: string[];
  selfBadges?: string[];
  profileVisibility?: ProfileVisibility;
}

/** Trim, drop blanks, cap length, de-dupe case-insensitively (keeping first spelling). */
function normalizeTags(tags: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = (raw ?? '').trim().slice(0, PROFILE_LIMITS.skillTag);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= PROFILE_LIMITS.skills) break;
  }
  return out;
}

/** Updates the signed-in student's own profile. `userId` is their users/{email} key. */
export async function updateMyProfile(userId: string, patch: ProfilePatch) {
  const clean: Record<string, unknown> = {};
  if (patch.bio !== undefined) clean.bio = patch.bio.trim().slice(0, PROFILE_LIMITS.bio) || null;
  if (patch.skillsSoftware !== undefined) clean.skillsSoftware = normalizeTags(patch.skillsSoftware);
  if (patch.skillsHardware !== undefined) clean.skillsHardware = normalizeTags(patch.skillsHardware);
  if (patch.selfBadges !== undefined) {
    const self = new Set(SELF_BADGE_IDS);
    clean.selfBadges = Array.from(new Set(patch.selfBadges.filter((id) => self.has(id)))).slice(0, PROFILE_LIMITS.selfBadges);
  }
  if (patch.profileVisibility !== undefined && isProfileVisibility(patch.profileVisibility)) {
    clean.profileVisibility = patch.profileVisibility;
  }
  if (Object.keys(clean).length === 0) return;
  await updateDoc(doc(db, 'users', userId), clean);
}

const CONTACT_LIMITS = { email: 120, phone: 40 } as const;

/** Read a student's shared contact card. Returns null when there is none or the caller
 *  isn't permitted (not self/staff/an accepted connection) — a denied read is not an error here. */
export async function getContactCard(userId: string): Promise<ContactCard | null> {
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'contact', 'card'));
    if (!snap.exists()) return null;
    const d = snap.data() as ContactCard;
    if (!d.email && !d.phone) return null;
    return d;
  } catch {
    return null; // permission-denied for a non-connection — simply "no contact to show"
  }
}

/** The signed-in student sets what contact, if any, their accepted connections may see.
 *  Pass empty/blank for a field to stop sharing it. Overwrites the card. */
export async function updateMyContact(userId: string, patch: { email?: string; phone?: string }) {
  const card: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const email = (patch.email ?? '').trim().slice(0, CONTACT_LIMITS.email);
  const phone = (patch.phone ?? '').trim().slice(0, CONTACT_LIMITS.phone);
  if (email) card.email = email;
  if (phone) card.phone = phone;
  await setDoc(doc(db, 'users', userId, 'contact', 'card'), card);
}

/** The shareable subset of a student, for the app-wide People directory (no email/phone/pantherId). */
export function buildPublicProfile(user: AppUser): PublicProfile {
  const p: PublicProfile = {
    id: user.id,
    displayName: user.displayName,
    houseId: user.houseId,
    major: user.major,
    classYear: user.classYear,
    bio: user.bio,
    skillsSoftware: user.skillsSoftware ?? [],
    skillsHardware: user.skillsHardware ?? [],
    badges: user.badges ?? [],
    selfBadges: user.selfBadges ?? [],
    leader: user.leader ?? false,
  };
  if (user.photoURL) p.photoURL = user.photoURL;
  return p;
}

/** Writes the student's public-directory projection. Called by ProfileSync whenever their own
 *  record changes, so staff-made edits (house, badges, name) heal on the student's next visit. */
export async function syncPublicProfile(user: AppUser): Promise<void> {
  await setDoc(doc(db, 'profiles', user.id), { ...buildPublicProfile(user), updatedAt: serverTimestamp() });
}

/** A student marks their own presence at the ceremony ("I'm here"). */
export async function setMyCheckIn(userId: string, present: boolean) {
  await updateDoc(doc(db, 'users', userId), {
    checkedIn: present,
    checkedInAt: present ? serverTimestamp() : null,
  });
}
