import type { Timestamp } from 'firebase/firestore';
import type { CategoryKey, HouseId, PostType, ProfileVisibility, Role } from './constants';

export type { CategoryKey, HouseId, PostType, ProfileVisibility, Role } from './constants';

export interface HouseStanding {
  houseId: HouseId;
  totalPoints: number;
}

export interface Season {
  id: string; // "2026-2027"
  name: string; // the year's journey, e.g. "LeaderQuest" — display with seasonLabel()
  status: 'active' | 'closed';
  startDate: Timestamp;
  endDate: Timestamp;
  createdBy: string;
  /** Snapshot of the final standings, written when the season is closed. */
  finalStandings?: HouseStanding[];
  closedAt?: Timestamp;
}

/** One entry of a house's denormalized top-3 list (public, so it carries no email). */
export interface TopStudent {
  id: string; // user document key — used to de-duplicate, never displayed
  name: string;
  points: number;
}

export interface House {
  id: HouseId;
  name: string;
  motto: string;
  description: string;
  color: string;
  totalPoints: number; // denormalized — updated in the award transaction
  seasonId: string;
  advisors: string[]; // faculty user ids (lowercase emails)
  lastPointId?: string;
  /** User document key (lowercase email) of the House Captain, or null. */
  captainId: string | null;
  /** The house's three highest-scoring sorted students, kept up to date by awards and sorting. */
  topStudents: TopStudent[];
}

export interface RankedHouse extends House {
  rank: number; // 1-4, ties share a rank
}

export interface AppUser {
  id: string; // lowercase email — see firestore.rules for why
  uid?: string; // Firebase Auth uid, recorded on first sign-in
  email: string;
  displayName: string;
  role: Role;
  houseId: HouseId | null; // null = unsorted student, or faculty who advise no house
  sorted: boolean; // false until the sorting ceremony (or an admin) assigns a house
  sortedAt: Timestamp | null;
  seasonId: string;
  totalPoints: number; // denormalized
  major: string | null;
  classYear: string | null; // class standing or section from the roster (CSV column "class")
  pantherId: string | null; // GSU Panther ID — admin-only, used to verify identity at account setup
  phone: string | null; // contact phone — admin-only
  checkedIn: boolean; // marked present at the ceremony by staff
  checkedInAt: Timestamp | null;
  // ----- Student profile (self-edited unless noted) -----
  bio: string | null; // a short "about me"
  skillsSoftware: string[]; // software skills (Premiere, Unreal, Figma…)
  skillsHardware: string[]; // hardware skills (camera, lighting, 3D printing…)
  badges: string[]; // academic badge ids — granted by staff only (see BADGES)
  selfBadges: string[]; // availability/interest badge ids the student adds themselves
  profileVisibility: ProfileVisibility; // who may see the profile; 'house' today, widenable later
  authLinked: boolean; // true once a Firebase Auth account has been matched to this record
  lobbyState: boolean; // true while an unsorted student waits in the lobby; false once sorted
  leader?: boolean; // student house leader: badge + view of their own house roster, no extra write powers
  // Set when someone self-registers as faculty/staff: they come in powerless (role stays 'student')
  // and wait for an admin to approve them in the Faculty manager, which flips role and clears this.
  pendingRole?: 'faculty' | null;
  createdAt: Timestamp;
  photoURL?: string;
  lastLoginAt?: Timestamp;
  lastPointId?: string;
}

/** A privacy-safe, app-wide-readable projection of a student, used by the People directory.
 *  Carries only shareable fields — never email, phone, or pantherId. Kept in sync by the
 *  student's own client (see ProfileSync); readable by any member across houses. */
export interface PublicProfile {
  id: string;
  displayName: string;
  houseId: HouseId | null;
  major: string | null;
  classYear: string | null;
  bio: string | null;
  skillsSoftware: string[];
  skillsHardware: string[];
  badges: string[];
  selfBadges: string[];
  leader: boolean;
  photoURL?: string;
  updatedAt?: Timestamp | null;
}

export type ConnectionStatus = 'pending' | 'accepted';

/** A house-only networking link between two students. Keyed by a canonical sorted pair id
 *  (see pairKey in connectionActions) so there is exactly one document per pair. */
export interface Connection {
  id: string;
  users: string[]; // the two user ids (emails), sorted — supports an array-contains query
  houseId: HouseId; // the shared house both members belong to
  requestedBy: string; // user id that sent the request
  requestedTo: string; // user id that received it
  status: ConnectionStatus;
  createdAt: Timestamp | null;
  respondedAt: Timestamp | null; // set when accepted
}

/** Contact a student opts to share, stored at users/{id}/contact/card. Only the student,
 *  staff, and ACCEPTED connections may read it (firestore.rules). Absent fields = not shared. */
export interface ContactCard {
  email?: string;
  phone?: string;
  updatedAt?: Timestamp | null;
}

/** A house-only 1:1 message thread between two students, keyed by the canonical sorted pair id
 *  (pairKey, shared with connections). Messages live in its `messages` subcollection. */
export interface Thread {
  id: string;
  users: string[]; // the two student ids (emails), sorted
  houseId: HouseId;
  createdAt: Timestamp | null;
  lastText?: string;
  lastFrom?: string;
  lastAt?: Timestamp | null;
}

export interface Message {
  id: string;
  from: string; // sender user id
  text: string;
  createdAt: Timestamp | null;
}

export type NotificationType = 'award' | 'system' | 'connect' | 'message' | 'job';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body?: string;
  read: boolean;
  createdAt: Timestamp | null;
  link?: string; // in-app route to open when tapped
  fromName?: string;
  postId?: string; // the board post an interest ping refers to
}

/** An opportunity-board post: a job, project, or gig. Posted by faculty, admins, and house
 *  leaders; readable by every member. Stored in the top-level `posts` collection. */
export interface BoardPost {
  id: string;
  type: PostType;
  title: string;
  description: string;
  link?: string; // apply / learn-more URL
  contactEmail?: string;
  deadline?: Timestamp | null;
  meetingDate?: Timestamp | null; // optional meeting / event day
  location?: string | null; // optional location (room, building, or link)
  imageUrl?: string | null; // optional flyer / photo (Cloud Storage download URL)
  imagePath?: string | null; // its Storage path, kept so the image can be deleted with the post
  postedBy: string; // user id (email)
  postedByName: string;
  postedByHouse?: HouseId | null; // the poster's house, for a leader badge
  createdAt: Timestamp | null;
  updatedAt?: Timestamp | null;
}

/** A student's "I'm interested" on a board post, stored at posts/{postId}/interests/{studentId}.
 *  Readable by the post's author (and admins) so they can see and reach interested students. */
export interface BoardInterest {
  id: string; // student id
  name: string;
  houseId: HouseId | null;
  major: string | null;
  createdAt: Timestamp | null;
}

export interface PointAward {
  id: string;
  studentId: string;
  studentName?: string;
  houseId: HouseId;
  seasonId: string;
  category: CategoryKey;
  amount: number;
  note: string;
  awardedBy: string;
  awardedByName?: string;
  awardedAt: Timestamp | null; // null while the server timestamp is pending
}
