// Admin-only write operations. Firestore security rules enforce the admin role;
// these helpers keep the multi-document updates consistent.

import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { HOUSES, HOUSE_IDS, isCategoryKey, isHouseId, isJourneyGroup, PROFILE_LIMITS, STAFF_BADGE_IDS, userKey, type HouseId, type Role } from './constants';
import { topThree } from './leaders';
import type { AppUser, HouseStanding, Season } from './types';
import {
  SEED_ADMIN,
  SEED_FACULTY,
  SEED_POINTS,
  SEED_STUDENTS,
  SEED_UNSORTED,
  seedHouses,
  seedPointDate,
  seedSeason,
  tallyPoints,
} from './seedData';

/** Runs writes in batches under Firestore's 500-operation limit. */
async function chunkedWrites<T>(items: T[], write: (batch: WriteBatch, item: T) => void, size = 400) {
  for (let i = 0; i < items.length; i += size) {
    const batch = writeBatch(db);
    items.slice(i, i + size).forEach((item) => write(batch, item));
    await batch.commit();
  }
}

// ---------- Seasons ----------

export async function createSeason(input: { id: string; name: string; startDate: Date; endDate: Date; createdBy: string }) {
  const ref = doc(db, 'seasons', input.id);
  if ((await getDoc(ref)).exists()) throw new Error(`A season with id "${input.id}" already exists.`);
  const batch = writeBatch(db);
  batch.set(ref, {
    name: input.name,
    status: 'closed',
    startDate: Timestamp.fromDate(input.startDate),
    endDate: Timestamp.fromDate(input.endDate),
    createdBy: input.createdBy,
  });
  await batch.commit();
}

async function currentStandings(seasonId: string): Promise<HouseStanding[]> {
  const snap = await getDocs(collection(db, 'houses'));
  return snap.docs
    .filter((d) => d.data().seasonId === seasonId)
    .map((d) => ({ houseId: d.id as HouseId, totalPoints: d.data().totalPoints ?? 0 }))
    .sort((a, b) => b.totalPoints - a.totalPoints);
}

/** Renames a season's journey (e.g. "LeaderQuest"). The id (academic year) never changes. */
export async function renameSeason(seasonId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Give the season a name.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'seasons', seasonId), { name: trimmed });
  await batch.commit();
}

export async function closeSeason(seasonId: string) {
  const finalStandings = await currentStandings(seasonId);
  const batch = writeBatch(db);
  batch.update(doc(db, 'seasons', seasonId), { status: 'closed', finalStandings, closedAt: serverTimestamp() });
  await batch.commit();
}

/**
 * Makes a season the active one: closes any other active season (saving its final
 * standings), moves every house and member into the new season, and recomputes
 * totals from that season's existing awards (zero for a brand-new season).
 */
export async function activateSeason(seasonId: string) {
  const seasons = await getDocs(collection(db, 'seasons'));
  for (const s of seasons.docs) {
    if (s.id !== seasonId && s.data().status === 'active') await closeSeason(s.id);
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'seasons', seasonId), { status: 'active' });
  await batch.commit();

  const users = await getDocs(collection(db, 'users'));
  await chunkedWrites(users.docs, (b, u) => b.update(u.ref, { seasonId }));
  await recomputeSeasonTotals(seasonId, true);
}

/** Rebuilds denormalized totals from the points collection. */
export async function recomputeSeasonTotals(seasonId: string, moveHouses = false) {
  const [pointsSnap, housesSnap, usersSnap] = await Promise.all([
    getDocs(query(collection(db, 'points'), where('seasonId', '==', seasonId))),
    getDocs(collection(db, 'houses')),
    getDocs(query(collection(db, 'users'), where('seasonId', '==', seasonId))),
  ]);
  const { byStudent, byHouse } = tallyPoints(
    pointsSnap.docs.map((d) => ({ studentId: d.data().studentId, houseId: d.data().houseId, amount: d.data().amount })),
  );

  const houseDocs = housesSnap.docs.filter((d) => moveHouses || d.data().seasonId === seasonId);
  const students = usersSnap.docs
    .filter((u) => u.data().role === 'student' && isHouseId(u.data().houseId))
    .map((u) => ({ id: u.id, houseId: u.data().houseId as string, displayName: u.data().displayName as string, totalPoints: byStudent.get(u.id) ?? 0 }));
  await chunkedWrites(houseDocs, (b, h) =>
    b.update(h.ref, {
      seasonId,
      totalPoints: byHouse.get(h.id) ?? 0,
      topStudents: topThree(students.filter((s) => s.houseId === h.id)),
    }),
  );
  await chunkedWrites(usersSnap.docs, (b, u) => b.update(u.ref, { totalPoints: byStudent.get(u.id) ?? 0 }));
}

