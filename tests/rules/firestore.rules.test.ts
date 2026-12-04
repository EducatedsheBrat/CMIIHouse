// Security rules tests — run with `npm run test:rules` (starts the Firestore emulator).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  deleteField,
  doc,
  collection,
  getDoc,
  getDocs,
  query,
  runTransaction,
  where,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

const SEASON = '2026-2027';
const ADMIN = 'admin@gsu.edu';
const FACULTY = 'prof@gsu.edu';
const STUDENT = 'student@student.gsu.edu';
const OTHER_STUDENT = 'other@student.gsu.edu';
const NEW_STUDENT = 'new.arrival@student.gsu.edu';
const HOUSEMATE = 'housemate@student.gsu.edu';

let env: RulesTestEnvironment;

function as(email: string, opts: { verified?: boolean } = {}): Firestore {
  return env
    .authenticatedContext(`uid-${email}`, { email, email_verified: opts.verified ?? true })
    .firestore() as unknown as Firestore;
}

function anon(): Firestore {
  return env.unauthenticatedContext().firestore() as unknown as Firestore;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-leaderquest-rules',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const user = (email: string, role: string, houseId: string | null) =>
      setDoc(doc(db, 'users', email), { email, displayName: email, role, houseId, seasonId: SEASON, totalPoints: 0 });
    await setDoc(doc(db, 'seasons', SEASON), { name: 'LeaderQuest', status: 'active' });
    await setDoc(doc(db, 'seasons', '2025-2026'), { name: 'Old', status: 'closed' });
    await setDoc(doc(db, 'config', 'awardPresets'), { presets: { academic: [10, 25] } });
    await setDoc(doc(db, 'users', STUDENT, 'notifications', 'n1'), { type: 'award', title: '+10 points', read: false, createdAt: serverTimestamp() });
    await setDoc(doc(db, 'houses', 'lumina'), { name: 'Lumina', totalPoints: 100, seasonId: SEASON, advisors: [] });
    await setDoc(doc(db, 'houses', 'doron'), { name: 'Doron', totalPoints: 0, seasonId: SEASON, advisors: [] });
    await user(ADMIN, 'admin', null);
    await user(FACULTY, 'faculty', 'lumina');
    await user(STUDENT, 'student', 'lumina');
    await user(OTHER_STUDENT, 'student', 'doron');
    await user(HOUSEMATE, 'student', 'lumina');
    await setDoc(doc(db, 'users', NEW_STUDENT), {
      email: NEW_STUDENT, displayName: 'New Arrival', role: 'student', houseId: null, sorted: false, lobbyState: true, sortedAt: null, seasonId: SEASON, totalPoints: 0,
    });
  });
});

/** The same transaction the app runs in usePoints.awardPoints. */
function award(
  db: Firestore,
  opts: { studentId?: string; houseId?: string; amount?: number; category?: string; bump?: number; bumpHouse?: number; skipHouse?: boolean; seasonId?: string; awardedBy?: string; id?: string } = {},
) {
  const studentId = opts.studentId ?? STUDENT;
  const houseId = opts.houseId ?? 'lumina';
  const amount = opts.amount ?? 75;
  const pointRef = doc(db, 'points', opts.id ?? `p-${Math.random().toString(36).slice(2)}`);
  return runTransaction(db, async (tx) => {
    const s = await tx.get(doc(db, 'users', studentId));
    const h = await tx.get(doc(db, 'houses', houseId));
    tx.set(pointRef, {
      studentId,
      studentName: 'Student',
      houseId,
      seasonId: opts.seasonId ?? SEASON,
      category: opts.category ?? 'academic',
      amount,
      note: 'Great work',
      awardedBy: opts.awardedBy ?? FACULTY,
      awardedByName: 'Prof',
      awardedAt: serverTimestamp(),
    });
    tx.update(doc(db, 'users', studentId), { totalPoints: (s.data()?.totalPoints ?? 0) + (opts.bump ?? amount), lastPointId: pointRef.id });
    if (!opts.skipHouse) {
      tx.update(doc(db, 'houses', houseId), { totalPoints: (h.data()?.totalPoints ?? 0) + (opts.bumpHouse ?? amount), lastPointId: pointRef.id });
    }
  });
}

describe('public access', () => {
  it('anyone can read houses and seasons (kiosk)', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'houses', 'lumina')));
    await assertSucceeds(getDoc(doc(anon(), 'seasons', SEASON)));
  });

  it('anonymous visitors cannot read users or points', async () => {
    await assertFails(getDoc(doc(anon(), 'users', STUDENT)));
    await assertFails(getDoc(doc(anon(), 'points', 'x')));
  });

  it('nobody but admins can write houses directly', async () => {
    await assertFails(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { totalPoints: 9999 }));
    await assertFails(updateDoc(doc(as(STUDENT), 'houses', 'lumina'), { name: 'Hacked' }));
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'houses', 'lumina'), { motto: 'Vision & Light' }));
  });
});

describe('domain restriction', () => {
  it('staff with verified emails can read the roster', async () => {
    await assertSucceeds(getDoc(doc(as(FACULTY), 'users', OTHER_STUDENT)));
  });

  it('a Gmail account NOT on the roster can only check its own doc', async () => {
    await assertSucceeds(getDoc(doc(as('stranger@gmail.com'), 'users', 'stranger@gmail.com')));
    await assertFails(getDoc(doc(as('stranger@gmail.com'), 'users', STUDENT)));
    await assertFails(setDoc(doc(as('stranger@gmail.com'), 'seasons', 'x'), { status: 'active' }));
  });

  it('a Gmail account an admin has added as staff can read the roster', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users', 'invited@gmail.com'), { role: 'faculty', email: 'invited@gmail.com' }));
    await assertSucceeds(getDoc(doc(as('invited@gmail.com'), 'users', STUDENT)));
  });

  it('an unverified email cannot impersonate an admin', async () => {
    await assertFails(getDoc(doc(as(ADMIN, { verified: false }), 'users', STUDENT)));
    await assertFails(setDoc(doc(as(ADMIN, { verified: false }), 'seasons', 'x'), { status: 'active' }));
  });

  it('someone not on the rolls can check for their own doc but not read others', async () => {
    await assertSucceeds(getDoc(doc(as('newbie@gsu.edu'), 'users', 'newbie@gsu.edu')));
    await assertFails(getDoc(doc(as('newbie@gsu.edu'), 'users', STUDENT)));
  });
});

