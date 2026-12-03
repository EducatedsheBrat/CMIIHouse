'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where, type DocumentData, type QueryConstraint } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isHouseId, type HouseId } from '../lib/constants';
import type { AppUser } from '../lib/types';

/** Keeps only non-empty strings from a stored array (older docs may lack the field entirely). */
function toStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.length > 0) : [];
}

/** Firestore → AppUser, filling fields older documents may lack. */
export function toAppUser(id: string, data: DocumentData): AppUser {
  const houseId = isHouseId(data.houseId) ? data.houseId : null;
  return {
    ...data,
    id,
    houseId,
    // Documents created before the sorting ceremony existed count as sorted if they have a house.
    sorted: typeof data.sorted === 'boolean' ? data.sorted && !!houseId : !!houseId,
    sortedAt: data.sortedAt ?? null,
    totalPoints: data.totalPoints ?? 0,
    major: typeof data.major === 'string' && data.major ? data.major : null,
    classYear: typeof data.classYear === 'string' && data.classYear ? data.classYear : null,
    pantherId: typeof data.pantherId === 'string' && data.pantherId ? data.pantherId : null,
    phone: typeof data.phone === 'string' && data.phone ? data.phone : null,
    checkedIn: data.checkedIn === true,
    checkedInAt: data.checkedInAt ?? null,
    bio: typeof data.bio === 'string' && data.bio ? data.bio : null,
    skillsSoftware: toStringList(data.skillsSoftware),
    skillsHardware: toStringList(data.skillsHardware),
    badges: toStringList(data.badges),
    selfBadges: toStringList(data.selfBadges),
    // Legacy 'den' (and anything unrecognized) reads as 'house' — same meaning, house-only.
    profileVisibility:
      data.profileVisibility === 'house' || data.profileVisibility === 'app' ? data.profileVisibility : 'house',
    authLinked: data.authLinked === true || typeof data.uid === 'string',
    lobbyState: data.role === 'student' ? !(typeof data.sorted === 'boolean' ? data.sorted && !!houseId : !!houseId) : false,
    pendingRole: data.pendingRole === 'faculty' ? 'faculty' : null,
  } as AppUser;
}

interface UsersState {
  users: AppUser[];
  loading: boolean;
  error: string | null;
}

const NO_USERS: AppUser[] = [];

/**
 * Live user list. `kind` picks the role filter; `seasonId` narrows students to one season.
 * Snapshots are tagged with the query they answer, so a changed filter reads as loading
 * instead of briefly showing the previous list.
 */
function useUserQuery(kind: 'students' | 'faculty', seasonId: string | undefined, enabled: boolean): UsersState {
  const key = `${kind}:${seasonId ?? '*'}`;
  const [state, setState] = useState<{ key: string; users: AppUser[]; error: string | null } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const constraints: QueryConstraint[] =
      kind === 'faculty' ? [where('role', 'in', ['faculty', 'admin', 'viewer'])] : [where('role', '==', 'student')];
    if (kind === 'students' && seasonId) constraints.push(where('seasonId', '==', seasonId));
    const tag = `${kind}:${seasonId ?? '*'}`;

    return onSnapshot(
      query(collection(db, 'users'), ...constraints),
      (snap) => {
        const list = snap.docs.map((d) => toAppUser(d.id, d.data()));
        list.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setState({ key: tag, users: list, error: null });
      },
      (err) => setState({ key: tag, users: NO_USERS, error: err.message }),
    );
  }, [kind, seasonId, enabled]);

  const current = enabled && state?.key === key ? state : null;
  return { users: current?.users ?? NO_USERS, loading: enabled && !current, error: current?.error ?? null };
}

/**
 * Students enrolled in a season (live). Pass `undefined` to load every student, or `null`
 * to wait (e.g. while the active season is still loading).
 */
export function useStudents(seasonId?: string | null) {
  const state = useUserQuery('students', seasonId ?? undefined, seasonId !== null);
  // People who self-registered as faculty sit in the roster as role=student until approved;
  // keep them out of every student view (roster, ceremony, check-in) — they surface only as requests.
  const users = useMemo(() => state.users.filter((u) => !u.pendingRole), [state.users]);
  const sorted = useMemo(() => users.filter((u) => u.sorted), [users]);
  const unsorted = useMemo(() => users.filter((u) => !u.sorted), [users]);
  return { ...state, users, sorted, unsorted };
}

/** Faculty and admins (live). */
export function useFaculty(): UsersState {
  return useUserQuery('faculty', undefined, true);
}

/**
 * People who self-registered as faculty/staff and are awaiting an admin's approval (live).
 * Pass `enabled: false` for non-admins — the roster query would be permission-denied for them.
 */
export function useFacultyRequests(enabled = true): UsersState {
  const [state, setState] = useState<{ users: AppUser[]; error: string | null } | null>(null);

  useEffect(() => {
    if (!enabled) {
      setState({ users: NO_USERS, error: null });
      return;
    }
    return onSnapshot(
      query(collection(db, 'users'), where('pendingRole', '==', 'faculty')),
      (snap) => {
        const list = snap.docs.map((d) => toAppUser(d.id, d.data()));
        list.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setState({ users: list, error: null });
      },
      (err) => setState({ users: NO_USERS, error: err.message }),
    );
  }, [enabled]);

  return { users: state?.users ?? NO_USERS, loading: !state, error: state?.error ?? null };
}

/**
 * The sorted students of one house (live). This is the only user query a student is allowed
 * to run — the security rules require the houseId filter to match their own house.
 */
export function useHouseMembers(houseId: HouseId | null | undefined) {
  const [state, setState] = useState<{ key: string; users: AppUser[]; error: string | null } | null>(null);

  useEffect(() => {
    if (!houseId) return;
    return onSnapshot(
      query(collection(db, 'users'), where('role', '==', 'student'), where('houseId', '==', houseId)),
      (snap) => {
        const list = snap.docs.map((d) => toAppUser(d.id, d.data()));
        list.sort((a, b) => b.totalPoints - a.totalPoints || a.displayName.localeCompare(b.displayName));
        setState({ key: houseId, users: list, error: null });
      },
      (err) => setState({ key: houseId, users: NO_USERS, error: err.message }),
    );
  }, [houseId]);

  const current = houseId && state?.key === houseId ? state : null;
  return { members: current?.users ?? NO_USERS, loading: !!houseId && !current, error: current?.error ?? null };
}