/**
 * Brings a house's public top-3 list and captain back in line with its roster. Call it after
 * anything that changes who is in the house or lowers a score. Cheap: one house read plus one
 * query. Safe for faculty (the rules allow exactly these two fields).
 */
export async function syncHouse(houseId: HouseId) {
  const houseRef = doc(db, 'houses', houseId);
  const [houseSnap, members] = await Promise.all([
    getDoc(houseRef),
    getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('houseId', '==', houseId))),
  ]);
  if (!houseSnap.exists()) return;
  const roster = members.docs.map((d) => ({ id: d.id, displayName: d.data().displayName as string, totalPoints: (d.data().totalPoints as number) ?? 0 }));
  const patch: Record<string, unknown> = { topStudents: topThree(roster) };
  const captain = houseSnap.data().captainId;
  if (typeof captain === 'string' && !roster.some((r) => r.id === captain)) patch.captainId = null;
  await updateDoc(houseRef, patch);
}

/** Admin or faculty: names (or clears, with null) the House Captain. The captain must belong to that house. */
export async function setCaptain(houseId: HouseId, studentId: string | null) {
  await updateDoc(doc(db, 'houses', houseId), { captainId: studentId });
}

// ---------- People ----------

export interface NewUser {
  email: string;
  displayName: string;
  role: Role;
  houseId: HouseId | null;
  major?: string | null;
  classYear?: string | null;
  pantherId?: string | null;
  phone?: string | null;
  /** Labels a bulk-imported batch so it can be removed later without touching anyone else. */
  importTag?: string | null;
}

function userDoc(u: NewUser, seasonId: string) {
  const id = userKey(u.email);
  const sorted = u.role === 'student' && !!u.houseId;
  return {
    id,
    data: {
      email: id,
      displayName: u.displayName.trim(),
      role: u.role,
      houseId: u.houseId,
      sorted,
      sortedAt: sorted ? serverTimestamp() : null,
      seasonId,
      totalPoints: 0,
      major: u.major?.trim() || null,
      classYear: u.classYear?.trim() || null,
      pantherId: u.pantherId?.trim() || null,
      phone: u.phone?.trim() || null,
      importTag: u.importTag?.trim() || null,
      authLinked: false,
      lobbyState: u.role === 'student' && !sorted,
      createdAt: serverTimestamp(),
    },
  };
}

export async function addUser(u: NewUser, seasonId: string) {
  const { id, data } = userDoc(u, seasonId);
  const ref = doc(db, 'users', id);
  if ((await getDoc(ref)).exists()) throw new Error(`${id} is already on the house rolls.`);
  const batch = writeBatch(db);
  batch.set(ref, data);
  if (u.role !== 'student' && u.houseId) {
    batch.update(doc(db, 'houses', u.houseId), { advisors: arrayUnion(id) });
  }
  await batch.commit();
}

/** Adds one unsorted student — they get a house at the sorting ceremony. */
export function addStudent(name: string, email: string, seasonId: string, major?: string | null, classYear?: string | null) {
  return addUser({ email, displayName: name, role: 'student', houseId: null, major, classYear }, seasonId);
}

/** Bulk-creates unsorted students. Emails already on the rolls are skipped. */
export async function importStudents(
  rows: Array<{ name: string; email: string; major?: string | null; classYear?: string | null; pantherId?: string | null; phone?: string | null }>,
  seasonId: string,
  existingIds: Set<string>,
  importTag?: string | null,
) {
  const fresh = rows.filter((r) => !existingIds.has(userKey(r.email)));
  await chunkedWrites(fresh, (b, r) => {
    const { id, data } = userDoc(
      { email: r.email, displayName: r.name, role: 'student', houseId: null, major: r.major, classYear: r.classYear, pantherId: r.pantherId, phone: r.phone, importTag },
      seasonId,
    );
    b.set(doc(db, 'users', id), data);
  });
  return { created: fresh.length, skipped: rows.length - fresh.length };
}