describe('read-only admin (viewer)', () => {
  const VIEWER = 'viewer@gsu.edu';
  beforeEach(async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users', VIEWER), { email: VIEWER, displayName: 'Viewer', role: 'viewer', houseId: null, seasonId: SEASON, totalPoints: 0 }),
    );
  });

  it('can read the roster and points', async () => {
    await assertSucceeds(getDoc(doc(as(VIEWER), 'users', STUDENT)));
  });

  it('cannot write anything', async () => {
    await assertFails(updateDoc(doc(as(VIEWER), 'users', STUDENT), { houseId: 'doron' }));
    await assertFails(updateDoc(doc(as(VIEWER), 'users', VIEWER), { role: 'admin' }));
    await assertFails(setDoc(doc(as(VIEWER), 'seasons', 'x'), { status: 'active' }));
    await assertFails(updateDoc(doc(as(VIEWER), 'houses', 'lumina'), { totalPoints: 999 }));
  });

  it('an admin can create a viewer', async () => {
    await assertSucceeds(setDoc(doc(as(ADMIN), 'users', 'new.viewer@gsu.edu'), { email: 'new.viewer@gsu.edu', displayName: 'N', role: 'viewer', houseId: null }));
  });
});

describe('users', () => {
  it('students cannot change their own role or points', async () => {
    await assertFails(updateDoc(doc(as(STUDENT), 'users', STUDENT), { role: 'admin' }));
    await assertFails(updateDoc(doc(as(STUDENT), 'users', STUDENT), { totalPoints: 5000 }));
    await assertFails(updateDoc(doc(as(STUDENT), 'users', STUDENT), { houseId: 'doron' }));
  });

  it('members can record their uid and last login', async () => {
    await assertSucceeds(updateDoc(doc(as(STUDENT), 'users', STUDENT), { uid: `uid-${STUDENT}`, lastLoginAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(STUDENT), 'users', STUDENT), { uid: 'someone-else' }));
  });

  it('a student account is linked to its roster entry on first sign-in', async () => {
    await assertSucceeds(updateDoc(doc(as(NEW_STUDENT), 'users', NEW_STUDENT), { uid: `uid-${NEW_STUDENT}`, authLinked: true, lastLoginAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(STUDENT), 'users', STUDENT), { uid: `uid-${STUDENT}`, authLinked: false }));
  });

  it('a student cannot flip their own lobby state, major-less sorting, or captain fields', async () => {
    await assertFails(updateDoc(doc(as(NEW_STUDENT), 'users', NEW_STUDENT), { lobbyState: false }));
    await assertFails(updateDoc(doc(as(NEW_STUDENT), 'users', NEW_STUDENT), { major: 'Anything' }));
  });

  it('only admins can create and delete users, keyed by email', async () => {
    const data = { email: 'new@student.gsu.edu', displayName: 'New', role: 'student', houseId: 'kaizen', seasonId: SEASON, totalPoints: 0 };
    await assertFails(setDoc(doc(as(FACULTY), 'users', 'new@student.gsu.edu'), data));
    await assertFails(setDoc(doc(as(ADMIN), 'users', 'mismatch@student.gsu.edu'), data));
    await assertSucceeds(setDoc(doc(as(ADMIN), 'users', 'new@student.gsu.edu'), data));
    await assertFails(deleteDoc(doc(as(FACULTY), 'users', 'new@student.gsu.edu')));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), 'users', 'new@student.gsu.edu')));
  });
});

describe('sorting ceremony', () => {
  const sort = (db: Firestore, id = NEW_STUDENT, houseId: string | null = 'kaizen') =>
    updateDoc(doc(db, 'users', id), { houseId, sorted: true, sortedAt: serverTimestamp(), lobbyState: false });
  const unsort = (db: Firestore, id = NEW_STUDENT) => updateDoc(doc(db, 'users', id), { houseId: null, sorted: false, sortedAt: null, lobbyState: true });

  it('faculty can sort an unsorted student into a house', async () => {
    await assertSucceeds(sort(as(FACULTY)));
  });

  it('students cannot sort themselves or others', async () => {
    await assertFails(sort(as(NEW_STUDENT)));
    await assertFails(sort(as(STUDENT)));
  });

  it('faculty cannot re-sort a student who already has a house', async () => {
    await assertFails(sort(as(FACULTY), STUDENT, 'doron'));
  });

  it('rejects invalid houses and extra fields', async () => {
    await assertFails(sort(as(FACULTY), NEW_STUDENT, 'slytherin'));
    await assertFails(updateDoc(doc(as(FACULTY), 'users', NEW_STUDENT), { houseId: 'ase', sorted: true, sortedAt: serverTimestamp(), lobbyState: false, totalPoints: 500 }));
    await assertFails(updateDoc(doc(as(FACULTY), 'users', NEW_STUDENT), { houseId: 'ase', sorted: true, sortedAt: new Date(2020, 0, 1), lobbyState: false }));
  });

  it('faculty can undo a fresh sort', async () => {
    await assertSucceeds(sort(as(FACULTY)));
    await assertSucceeds(unsort(as(FACULTY)));
  });

  it('cannot undo a sort once the student has points', async () => {
    await assertSucceeds(sort(as(FACULTY)));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'users', NEW_STUDENT), { totalPoints: 50 }));
    await assertFails(unsort(as(FACULTY)));
  });

  it('cannot undo an old sort', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      updateDoc(doc(ctx.firestore(), 'users', NEW_STUDENT), { houseId: 'ase', sorted: true, sortedAt: new Date(Date.now() - 2 * 3600 * 1000) }),
    );
    await assertFails(unsort(as(FACULTY)));
  });

  it('admins can reassign any student directly', async () => {
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'users', STUDENT), { houseId: 'doron', sorted: true, sortedAt: serverTimestamp() }));
  });

  it('points cannot be awarded to an unsorted student', async () => {
    await assertFails(award(as(FACULTY), { studentId: NEW_STUDENT, houseId: 'lumina' }));
  });
});

