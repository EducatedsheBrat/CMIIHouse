// Student self-service writes to their OWN profile. Firestore rules enforce that
// the caller owns users/{userId} and may touch only these fields; these helpers
// clean the data so the write matches what the rules allow.

import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { PROFILE_LIMITS, SELF_BADGE_IDS, isProfileVisibility, type ProfileVisibility } from './constants';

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

/** A student marks their own presence at the ceremony ("I'm here"). */
export async function setMyCheckIn(userId: string, present: boolean) {
  await updateDoc(doc(db, 'users', userId), {
    checkedIn: present,
    checkedInAt: present ? serverTimestamp() : null,
  });
}