/** Admin edit of a student's roster details (name, class, major). Empty strings clear a field. */
export async function updateStudentFields(
  id: string,
  patch: { displayName?: string; classYear?: string | null; major?: string | null; pantherId?: string | null; phone?: string | null },
) {
  const clean: Record<string, unknown> = {};
  if (patch.displayName !== undefined) {
    const name = patch.displayName.trim();
    if (!name) throw new Error('A student needs a name.');
    clean.displayName = name;
  }
  if (patch.classYear !== undefined) clean.classYear = patch.classYear?.trim() || null;
  if (patch.major !== undefined) clean.major = patch.major?.trim() || null;
  if (patch.pantherId !== undefined) clean.pantherId = patch.pantherId?.trim() || null;
  if (patch.phone !== undefined) clean.phone = patch.phone?.trim() || null;
  if (Object.keys(clean).length === 0) return;
  await updateDoc(doc(db, 'users', id), clean);
}

/**
 * Direct assignment (transfers, late adds, corrections) — bypasses the ceremony but still
 * marks the student sorted. If they already earned points this season, those awards move
 * with them and both house totals are adjusted.
 */
export async function assignHouse(student: AppUser, houseId: HouseId) {
  if (student.houseId === houseId && student.sorted) return { moved: 0 };
  const from = student.houseId;

  // Resolve the active season from the destination house rather than the (possibly stale) user field,
  // so the award query below always matches the points that were written for the live season.
  const houseSnap = await getDoc(doc(db, 'houses', houseId));
  const seasonId = (houseSnap.exists() ? (houseSnap.data().seasonId as string | undefined) : undefined) ?? student.seasonId;

  // The student's award history for this season. Re-tagging each record's houseId makes their points —
  // and every per-house / per-category view that reads the award log — follow them to the new house.
  const pointsSnap =
    from && seasonId
      ? await getDocs(query(collection(db, 'points'), where('studentId', '==', student.id), where('seasonId', '==', seasonId)))
      : null;
  const awards = pointsSnap?.docs ?? [];
  const moved = awards.reduce((sum, d) => sum + (d.data().amount ?? 0), 0);

  await updateDoc(doc(db, 'users', student.id), { houseId, sorted: true, sortedAt: serverTimestamp(), lobbyState: false });

  if (from && from !== houseId && awards.length > 0) {
    await chunkedWrites(awards, (b, d) => b.update(d.ref, { houseId }));
  }

  // Rebuild house and student totals from the award log — the single source of truth — so a move is always
  // consistent and any prior increment drift is healed in the same pass.
  if (seasonId) await recomputeSeasonTotals(seasonId);
  else {
    if (from && isHouseId(from)) await syncHouse(from);
    await syncHouse(houseId);
  }
  // recomputeSeasonTotals refreshes totals + top-3; syncHouse also clears a captain who just left.
  if (seasonId && from && isHouseId(from) && from !== houseId) await syncHouse(from);
  return { moved };
}

/** Admin: return a sorted student to the lobby (unsorted). Their season points leave their house's
 *  tally; re-sorting (ceremony or Assign a house) starts them fresh in the new house. */
export async function unsortStudent(student: AppUser) {
  const from = student.houseId;
  const moved = from && student.totalPoints > 0 ? student.totalPoints : 0;

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', student.id), { houseId: null, sorted: false, sortedAt: null, lobbyState: true });
  if (from && isHouseId(from) && moved > 0) batch.update(doc(db, 'houses', from), { totalPoints: increment(-moved) });
  await batch.commit();

  if (from && isHouseId(from)) await syncHouse(from);
  return { moved };
}

export async function setAdvisorHouse(user: AppUser, houseId: HouseId | null) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', user.id), { houseId });
  for (const id of HOUSE_IDS) {
    batch.update(doc(db, 'houses', id), { advisors: id === houseId ? arrayUnion(user.id) : arrayRemove(user.id) });
  }
  await batch.commit();
}

export async function setUserRole(user: AppUser, role: Role) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', user.id), { role });
  await batch.commit();
}

/**
 * Change a member's role AND clean up the fields that differ between a student and staff, so
 * neither state is left inconsistent:
 *  - → student: reset to a fresh, unsorted lobby student for the active season, and drop any
 *    advisor-house memberships. (The rules treat ANY user with a houseId as a sorted student with
 *    house-roster + DM access, so a demoted advisor MUST lose their houseId — otherwise they keep
 *    silent student access to that house.)
 *  - → staff (faculty/admin/viewer): leave the roster and any house behind so they aren't counted
 *    as a player; if they were a sorted student with points, pull those points out of the house total.
 * Use this for promote/demote; `setUserRole` only flips the bare role field.
 */