describe('awarding points', () => {
  it('faculty can award points in a transaction that bumps both totals', async () => {
    await assertSucceeds(award(as(FACULTY)));
  });

  it('students cannot award points', async () => {
    await assertFails(award(as(STUDENT), { studentId: OTHER_STUDENT, houseId: 'doron', awardedBy: STUDENT }));
  });

  it('points are flat: any positive whole number in any real category', async () => {
    await assertSucceeds(award(as(FACULTY), { amount: 1 }));
    await assertSucceeds(award(as(FACULTY), { amount: 7 }));
    await assertSucceeds(award(as(FACULTY), { category: 'participation', amount: 1000 }));
    await assertSucceeds(award(as(FACULTY), { category: 'challenge', amount: 5 }));
  });

  it('rejects zero, negative, fractional and unknown-category awards', async () => {
    await assertFails(award(as(FACULTY), { amount: 0 }));
    await assertFails(award(as(FACULTY), { amount: -25 }));
    await assertFails(award(as(FACULTY), { amount: 2.5 }));
    await assertFails(award(as(FACULTY), { category: 'bribery', amount: 50 }));
  });

  it('rejects an award whose house total is not bumped', async () => {
    await assertFails(award(as(FACULTY), { skipHouse: true }));
  });

  it('rejects totals bumped by a different amount than the award', async () => {
    await assertFails(award(as(FACULTY), { bump: 500 }));
    await assertFails(award(as(FACULTY), { bumpHouse: 500 }));
  });

  it('rejects awards credited to the wrong house', async () => {
    await assertFails(award(as(FACULTY), { studentId: STUDENT, houseId: 'doron' }));
  });

  it('rejects awards attributed to someone else', async () => {
    await assertFails(award(as(FACULTY), { awardedBy: ADMIN }));
  });

  it('rejects awards in a closed season', async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'houses', 'lumina'), { seasonId: '2025-2026' }));
    await assertFails(award(as(FACULTY), { seasonId: '2025-2026' }));
  });

  it('faculty cannot bump totals without a new award, or reuse an old one', async () => {
    const db = as(FACULTY);
    await assertSucceeds(award(db, { id: 'first' }));
    await assertFails(updateDoc(doc(db, 'houses', 'lumina'), { totalPoints: 10000, lastPointId: 'first' }));
    await assertFails(updateDoc(doc(db, 'users', STUDENT), { totalPoints: 10000, lastPointId: 'first' }));
  });

  it('faculty cannot edit or delete awards; admins can', async () => {
    await assertSucceeds(award(as(FACULTY), { id: 'keep' }));
    await assertFails(updateDoc(doc(as(FACULTY), 'points', 'keep'), { amount: 100 }));
    await assertFails(deleteDoc(doc(as(FACULTY), 'points', 'keep')));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), 'points', 'keep')));
  });

  it('admins can write award batches directly (seeding, corrections)', async () => {
    const db = as(ADMIN);
    const batch = writeBatch(db);
    batch.set(doc(db, 'points', 'seed-1'), { studentId: STUDENT, houseId: 'lumina', seasonId: SEASON, category: 'service', amount: 30, note: '', awardedBy: ADMIN });
    batch.update(doc(db, 'houses', 'lumina'), { totalPoints: 130 });
    await assertSucceeds(batch.commit());
  });
});

describe('student role: lobby and den visibility', () => {
  it('a sorted student can read their own den (queries filtered to their house)', async () => {
    const db = as(STUDENT);
    await assertSucceeds(getDoc(doc(db, 'users', HOUSEMATE)));
    await assertSucceeds(getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('houseId', '==', 'lumina'))));
  });

  it('a sorted student cannot read students of another house, or list the whole roster', async () => {
    const db = as(STUDENT);
    await assertFails(getDoc(doc(db, 'users', OTHER_STUDENT)));
    await assertFails(getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('houseId', '==', 'doron'))));
    await assertFails(getDocs(collection(db, 'users')));
  });

  it('a sorted student cannot read staff records', async () => {
    await assertFails(getDoc(doc(as(STUDENT), 'users', FACULTY)));
    await assertFails(getDoc(doc(as(STUDENT), 'users', ADMIN)));
  });

  it('an unsorted (lobby) student can read only their own document', async () => {
    const db = as(NEW_STUDENT);
    await assertSucceeds(getDoc(doc(db, 'users', NEW_STUDENT)));
    await assertFails(getDoc(doc(db, 'users', STUDENT)));
    await assertFails(getDoc(doc(db, 'users', HOUSEMATE)));
    await assertFails(getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('houseId', '==', 'lumina'))));
  });

  it('students can read houses (leaderboard) and the activity feed once sorted; the lobby sees no points', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'points', 'p1'), { studentId: STUDENT, houseId: 'lumina', seasonId: SEASON, category: 'service', amount: 30, note: '', awardedBy: FACULTY }),
    );
    await assertSucceeds(getDoc(doc(as(STUDENT), 'houses', 'lumina')));
    await assertSucceeds(getDoc(doc(as(STUDENT), 'points', 'p1')));
    await assertSucceeds(getDocs(query(collection(as(STUDENT), 'points'), where('seasonId', '==', SEASON))));
    await assertFails(getDoc(doc(as(NEW_STUDENT), 'points', 'p1')));
  });

  it('an unverified email/password account reads nothing, even its own document', async () => {
    await assertFails(getDoc(doc(as(STUDENT, { verified: false }), 'users', STUDENT)));
    await assertFails(getDoc(doc(as(STUDENT, { verified: false }), 'users', HOUSEMATE)));
  });

  it('students cannot write houses, points, seasons or other users', async () => {
    const db = as(STUDENT);
    await assertFails(updateDoc(doc(db, 'houses', 'lumina'), { captainId: STUDENT }));
    await assertFails(updateDoc(doc(db, 'houses', 'lumina'), { topStudents: [] }));
    await assertFails(updateDoc(doc(db, 'users', HOUSEMATE), { totalPoints: 9999 }));
    await assertFails(setDoc(doc(db, 'points', 'x'), { studentId: STUDENT, houseId: 'lumina', seasonId: SEASON, category: 'academic', amount: 5, note: '', awardedBy: STUDENT }));
    await assertFails(setDoc(doc(db, 'seasons', 'x'), { status: 'active' }));
  });
});

describe('den captain and top students', () => {
  it('faculty and admins can name a captain who belongs to that house', async () => {
    await assertSucceeds(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { captainId: STUDENT }));
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'houses', 'lumina'), { captainId: HOUSEMATE }));
  });

  it('a captain must be a student of that very house', async () => {
    await assertFails(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { captainId: OTHER_STUDENT }));
    await assertFails(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { captainId: NEW_STUDENT }));
    await assertFails(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { captainId: FACULTY }));
  });

  it('the captain can be cleared', async () => {
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'houses', 'lumina'), { captainId: STUDENT }));
    await assertSucceeds(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { captainId: null }));
  });

  it('faculty can refresh the top-3 list but not touch other house fields', async () => {
    const top = [{ id: STUDENT, name: 'S', points: 5 }];
    await assertSucceeds(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { topStudents: top }));
    await assertFails(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { topStudents: top, totalPoints: 9999 }));
    await assertFails(updateDoc(doc(as(FACULTY), 'houses', 'lumina'), { topStudents: [top[0], top[0], top[0], top[0]] }));
  });

  it('an award may carry the refreshed top list in the same transaction', async () => {
    const db = as(FACULTY);
    const pointRef = doc(db, 'points', 'with-top');
    await assertSucceeds(
      runTransaction(db, async (tx) => {
        await tx.get(doc(db, 'houses', 'lumina'));
        tx.set(pointRef, { studentId: STUDENT, studentName: 'S', houseId: 'lumina', seasonId: SEASON, category: 'academic', amount: 12, note: '', awardedBy: FACULTY, awardedByName: 'P', awardedAt: serverTimestamp() });
        tx.update(doc(db, 'users', STUDENT), { totalPoints: 12, lastPointId: pointRef.id });
        tx.update(doc(db, 'houses', 'lumina'), { totalPoints: 112, lastPointId: pointRef.id, topStudents: [{ id: STUDENT, name: 'S', points: 12 }] });
      }),
    );
  });

  it('the top list stays publicly readable for the kiosk', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'houses', 'lumina')));
  });
});

describe('PIN account claim (Panther ID gate)', () => {
  const PIN_STUDENT = 'pin@student.gsu.edu';
  const PID = '002718583';

  beforeEach(async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users', PIN_STUDENT), {
        email: PIN_STUDENT, displayName: 'Pin Student', role: 'student', houseId: null,
        sorted: false, lobbyState: true, sortedAt: null, seasonId: SEASON, totalPoints: 0,
        pantherId: PID, authLinked: false,
      }),
    );
  });

  // The write an unverified PIN account sends to claim its entry (claimPid = the typed Panther ID).
  const claim = (db: Firestore, pid: string | undefined, id = PIN_STUDENT) =>
    updateDoc(doc(db, 'users', id), {
      uid: `uid-${PIN_STUDENT}`,
      authLinked: true,
      lastLoginAt: serverTimestamp(),
      ...(pid === undefined ? {} : { claimPid: pid }),
    });

  it('an unverified account with the matching Panther ID can claim its entry', async () => {
    await assertSucceeds(claim(as(PIN_STUDENT, { verified: false }), PID));
  });

  it('a wrong Panther ID cannot claim', async () => {
    await assertFails(claim(as(PIN_STUDENT, { verified: false }), '000000000'));
  });

  it('a missing Panther ID proof cannot claim (echoed-field bypass is closed)', async () => {
    await assertFails(claim(as(PIN_STUDENT, { verified: false }), undefined));
  });

  it('the Panther ID is unreadable until the entry is claimed', async () => {
    await assertFails(getDoc(doc(as(PIN_STUDENT, { verified: false }), 'users', PIN_STUDENT)));
  });

  it('after claiming, the (still unverified) account can read its own document', async () => {
    await assertSucceeds(claim(as(PIN_STUDENT, { verified: false }), PID));
    await assertSucceeds(getDoc(doc(as(PIN_STUDENT, { verified: false }), 'users', PIN_STUDENT)));
  });

  it('a claim cannot smuggle in role, house or point changes', async () => {
    const db = as(PIN_STUDENT, { verified: false });
    await assertFails(updateDoc(doc(db, 'users', PIN_STUDENT), { uid: `uid-${PIN_STUDENT}`, authLinked: true, claimPid: PID, role: 'admin' }));
    await assertFails(updateDoc(doc(db, 'users', PIN_STUDENT), { uid: `uid-${PIN_STUDENT}`, authLinked: true, claimPid: PID, houseId: 'lumina', sorted: true }));
    await assertFails(updateDoc(doc(db, 'users', PIN_STUDENT), { uid: `uid-${PIN_STUDENT}`, authLinked: true, claimPid: PID, totalPoints: 999 }));
  });

  it('a student with no Panther ID on file cannot self-claim', async () => {
    await assertFails(claim(as(NEW_STUDENT, { verified: false }), '123', NEW_STUDENT));
  });
});

describe('open student self-registration (ceremony backup)', () => {
  const SELF = 'walkup@student.gsu.edu';
  const reg = (db: Firestore, id = SELF, extra: Record<string, unknown> = {}) =>
    setDoc(doc(db, 'users', id), {
      email: id, displayName: 'Walk Up', role: 'student', houseId: null,
      sorted: false, sortedAt: null, lobbyState: true, seasonId: SEASON, totalPoints: 0,
      major: null, classYear: null, pantherId: null, phone: null,
      authLinked: true, uid: `uid-${id}`, createdAt: serverTimestamp(), ...extra,
    });

  it('a signed-in GSU account creates its OWN unsorted student entry and can then read it', async () => {
    await assertSucceeds(reg(as(SELF, { verified: false })));
    await assertSucceeds(getDoc(doc(as(SELF, { verified: false }), 'users', SELF)));
  });

  it('cannot self-register for a different email, but ANY email (GSU or not) may self-register for itself', async () => {
    await assertFails(reg(as('someone@student.gsu.edu', { verified: false }), SELF)); // token email must match the doc id
    await assertSucceeds(reg(as('rando@gmail.com', { verified: false }), 'rando@gmail.com')); // open signup: non-GSU is welcome
  });

  it('cannot grant a role, house, points or a pre-sorted state on the way in', async () => {
    await assertFails(reg(as(SELF, { verified: false }), SELF, { role: 'admin' }));
    await assertFails(reg(as(SELF, { verified: false }), SELF, { role: 'faculty' }));
    await assertFails(reg(as(SELF, { verified: false }), SELF, { houseId: 'lumina' }));
    await assertFails(reg(as(SELF, { verified: false }), SELF, { totalPoints: 500 }));
    await assertFails(reg(as(SELF, { verified: false }), SELF, { sorted: true, lobbyState: false }));
  });

  it('cannot bind another uid, or smuggle extra fields like leader or badges', async () => {
    await assertFails(reg(as(SELF, { verified: false }), SELF, { uid: 'uid-someone-else' }));
    await assertFails(reg(as(SELF, { verified: false }), SELF, { leader: true }));
    await assertFails(reg(as(SELF, { verified: false }), SELF, { badges: ['gpa-40'] }));
  });

  it('cannot overwrite an existing roster entry (create only)', async () => {
    await assertFails(reg(as(STUDENT, { verified: false }), STUDENT));
  });

  it('can self-register as a POWERLESS pending-faculty request (role stays student, not in the lobby)', async () => {
    await assertSucceeds(reg(as(SELF, { verified: false }), SELF, { pendingRole: 'faculty', lobbyState: false }));
  });

  it('a pending request cannot grant a real role or sit in the lobby', async () => {
    await assertFails(reg(as(SELF, { verified: false }), SELF, { pendingRole: 'admin', lobbyState: false })); // only 'faculty' may be requested
    await assertFails(reg(as(SELF, { verified: false }), SELF, { pendingRole: 'faculty', lobbyState: true })); // pending-faculty must stay out of the lobby
    await assertFails(reg(as(SELF, { verified: false }), SELF, { pendingRole: 'faculty', lobbyState: false, role: 'faculty' })); // role is still forced to student
  });

  it('an admin approves a request: promote to faculty and clear the flag', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users', SELF), {
        email: SELF, displayName: 'Walk Up', role: 'student', houseId: null, sorted: false, lobbyState: false,
        seasonId: SEASON, totalPoints: 0, pendingRole: 'faculty', uid: `uid-${SELF}`, authLinked: true,
      }),
    );
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'users', SELF), { role: 'faculty', pendingRole: deleteField(), lobbyState: false }));
    await assertFails(updateDoc(doc(as(STUDENT), 'users', SELF), { role: 'faculty', pendingRole: deleteField() })); // a student can't self-promote
  });

  // A fresh, still-unverified account cannot READ its own missing doc (so the app must not getDoc
  // before creating — see registerStudent), but it CAN create that doc directly.
  it('a fresh unverified account cannot read its own missing doc, but can create it', async () => {
    const FRESH = 'fresh.walkup@gmail.com';
    const db = as(FRESH, { verified: false });
    await assertFails(getDoc(doc(db, 'users', FRESH)));
    await assertSucceeds(reg(db, FRESH));
  });
});