export async function changeRole(user: AppUser, role: Role, seasonId: string) {
  if (user.role === role) return;
  const ref = doc(db, 'users', user.id);
  const batch = writeBatch(db);

  // → student (demote): a fresh, unsorted lobby student for the active season; drop advisor memberships.
  if (role === 'student') {
    batch.update(ref, {
      role: 'student',
      houseId: null,
      sorted: false,
      sortedAt: null,
      lobbyState: true,
      totalPoints: 0,
      seasonId: seasonId || user.seasonId || '',
      pendingRole: deleteField(),
    });
    for (const id of HOUSE_IDS) batch.update(doc(db, 'houses', id), { advisors: arrayRemove(user.id) });
    await batch.commit();
    return;
  }

  // student → staff (promote): leave the roster/house behind so they aren't counted as a player;
  // pull any points they earned back out of the house total, then heal the house's top-3.
  if (user.role === 'student') {
    const leavingHouse = isHouseId(user.houseId) ? user.houseId : null;
    batch.update(ref, {
      role,
      houseId: null,
      sorted: false,
      sortedAt: null,
      lobbyState: false,
      totalPoints: 0,
      pendingRole: deleteField(),
    });
    if (leavingHouse && user.totalPoints > 0) {
      batch.update(doc(db, 'houses', leavingHouse), { totalPoints: increment(-user.totalPoints) });
    }
    await batch.commit();
    if (leavingHouse) await syncHouse(leavingHouse);
    return;
  }

  // staff → staff (faculty ↔ admin ↔ read-only): just change the role; keep their advisor house.
  batch.update(ref, { role });
  await batch.commit();
}

export async function setLeader(user: AppUser, leader: boolean) {
  await updateDoc(doc(db, 'users', user.id), { leader });
}

/** Approve a self-registered faculty/staff request: promote to faculty and clear the pending flag. */
export async function approveFacultyRequest(user: AppUser, role: 'faculty' | 'admin' | 'viewer' = 'faculty') {
  await updateDoc(doc(db, 'users', user.id), { role, pendingRole: deleteField(), lobbyState: false });
}

/** Decline a faculty/staff request: keep the account, but make it an ordinary (lobby) student. */
export async function declineFacultyRequest(user: AppUser) {
  await updateDoc(doc(db, 'users', user.id), { pendingRole: deleteField(), lobbyState: true });
}

/** Faculty/admin: mark a student present (or not) for the ceremony. */
export async function setCheckedIn(user: AppUser, checkedIn: boolean) {
  await updateDoc(doc(db, 'users', user.id), { checkedIn, checkedInAt: checkedIn ? serverTimestamp() : null });
}

/**
 * Admin sets the standard point amounts shown as quick-pick chips on the Award screen,
 * per category. Values are de-duped positive integers, sorted, capped at 8 per category.
 */
export async function setAwardPresets(presets: Record<string, number[]>, rates: Record<string, number> = {}) {
  const cleaned: Record<string, number[]> = {};
  for (const [key, arr] of Object.entries(presets)) {
    cleaned[key] = Array.from(new Set(arr.filter((n) => Number.isInteger(n) && n > 0 && n <= 100000)))
      .sort((a, b) => a - b)
      .slice(0, 8);
  }
  const cleanedRates: Record<string, number> = {};
  for (const [key, r] of Object.entries(rates)) {
    cleanedRates[key] = Number.isInteger(r) && r > 0 && r <= 100000 ? r : 0;
  }
  await setDoc(doc(db, 'config', 'awardPresets'), { presets: cleaned, rates: cleanedRates }, { merge: true });
}

/**
 * Admin sets the Journey Map award items (named, fixed-rate actions shown
 * alongside the categories on the Award screen). Rows are validated, de-duped
 * by id, and capped at 40.
 */
export async function setJourneyItems(
  items: Array<{ id: string; label: string; group: string; rate: number; unit: string; category: string }>,
) {
  const cleaned: Array<{ id: string; label: string; group: string; rate: number; unit: string; category: string }> = [];
  const seen = new Set<string>();
  for (const it of items) {
    const id = String(it.id ?? '').trim().slice(0, 60);
    const label = String(it.label ?? '').trim().slice(0, 60);
    const rate = Number.isInteger(it.rate) && it.rate > 0 && it.rate <= 100000 ? it.rate : 0;
    if (!id || !label || !rate || seen.has(id) || !isCategoryKey(it.category)) continue;
    seen.add(id);
    cleaned.push({
      id,
      label,
      group: isJourneyGroup(it.group) ? it.group : 'points',
      rate,
      unit: String(it.unit ?? 'unit').trim().slice(0, 24) || 'unit',
      category: it.category,
    });
    if (cleaned.length >= 40) break;
  }
  await setDoc(doc(db, 'config', 'journeyItems'), { items: cleaned }, { merge: true });
}

/**
 * Staff grant/revoke a student's academic badges (all-A's, GPA, honor roll…).
 * Only catalog ids marked `grant: 'staff'` are written; anything else is dropped.
 */
export async function setAcademicBadges(userId: string, badgeIds: string[]) {
  const staff = new Set(STAFF_BADGE_IDS);
  const ids = Array.from(new Set(badgeIds.filter((id) => staff.has(id)))).slice(0, PROFILE_LIMITS.badges);
  await updateDoc(doc(db, 'users', userId), { badges: ids });
}

export async function removeUser(user: AppUser) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', user.id));
  if (user.role !== 'student') {
    for (const id of HOUSE_IDS) batch.update(doc(db, 'houses', id), { advisors: arrayRemove(user.id) });
  }
  await batch.commit();
  if (user.role === 'student' && isHouseId(user.houseId)) await syncHouse(user.houseId);
}

// ---------- Setup ----------

/** Creates the four house documents for a season if they don't exist yet. */
export async function ensureHouses(seasonId: string) {
  const snap = await getDocs(collection(db, 'houses'));
  const existing = new Set(snap.docs.map((d) => d.id));
  const batch = writeBatch(db);
  for (const id of HOUSE_IDS) {
    if (existing.has(id)) continue;
    const { icon: _icon, pantherPose: _pose, ...meta } = HOUSES[id];
    batch.set(doc(db, 'houses', id), { ...meta, totalPoints: 0, seasonId, advisors: [], captainId: null, topStudents: [] });
  }
  await batch.commit();
}

/**
 * Loads the demo roster (16 sorted students, 8 unsorted, 3 faculty, 10 awards) into the active season,
 * creating the 2026-2027 season and houses if needed. Safe to run more than once.
 * Creates Firestore records only — use the seed script to create demo sign-in accounts.
 */
export async function loadDemoData(activeSeason: Season | null) {
  const now = new Date();
  let seasonId = activeSeason?.id;

  if (!seasonId) {
    const s = seedSeason(now);
    seasonId = s.id;
    const batch = writeBatch(db);
    batch.set(doc(db, 'seasons', s.id), {
      name: s.name,
      status: 'active',
      startDate: Timestamp.fromDate(s.startDate),
      endDate: Timestamp.fromDate(s.endDate),
      createdBy: s.createdBy,
    });
    await batch.commit();
  }

  const housesSnap = await getDocs(collection(db, 'houses'));
  const existingHouses = new Set(housesSnap.docs.map((d) => d.id));
  const houseBatch = writeBatch(db);
  for (const h of seedHouses(seasonId, [...SEED_FACULTY, SEED_ADMIN])) {
    const { id, icon: _icon, pantherPose: _pose, advisors, ...rest } = h;
    const ref = doc(db, 'houses', id);
    if (existingHouses.has(id)) houseBatch.update(ref, { seasonId, advisors: arrayUnion(...advisors) });
    else houseBatch.set(ref, { ...rest, seasonId, advisors });
  }
  await houseBatch.commit();

  const usersSnap = await getDocs(collection(db, 'users'));
  const existingUsers = new Set(usersSnap.docs.map((d) => d.id));
  const people = [...SEED_STUDENTS, ...SEED_UNSORTED, ...SEED_FACULTY, SEED_ADMIN].filter((p) => !existingUsers.has(userKey(p.email)));
  await chunkedWrites(people, (b, p) => {
    const { id, data } = userDoc(p, seasonId);
    b.set(doc(db, 'users', id), data);
  });

  const names = new Map([...SEED_STUDENTS, ...SEED_FACULTY, SEED_ADMIN].map((p) => [p.email, p]));
  await chunkedWrites(SEED_POINTS, (b, p) => {
    const student = names.get(p.studentEmail)!;
    b.set(doc(db, 'points', `${seasonId}-${p.id}`), {
      studentId: p.studentEmail,
      studentName: student.displayName,
      houseId: student.houseId,
      seasonId,
      category: p.category,
      amount: p.amount,
      note: p.note,
      awardedBy: p.awardedBy,
      awardedByName: names.get(p.awardedBy)?.displayName ?? p.awardedBy,
      awardedAt: Timestamp.fromDate(seedPointDate(p, now)),
    });
  });

  await recomputeSeasonTotals(seasonId);
  return { seasonId, peopleCreated: people.length, pointsWritten: SEED_POINTS.length };
}