describe('ceremony check-in', () => {
  const checkIn = (db: Firestore, id = STUDENT, v = true) =>
    updateDoc(doc(db, 'users', id), { checkedIn: v, checkedInAt: v ? serverTimestamp() : null });

  it('faculty and admins can check a student in and out', async () => {
    await assertSucceeds(checkIn(as(FACULTY)));
    await assertSucceeds(checkIn(as(ADMIN), HOUSEMATE));
    await assertSucceeds(checkIn(as(FACULTY), STUDENT, false));
  });

  it('a student can check themselves in ("I’m here"), but not anyone else', async () => {
    await assertSucceeds(checkIn(as(STUDENT), STUDENT));
    await assertSucceeds(checkIn(as(NEW_STUDENT), NEW_STUDENT));
    await assertFails(checkIn(as(STUDENT), HOUSEMATE));
    await assertFails(checkIn(as(OTHER_STUDENT), STUDENT));
  });

  it('check-in cannot carry other field changes', async () => {
    await assertFails(updateDoc(doc(as(FACULTY), 'users', STUDENT), { checkedIn: true, totalPoints: 999 }));
    await assertFails(updateDoc(doc(as(FACULTY), 'users', STUDENT), { checkedIn: true, houseId: 'doron' }));
  });
});

describe('student profile self-edit', () => {
  const edit = (db: Firestore, id: string, patch: Record<string, unknown>) => updateDoc(doc(db, 'users', id), patch);

  it('a student edits their own bio, skills, self-badges, and visibility', async () => {
    await assertSucceeds(
      edit(as(STUDENT), STUDENT, {
        bio: 'I cut trailers and build small games.',
        skillsSoftware: ['Premiere', 'Unreal'],
        skillsHardware: ['Camera', 'Lighting'],
        selfBadges: ['open-to-collab', 'freelance-ready'],
        profileVisibility: 'app',
      }),
    );
  });

  it('a partial edit (just the bio) is allowed', async () => {
    await assertSucceeds(edit(as(STUDENT), STUDENT, { bio: 'Hello.' }));
  });

  it('a student cannot edit someone else’s profile', async () => {
    await assertFails(edit(as(OTHER_STUDENT), STUDENT, { bio: 'hacked' }));
    await assertFails(edit(as(STUDENT), HOUSEMATE, { bio: 'hacked' }));
  });

  it('a profile edit cannot smuggle role, house, or points', async () => {
    await assertFails(edit(as(STUDENT), STUDENT, { bio: 'x', role: 'admin' }));
    await assertFails(edit(as(STUDENT), STUDENT, { bio: 'x', houseId: 'doron' }));
    await assertFails(edit(as(STUDENT), STUDENT, { bio: 'x', totalPoints: 9999 }));
  });

  it('a student cannot grant themselves academic badges', async () => {
    await assertFails(edit(as(STUDENT), STUDENT, { badges: ['gpa-40'] }));
    await assertFails(edit(as(STUDENT), STUDENT, { bio: 'x', badges: ['gpa-40'] }));
  });

  it('oversized or invalid profile values are rejected', async () => {
    await assertFails(edit(as(STUDENT), STUDENT, { bio: 'x'.repeat(401) }));
    await assertFails(edit(as(STUDENT), STUDENT, { selfBadges: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] }));
    await assertFails(edit(as(STUDENT), STUDENT, { profileVisibility: 'public' }));
  });
});

describe('academic badges (staff granted)', () => {
  const grant = (db: Firestore, id: string, badges: string[]) => updateDoc(doc(db, 'users', id), { badges });

  it('faculty and admins grant a student’s academic badges', async () => {
    await assertSucceeds(grant(as(FACULTY), STUDENT, ['all-as', 'gpa-40']));
    await assertSucceeds(grant(as(ADMIN), STUDENT, ['honor-roll']));
  });

  it('a student cannot grant badges to anyone', async () => {
    await assertFails(grant(as(STUDENT), STUDENT, ['gpa-40']));
    await assertFails(grant(as(STUDENT), HOUSEMATE, ['gpa-40']));
  });

  it('a badge grant cannot carry other field changes', async () => {
    await assertFails(updateDoc(doc(as(FACULTY), 'users', STUDENT), { badges: ['all-as'], totalPoints: 999 }));
  });

  it('too many badges are rejected', async () => {
    await assertFails(grant(as(FACULTY), STUDENT, Array.from({ length: 21 }, (_, i) => `b${i}`)));
  });
});

describe('award presets (config)', () => {
  const presetDoc = (db: Firestore) => doc(db, 'config', 'awardPresets');

  it('staff read it and admins write it', async () => {
    await assertSucceeds(getDoc(presetDoc(as(FACULTY))));
    await assertSucceeds(getDoc(presetDoc(as(ADMIN))));
    await assertSucceeds(setDoc(presetDoc(as(ADMIN)), { presets: { academic: [5, 10, 25] } }));
  });

  it('faculty cannot write; students and anon cannot read or write', async () => {
    await assertFails(setDoc(presetDoc(as(FACULTY)), { presets: {} }));
    await assertFails(getDoc(presetDoc(as(STUDENT))));
    await assertFails(setDoc(presetDoc(as(STUDENT)), { presets: {} }));
    await assertFails(getDoc(presetDoc(anon())));
  });
});

describe('notifications', () => {
  const nref = (db: Firestore, user: string, id = 'n1') => doc(db, 'users', user, 'notifications', id);
  const makeNotif = (extra: Record<string, unknown> = {}) => ({ type: 'award', title: '+10 points', read: false, createdAt: serverTimestamp(), ...extra });

  it('faculty create a well-formed notification for a student', async () => {
    await assertSucceeds(setDoc(nref(as(FACULTY), STUDENT, 'new1'), makeNotif()));
  });

  it('a student reads, marks read, and deletes their own', async () => {
    await assertSucceeds(getDoc(nref(as(STUDENT), STUDENT)));
    await assertSucceeds(updateDoc(nref(as(STUDENT), STUDENT), { read: true }));
    await assertSucceeds(deleteDoc(nref(as(STUDENT), STUDENT)));
  });

  it('a student cannot read or touch another student’s notifications', async () => {
    await assertFails(getDoc(nref(as(OTHER_STUDENT), STUDENT)));
    await assertFails(updateDoc(nref(as(OTHER_STUDENT), STUDENT), { read: true }));
    await assertFails(deleteDoc(nref(as(OTHER_STUDENT), STUDENT)));
  });

  it('students cannot create notifications', async () => {
    await assertFails(setDoc(nref(as(STUDENT), STUDENT, 'x'), makeNotif()));
    await assertFails(setDoc(nref(as(STUDENT), HOUSEMATE, 'x'), makeNotif()));
  });

  it('malformed notifications are rejected', async () => {
    await assertFails(setDoc(nref(as(FACULTY), STUDENT, 'bad1'), makeNotif({ read: true })));
    await assertFails(setDoc(nref(as(FACULTY), STUDENT, 'bad2'), { type: 'award', title: 'x', read: false }));
    await assertFails(setDoc(nref(as(FACULTY), STUDENT, 'bad3'), makeNotif({ evil: 'x' })));
  });

  it('a student cannot change fields other than read', async () => {
    await assertFails(updateDoc(nref(as(STUDENT), STUDENT), { title: 'hacked' }));
  });
});

describe('den networking (connect / accept)', () => {
  const pair = (a: string, b: string) => [a, b].sort().join('__');
  const cref = (db: Firestore, a: string, b: string) => doc(db, 'connections', pair(a, b));
  const request = (db: Firestore, from: string, to: string, extra: Record<string, unknown> = {}) =>
    setDoc(cref(db, from, to), {
      users: [from, to].sort(),
      houseId: 'lumina',
      requestedBy: from,
      requestedTo: to,
      status: 'pending',
      createdAt: serverTimestamp(),
      respondedAt: null,
      ...extra,
    });

  it('a student requests a connection with a den-mate', async () => {
    await assertSucceeds(request(as(STUDENT), STUDENT, HOUSEMATE));
  });

  it('can request a student in ANOTHER house (app-wide networking)', async () => {
    await assertSucceeds(
      setDoc(cref(as(STUDENT), STUDENT, OTHER_STUDENT), {
        users: [STUDENT, OTHER_STUDENT].sort(), houseId: 'lumina',
        requestedBy: STUDENT, requestedTo: OTHER_STUDENT, status: 'pending', createdAt: serverTimestamp(), respondedAt: null,
      }),
    );
  });

  it('cannot forge the requester, pre-accept, or connect with self', async () => {
    await assertFails(request(as(STUDENT), HOUSEMATE, STUDENT)); // requestedBy must be me
    await assertFails(request(as(STUDENT), STUDENT, HOUSEMATE, { status: 'accepted' }));
    await assertFails(request(as(STUDENT), STUDENT, STUDENT)); // cannot connect with self
  });

  it('only the recipient can accept, and only into the accepted state', async () => {
    await assertSucceeds(request(as(STUDENT), STUDENT, HOUSEMATE));
    await assertFails(updateDoc(cref(as(STUDENT), STUDENT, HOUSEMATE), { status: 'accepted', respondedAt: serverTimestamp() }));
    await assertFails(updateDoc(cref(as(OTHER_STUDENT), STUDENT, HOUSEMATE), { status: 'accepted', respondedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(cref(as(HOUSEMATE), STUDENT, HOUSEMATE), { status: 'accepted', respondedAt: serverTimestamp() }));
  });

  it('an accept cannot smuggle other field changes', async () => {
    await assertSucceeds(request(as(STUDENT), STUDENT, HOUSEMATE));
    await assertFails(updateDoc(cref(as(HOUSEMATE), STUDENT, HOUSEMATE), { status: 'accepted', respondedAt: serverTimestamp(), houseId: 'doron' }));
  });

  it('both members read the link; an outsider cannot', async () => {
    await assertSucceeds(request(as(STUDENT), STUDENT, HOUSEMATE));
    await assertSucceeds(getDoc(cref(as(STUDENT), STUDENT, HOUSEMATE)));
    await assertSucceeds(getDoc(cref(as(HOUSEMATE), STUDENT, HOUSEMATE)));
    await assertFails(getDoc(cref(as(OTHER_STUDENT), STUDENT, HOUSEMATE)));
  });

  it('either member removes the connection; an outsider cannot', async () => {
    await assertSucceeds(request(as(STUDENT), STUDENT, HOUSEMATE));
    await assertFails(deleteDoc(cref(as(OTHER_STUDENT), STUDENT, HOUSEMATE)));
    await assertSucceeds(deleteDoc(cref(as(HOUSEMATE), STUDENT, HOUSEMATE)));
  });

  it('a student may send a CONNECT notification to any student (any house), but not to self/staff/other types', async () => {
    const n = { type: 'connect', title: 'Student wants to connect', read: false, createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(as(STUDENT), 'users', HOUSEMATE, 'notifications', 'c1'), n)); // same house
    await assertSucceeds(setDoc(doc(as(STUDENT), 'users', OTHER_STUDENT, 'notifications', 'c3'), n)); // another house
    await assertFails(setDoc(doc(as(STUDENT), 'users', HOUSEMATE, 'notifications', 'c2'), { ...n, type: 'award' })); // only connect/message type
    await assertFails(setDoc(doc(as(STUDENT), 'users', STUDENT, 'notifications', 'c4'), n)); // not to self
    await assertFails(setDoc(doc(as(STUDENT), 'users', FACULTY, 'notifications', 'c5'), n)); // not to staff
  });
});

describe('shared contact card (connection-gated)', () => {
  const card = (db: Firestore, userId: string) => doc(db, 'users', userId, 'contact', 'card');
  const write = (db: Firestore, userId: string, data: Record<string, unknown>) =>
    setDoc(card(db, userId), { updatedAt: serverTimestamp(), ...data });
  const connect = (a: string, b: string, status = 'accepted') =>
    env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'connections', [a, b].sort().join('__')), {
        users: [a, b].sort(), houseId: 'lumina', requestedBy: a, requestedTo: b, status,
        createdAt: serverTimestamp(), respondedAt: status === 'accepted' ? serverTimestamp() : null,
      }),
    );

  it('a student writes and reads their own card; oversized or stray keys are rejected', async () => {
    await assertSucceeds(write(as(STUDENT), STUDENT, { email: 'me@example.com', phone: '555-1234' }));
    await assertSucceeds(getDoc(card(as(STUDENT), STUDENT)));
    await assertFails(write(as(STUDENT), STUDENT, { email: 'x'.repeat(121) }));
    await assertFails(write(as(STUDENT), STUDENT, { email: 'me@example.com', bio: 'smuggled' }));
  });

  it('a student cannot write another student’s card', async () => {
    await assertFails(write(as(HOUSEMATE), STUDENT, { email: 'evil@example.com' }));
  });

  it('a den-mate can read the card ONLY with an accepted connection', async () => {
    await write(as(STUDENT), STUDENT, { email: 'me@example.com' });
    await assertFails(getDoc(card(as(HOUSEMATE), STUDENT))); // no connection
    await connect(STUDENT, HOUSEMATE, 'pending');
    await assertFails(getDoc(card(as(HOUSEMATE), STUDENT))); // pending is not enough
    await connect(STUDENT, HOUSEMATE, 'accepted');
    await assertSucceeds(getDoc(card(as(HOUSEMATE), STUDENT)));
  });

  it('staff read any card; another-house student cannot even when connected elsewhere', async () => {
    await write(as(STUDENT), STUDENT, { phone: '555-1234' });
    await assertSucceeds(getDoc(card(as(FACULTY), STUDENT)));
    await assertSucceeds(getDoc(card(as(ADMIN), STUDENT)));
    await assertFails(getDoc(card(as(OTHER_STUDENT), STUDENT)));
  });
});

describe('opportunity board (posts)', () => {
  const LEADER = 'leader@student.gsu.edu';
  const pref = (db: Firestore, id = 'post1') => doc(db, 'posts', id);
  const post = (extra: Record<string, unknown> = {}) => ({
    type: 'job', title: 'Videographer needed', description: 'Shoot a CMII event.',
    postedBy: FACULTY, postedByName: 'Prof', createdAt: serverTimestamp(), ...extra,
  });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users', LEADER), {
        email: LEADER, displayName: 'Lea Der', role: 'student', houseId: 'lumina', seasonId: SEASON, totalPoints: 0, leader: true,
      }),
    );
  });

  it('faculty, admins, and den leaders can post; a regular student cannot', async () => {
    await assertSucceeds(setDoc(pref(as(FACULTY)), post()));
    await assertSucceeds(setDoc(pref(as(ADMIN), 'p-admin'), post({ postedBy: ADMIN, postedByName: 'Admin' })));
    await assertSucceeds(setDoc(pref(as(LEADER), 'p-leader'), post({ postedBy: LEADER, postedByName: 'Lea', type: 'project', postedByHouse: 'lumina' })));
    await assertFails(setDoc(pref(as(STUDENT), 'p-student'), post({ postedBy: STUDENT, postedByName: 'Stu' })));
  });

  it('the poster must be the author, and content is validated', async () => {
    await assertFails(setDoc(pref(as(FACULTY), 'bad-author'), post({ postedBy: STUDENT })));
    await assertFails(setDoc(pref(as(FACULTY), 'bad-type'), post({ type: 'spam' })));
    await assertFails(setDoc(pref(as(FACULTY), 'bad-empty'), post({ title: '' })));
    await assertFails(setDoc(pref(as(FACULTY), 'bad-long'), post({ description: 'x'.repeat(2001) })));
    await assertFails(setDoc(pref(as(FACULTY), 'bad-extra'), post({ evil: 'x' })));
  });

  it('every member reads the board; an anonymous visitor cannot', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'posts', 'r1'), post()));
    await assertSucceeds(getDoc(pref(as(STUDENT), 'r1')));
    await assertSucceeds(getDoc(pref(as(NEW_STUDENT), 'r1'))); // even a lobby member
    await assertFails(getDoc(pref(anon(), 'r1')));
  });

  it('the poster or an admin edits and deletes; others cannot, and authorship is fixed', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'posts', 'own'), post({ postedBy: LEADER, postedByName: 'Lea', postedByHouse: 'lumina' })),
    );
    await assertSucceeds(updateDoc(pref(as(LEADER), 'own'), { title: 'Updated title', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(pref(as(STUDENT), 'own'), { title: 'Hacked', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(pref(as(LEADER), 'own'), { postedBy: STUDENT, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(pref(as(STUDENT), 'own')));
    await assertSucceeds(deleteDoc(pref(as(ADMIN), 'own')));
  });
});

describe('direct messaging (den-only)', () => {
  const tid = (a: string, b: string) => [a, b].sort().join('__');
  const tref = (db: Firestore, a: string, b: string) => doc(db, 'threads', tid(a, b));
  const mkThread = (db: Firestore, a: string, b: string, creator: string) =>
    setDoc(tref(db, a, b), { users: [a, b].sort(), houseId: 'lumina', createdAt: serverTimestamp(), lastText: 'hi', lastFrom: creator, lastAt: serverTimestamp() });
  const seedThread = (a: string, b: string) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'threads', tid(a, b)), { users: [a, b].sort(), houseId: 'lumina', createdAt: serverTimestamp() }));
  const mref = (db: Firestore, a: string, b: string, id = 'm1') => doc(db, 'threads', tid(a, b), 'messages', id);
  const seedConnection = (a: string, b: string, status = 'accepted') =>
    env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'connections', tid(a, b)), {
        users: [a, b].sort(), houseId: 'lumina', requestedBy: a, requestedTo: b, status,
        createdAt: serverTimestamp(), respondedAt: status === 'accepted' ? serverTimestamp() : null,
      }),
    );

  it('a student opens a thread with a den-mate (no connection needed)', async () => {
    await assertSucceeds(mkThread(as(STUDENT), STUDENT, HOUSEMATE, STUDENT));
  });

  it('a student opens a thread with a CONNECTED student in another house', async () => {
    await seedConnection(STUDENT, OTHER_STUDENT);
    await assertSucceeds(setDoc(tref(as(STUDENT), STUDENT, OTHER_STUDENT), { users: [STUDENT, OTHER_STUDENT].sort(), houseId: 'lumina', createdAt: serverTimestamp() }));
  });

  it('cannot open a thread with a cross-house student without an accepted connection', async () => {
    const open = () => setDoc(tref(as(STUDENT), STUDENT, OTHER_STUDENT), { users: [STUDENT, OTHER_STUDENT].sort(), houseId: 'lumina', createdAt: serverTimestamp() });
    await assertFails(open()); // no connection
    await seedConnection(STUDENT, OTHER_STUDENT, 'pending');
    await assertFails(open()); // pending is not enough
  });

  it('cannot open a thread with self', async () => {
    await assertFails(setDoc(doc(as(STUDENT), 'threads', tid(STUDENT, STUDENT)), { users: [STUDENT, STUDENT], houseId: 'lumina', createdAt: serverTimestamp() }));
  });

  it('only a participant creates a thread', async () => {
    await seedConnection(STUDENT, HOUSEMATE);
    await assertFails(setDoc(tref(as(OTHER_STUDENT), STUDENT, HOUSEMATE), { users: [STUDENT, HOUSEMATE].sort(), houseId: 'lumina', createdAt: serverTimestamp() }));
  });

  it('participants read the thread; an outsider and anon cannot', async () => {
    await seedThread(STUDENT, HOUSEMATE);
    await assertSucceeds(getDoc(tref(as(STUDENT), STUDENT, HOUSEMATE)));
    await assertSucceeds(getDoc(tref(as(HOUSEMATE), STUDENT, HOUSEMATE)));
    await assertFails(getDoc(tref(as(OTHER_STUDENT), STUDENT, HOUSEMATE)));
    await assertFails(getDoc(tref(anon(), STUDENT, HOUSEMATE)));
  });

  it('a participant sends and reads messages; an outsider cannot; validation holds', async () => {
    await seedConnection(STUDENT, HOUSEMATE);
    await seedThread(STUDENT, HOUSEMATE);
    await assertSucceeds(setDoc(mref(as(STUDENT), STUDENT, HOUSEMATE), { from: STUDENT, text: 'hello', createdAt: serverTimestamp() }));
    await assertSucceeds(getDoc(mref(as(HOUSEMATE), STUDENT, HOUSEMATE)));
    await assertFails(setDoc(mref(as(OTHER_STUDENT), STUDENT, HOUSEMATE, 'x'), { from: OTHER_STUDENT, text: 'hi', createdAt: serverTimestamp() }));
    await assertFails(setDoc(mref(as(STUDENT), STUDENT, HOUSEMATE, 'spoof'), { from: HOUSEMATE, text: 'hi', createdAt: serverTimestamp() }));
    await assertFails(setDoc(mref(as(STUDENT), STUDENT, HOUSEMATE, 'empty'), { from: STUDENT, text: '', createdAt: serverTimestamp() }));
  });

  it('a participant updates the summary as themselves; others cannot', async () => {
    await seedConnection(STUDENT, HOUSEMATE);
    await seedThread(STUDENT, HOUSEMATE);
    await assertSucceeds(updateDoc(tref(as(STUDENT), STUDENT, HOUSEMATE), { lastText: 'yo', lastFrom: STUDENT, lastAt: serverTimestamp() }));
    await assertFails(updateDoc(tref(as(STUDENT), STUDENT, HOUSEMATE), { lastText: 'yo', lastFrom: HOUSEMATE, lastAt: serverTimestamp() }));
    await assertFails(updateDoc(tref(as(OTHER_STUDENT), STUDENT, HOUSEMATE), { lastText: 'hax', lastFrom: OTHER_STUDENT, lastAt: serverTimestamp() }));
  });

  it('cannot send into a cross-house thread without a connection (e.g. after disconnecting)', async () => {
    await seedThread(STUDENT, OTHER_STUDENT); // cross-house thread exists but the pair is NOT connected
    await assertFails(setDoc(mref(as(STUDENT), STUDENT, OTHER_STUDENT, 'after'), { from: STUDENT, text: 'hi', createdAt: serverTimestamp() }));
  });

  it('a student may send a message notification to a den-mate, or a connected cross-house student', async () => {
    const n = { type: 'message', title: 'Student sent you a message', read: false, createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(as(STUDENT), 'users', HOUSEMATE, 'notifications', 'msg1'), n)); // den-mate, no connection needed
    await assertFails(setDoc(doc(as(STUDENT), 'users', OTHER_STUDENT, 'notifications', 'msg0'), n)); // cross-house, not connected
    await seedConnection(STUDENT, OTHER_STUDENT);
    await assertSucceeds(setDoc(doc(as(STUDENT), 'users', OTHER_STUDENT, 'notifications', 'msg2'), n)); // cross-house, connected
    await assertFails(setDoc(doc(as(STUDENT), 'users', FACULTY, 'notifications', 'msg3'), n)); // not a student
  });
});

describe('public profile directory', () => {
  const pref = (db: Firestore, id: string) => doc(db, 'profiles', id);
  const profile = (id: string, extra: Record<string, unknown> = {}) => ({
    id, displayName: id, houseId: 'lumina', major: null, classYear: null, bio: 'hi',
    skillsSoftware: ['Premiere'], skillsHardware: [], badges: [], selfBadges: [], leader: false, ...extra,
  });

  it('a student writes their own profile; any member reads it', async () => {
    await assertSucceeds(setDoc(pref(as(STUDENT), STUDENT), profile(STUDENT)));
    await assertSucceeds(getDoc(pref(as(OTHER_STUDENT), STUDENT))); // another-house student can read (directory)
    await assertSucceeds(getDoc(pref(as(FACULTY), STUDENT)));
  });

  it('a student cannot write someone else’s profile', async () => {
    await assertFails(setDoc(pref(as(OTHER_STUDENT), STUDENT), profile(STUDENT)));
  });

  it('a student cannot fake their house, badges, name, or leader flag', async () => {
    await assertFails(setDoc(pref(as(STUDENT), STUDENT), profile(STUDENT, { houseId: 'doron' })));
    await assertFails(setDoc(pref(as(STUDENT), STUDENT), profile(STUDENT, { badges: ['gpa-40'] })));
    await assertFails(setDoc(pref(as(STUDENT), STUDENT), profile(STUDENT, { leader: true })));
    await assertFails(setDoc(pref(as(STUDENT), STUDENT), profile(STUDENT, { displayName: 'Someone Else' })));
  });

  it('a profile write cannot carry stray keys', async () => {
    await assertFails(setDoc(pref(as(STUDENT), STUDENT), profile(STUDENT, { email: 'leak@x.com' })));
  });
});

describe('opportunity-board interest pings', () => {
  const LEADER2 = 'leader2@student.gsu.edu';
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const d = ctx.firestore();
      await setDoc(doc(d, 'users', LEADER2), { email: LEADER2, displayName: 'L2', role: 'student', houseId: 'lumina', seasonId: SEASON, totalPoints: 0, leader: true });
      // A post authored by FACULTY.
      await setDoc(doc(d, 'posts', 'job1'), { type: 'job', title: 'Gig', description: 'x', postedBy: FACULTY, postedByName: 'Prof', createdAt: serverTimestamp() });
    });
  });

  const ping = (db: Firestore, to: string, extra: Record<string, unknown> = {}) =>
    setDoc(doc(db, 'users', to, 'notifications', `i-${Math.random().toString(36).slice(2)}`), {
      type: 'job', title: 'Student is interested', read: false, createdAt: serverTimestamp(), postId: 'job1', ...extra,
    });

  it('a student pings the post author with a valid postId', async () => {
    await assertSucceeds(ping(as(STUDENT), FACULTY));
  });

  it('cannot ping someone who did not author that post', async () => {
    await assertFails(ping(as(STUDENT), ADMIN)); // ADMIN didn't post job1
  });

  it('cannot ping with a missing or bogus postId', async () => {
    await assertFails(setDoc(doc(as(STUDENT), 'users', FACULTY, 'notifications', 'nopost'), { type: 'job', title: 'x', read: false, createdAt: serverTimestamp() }));
    await assertFails(ping(as(STUDENT), FACULTY, { postId: 'does-not-exist' }));
  });

  const iref = (db: Firestore, studentId: string) => doc(db, 'posts', 'job1', 'interests', studentId);
  const interest = (db: Firestore, studentId: string) =>
    setDoc(iref(db, studentId), { name: 'S', houseId: 'lumina', major: null, createdAt: serverTimestamp() });

  it('a student records their own interest; the post author reads it; another student cannot', async () => {
    await assertSucceeds(interest(as(STUDENT), STUDENT));
    await assertSucceeds(getDoc(iref(as(FACULTY), STUDENT))); // the author
    await assertSucceeds(getDoc(iref(as(ADMIN), STUDENT))); // admin
    await assertFails(getDoc(iref(as(OTHER_STUDENT), STUDENT))); // another student can't read someone else's
    await assertSucceeds(getDoc(iref(as(STUDENT), STUDENT))); // but can read their own
  });

  it('a student cannot record interest for someone else, or on a non-existent post', async () => {
    await assertFails(interest(as(OTHER_STUDENT), STUDENT)); // studentId must be me
    await assertFails(setDoc(doc(as(STUDENT), 'posts', 'ghost', 'interests', STUDENT), { name: 'S', houseId: 'lumina', major: null, createdAt: serverTimestamp() }));
  });
});
