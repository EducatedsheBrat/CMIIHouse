// Shared by the web app and the Node seed script — keep this file free of
// browser, Next.js, or Firebase imports.

export const HOUSE_IDS = ['lumina', 'kaizen', 'ase', 'doron'] as const;
export type HouseId = (typeof HOUSE_IDS)[number];

export type HouseIconKind = 'sun' | 'diamond' | 'star' | 'triangle';

export interface HouseMeta {
  id: HouseId;
  name: string;
  motto: string;
  description: string;
  color: string;
  icon: HouseIconKind;
  /** The house panther's signature pose. */
  pantherPose: string;
}

export const HOUSES: Record<HouseId, HouseMeta> = {
  lumina: {
    id: 'lumina',
    name: 'Lumina',
    motto: 'Vision & Light',
    description: 'Latin for light. Lumina sees what others miss and lights the path for everyone who follows.',
    color: '#522FA7',
    icon: 'sun',
    pantherPose: 'Head raised, looking ahead',
  },
  doron: {
    id: 'doron',
    name: 'Doron',
    motto: 'Gifts & Talents',
    description: 'Hebrew for gift. Doron believes every member carries a talent worth sharing with the world.',
    color: '#851D2B',
    icon: 'diamond',
    pantherPose: 'One paw extended in offering',
  },
  ase: {
    id: 'ase',
    name: 'Asé',
    motto: 'Creative Power',
    description: 'Yoruba for the power to make things happen. Asé turns imagination into work that moves people.',
    color: '#E0A82E',
    icon: 'star',
    pantherPose: 'Roaring mid-leap',
  },
  kaizen: {
    id: 'kaizen',
    name: 'Kaizen',
    motto: 'Continuous Improvement',
    description: 'Japanese for change for the better. Kaizen grows a little every day and never stops leveling up.',
    color: '#10B981',
    icon: 'triangle',
    pantherPose: 'In stride, running forward',
  },
};

/**
 * The sorting wheel, clockwise from the pointer at 12 o'clock.
 * Degrees match CSS conic-gradient angles.
 */
export const WHEEL_SECTIONS: ReadonlyArray<{ houseId: HouseId; start: number; end: number }> = [
  { houseId: 'lumina', start: 0, end: 90 },
  { houseId: 'doron', start: 90, end: 180 },
  { houseId: 'ase', start: 180, end: 270 },
  { houseId: 'kaizen', start: 270, end: 360 },
];

/** The five "classic" categories — these carry admin-configurable quick-pick amounts and rates. */
export const CATEGORY_KEYS = ['academic', 'participation', 'service', 'challenge', 'character'] as const;
/** A classic category that supports admin-configured presets/rates (see useAwardPresets). */
export type PresetCategoryKey = (typeof CATEGORY_KEYS)[number];

/** The two ledger badges — fixed-value award paths that sit alongside the five categories. */
export const LEDGER_KEYS = ['points', 'xp'] as const;
export type LedgerKey = (typeof LEDGER_KEYS)[number];

/** Every award category: the five classic ones plus the Points and XP ledgers. */
export const ALL_CATEGORY_KEYS = [...CATEGORY_KEYS, ...LEDGER_KEYS] as const;
export type CategoryKey = (typeof ALL_CATEGORY_KEYS)[number];

export interface CategoryMeta {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  color: string;
}

export const CATEGORIES: Record<CategoryKey, CategoryMeta> = {
  academic: { key: 'academic', label: 'Academic Excellence', shortLabel: 'Academic', color: '#3FB8AF' },
  participation: { key: 'participation', label: 'Event Participation', shortLabel: 'Participation', color: '#F08A4B' },
  service: { key: 'service', label: 'Community Service', shortLabel: 'Service', color: '#E86A92' },
  challenge: { key: 'challenge', label: 'House Challenge', shortLabel: 'Challenge', color: '#E04848' },
  character: { key: 'character', label: 'Character & Leadership', shortLabel: 'Character', color: '#C3CAD9' },
  points: { key: 'points', label: 'Points', shortLabel: 'Points', color: '#F2C14E' },
  xp: { key: 'xp', label: 'XP', shortLabel: 'XP', color: '#5BC8F5' },
};

export function isLedgerKey(value: unknown): value is LedgerKey {
  return value === 'points' || value === 'xp';
}

export const ROLES = ['student', 'faculty', 'admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

// ---------- Opportunity board ----------
export const POST_TYPES = ['job', 'project', 'gig', 'event', 'studyAbroad'] as const;
export type PostType = (typeof POST_TYPES)[number];

export interface PostTypeMeta {
  label: string;
  color: string;
}

export const POST_TYPE_META: Record<PostType, PostTypeMeta> = {
  job: { label: 'Job', color: '#5B8DBE' },
  project: { label: 'Project', color: '#9B6BA3' },
  gig: { label: 'Gig', color: '#6AAB6E' },
  event: { label: 'Event', color: '#E0813A' },
  studyAbroad: { label: 'Study Abroad', color: '#14B8A6' },
};

export function isPostType(value: unknown): value is PostType {
  return typeof value === 'string' && (POST_TYPES as readonly string[]).includes(value);
}

/** Max lengths, mirrored in firestore.rules — keep them in sync. */
export const POST_LIMITS = { title: 120, description: 2000, link: 500, email: 120, location: 120, imageUrl: 1500, imagePath: 300 } as const;

export const NOTE_MAX_LENGTH = 280;

export const COLORS = {
  royal: '#0F1B2D',
  night: '#0F1B2D',
  panel: '#1A2940',
  parchment: '#F5E6C8',
  gold: '#D4A843',
  goldLight: '#EBCB7A',
} as const;

// ---------- Profile badges ----------
// A small, expandable catalog. `grant` decides who may award a badge:
//   'staff' — academic honors; only faculty/admins can grant them (verified records).
//   'self'  — students add these to their own profile.
// Add more by appending here; ids are stored on the user doc, so keep ids stable.

export type BadgeGrant = 'staff' | 'self';

export interface BadgeMeta {
  id: string;
  label: string;
  description: string;
  grant: BadgeGrant;
  color: string;
}

export const BADGES: readonly BadgeMeta[] = [
  // Academic — granted by staff
  { id: 'all-as', label: 'All A’s', description: 'Straight A’s for the term.', grant: 'staff', color: '#D4A843' },
  { id: 'gpa-40', label: '4.0 GPA', description: 'A perfect 4.0 grade point average.', grant: 'staff', color: '#D4A843' },
  { id: 'gpa-35', label: '3.5+ GPA', description: 'A 3.5 or higher GPA.', grant: 'staff', color: '#5B8DBE' },
  { id: 'gpa-30', label: '3.0+ GPA', description: 'A 3.0 or higher GPA.', grant: 'staff', color: '#5B8DBE' },
  { id: 'deans-list', label: 'Dean’s List', description: 'Named to the Dean’s List.', grant: 'staff', color: '#9B6BA3' },
  { id: 'honor-roll', label: 'Honor Roll', description: 'Earned a place on the Honor Roll.', grant: 'staff', color: '#9B6BA3' },
  { id: 'perfect-attendance', label: 'Perfect Attendance', description: 'Never missed a session.', grant: 'staff', color: '#6AAB6E' },
  // Availability / interest — students add these themselves
  { id: 'open-to-collab', label: 'Open to Collaborate', description: 'Looking to join or start projects.', grant: 'self', color: '#6AAB6E' },
  { id: 'looking-for-team', label: 'Looking for a Team', description: 'Seeking teammates for a project.', grant: 'self', color: '#F08A4B' },
  { id: 'freelance-ready', label: 'Freelance-Ready', description: 'Available for freelance or contract work.', grant: 'self', color: '#3FB8AF' },
  { id: 'happy-to-mentor', label: 'Happy to Mentor', description: 'Willing to help other students.', grant: 'self', color: '#E86A92' },
] as const;

export const BADGES_BY_ID: Record<string, BadgeMeta> = Object.fromEntries(BADGES.map((b) => [b.id, b]));
export const STAFF_BADGE_IDS: readonly string[] = BADGES.filter((b) => b.grant === 'staff').map((b) => b.id);
export const SELF_BADGE_IDS: readonly string[] = BADGES.filter((b) => b.grant === 'self').map((b) => b.id);

/** Max counts, mirrored in firestore.rules — keep them in sync. */
export const PROFILE_LIMITS = { bio: 400, skillTag: 40, skills: 20, selfBadges: 8, badges: 20 } as const;

export type ProfileVisibility = 'house' | 'app';
export const PROFILE_VISIBILITIES: readonly ProfileVisibility[] = ['house', 'app'];

export function isProfileVisibility(v: unknown): v is ProfileVisibility {
  return v === 'house' || v === 'app';
}

export function isHouseId(value: unknown): value is HouseId {
  return typeof value === 'string' && (HOUSE_IDS as readonly string[]).includes(value);
}

export function isCategoryKey(value: unknown): value is CategoryKey {
  return typeof value === 'string' && (ALL_CATEGORY_KEYS as readonly string[]).includes(value);
}

/** True for a classic category that has admin-configured presets/rates (not a ledger badge). */
export function isPresetCategory(value: unknown): value is PresetCategoryKey {
  return typeof value === 'string' && (CATEGORY_KEYS as readonly string[]).includes(value);
}

// ---------- Points & XP ledgers ----------
// Fixed-value award buttons shown when faculty pick the Points or XP badge on the
// Award screen. Hardcoded for now; they can move to Admin → Point Standards later.
// Each award is stored as category 'points' | 'xp' with the item label as its note.

export interface LedgerAward {
  label: string;
  amount: number;
}

export const POINTS_AWARDS: readonly LedgerAward[] = [
  { label: 'Prof. Office Visits', amount: 1 },
  { label: 'House Meetings', amount: 2 },
  { label: 'CMII Workshops', amount: 5 },
  { label: '‘A’ Final Grades', amount: 5 },
];

export const XP_AWARDS: readonly LedgerAward[] = [
  { label: 'Portfolio Assets', amount: 10 },
  { label: 'Project Collaboration', amount: 25 },
  { label: 'Certifications', amount: 50 },
  { label: 'Internships', amount: 50 },
  { label: 'Stakeholder Asset', amount: 500 },
  // Multipliers: for Dec 4th these award a flat value, with the ×N kept in the label/note.
  // The real "multiply existing points" logic can come later.
  { label: 'Project Leadership ×2', amount: 2 },
  { label: 'Paid Assignments ×1', amount: 1 },
];

export const LEDGER_AWARDS: Record<LedgerKey, readonly LedgerAward[]> = { points: POINTS_AWARDS, xp: XP_AWARDS };

// ---------- Journey Map items ----------
// Named, fixed-rate award actions from the LeaderQuest Journey Map. They sit
// ALONGSIDE the five categories: faculty pick an item and enter a count, and it
// awards count × rate. Each item still counts toward one of the five categories
// (for the house tally, stats, and Firestore rules) — that mapping is invisible
// on the Award screen. Admins can edit the live list under Admin → Point Standards;
// these defaults are the fallback when no list has been saved yet.

export type JourneyGroup = 'points' | 'xp';
export const JOURNEY_GROUPS = ['points', 'xp'] as const;
export const JOURNEY_GROUP_LABELS: Record<JourneyGroup, string> = { points: 'Points', xp: 'XP' };

export interface JourneyItem {
  id: string;
  label: string;
  group: JourneyGroup;
  /** Points awarded per unit. */
  rate: number;
  /** Singular unit shown after a count, e.g. 'visit', 'A', '$'. */
  unit: string;
  /** Which of the five categories this award counts toward (storage + stats). */
  category: CategoryKey;
}

export const DEFAULT_JOURNEY_ITEMS: readonly JourneyItem[] = [
  { id: 'office-visits', label: 'Prof. Office Visits', group: 'points', rate: 1, unit: 'visit', category: 'academic' },
  { id: 'house-meetings', label: 'House Meetings', group: 'points', rate: 2, unit: 'meeting', category: 'participation' },
  { id: 'cmii-workshops', label: 'CMII Workshops', group: 'points', rate: 5, unit: 'workshop', category: 'participation' },
  { id: 'a-final-grades', label: '‘A’ Final Grades', group: 'points', rate: 5, unit: 'A', category: 'academic' },
  { id: 'project-leadership', label: 'Project Leadership', group: 'xp', rate: 2, unit: 'project', category: 'character' },
  { id: 'paid-assignments', label: 'Paid Assignments', group: 'xp', rate: 1, unit: '$', category: 'character' },
  { id: 'portfolio-assets', label: 'Portfolio Assets', group: 'xp', rate: 10, unit: 'asset', category: 'academic' },
  { id: 'project-collaboration', label: 'Project Collaboration', group: 'xp', rate: 25, unit: 'project', category: 'character' },
  { id: 'certifications', label: 'Certifications', group: 'xp', rate: 50, unit: 'certification', category: 'academic' },
  { id: 'internships', label: 'Internships', group: 'xp', rate: 50, unit: 'internship', category: 'character' },
  { id: 'stakeholder-asset', label: 'Stakeholder Asset', group: 'xp', rate: 500, unit: 'asset', category: 'character' },
];

export function isJourneyGroup(value: unknown): value is JourneyGroup {
  return value === 'points' || value === 'xp';
}

/** Plural form of a journey item's unit for display, e.g. 'visit' → 'visits', 'A' → 'A’s', '$' → '$'. */
export function pluralUnit(unit: string): string {
  if (unit === '$') return '$';
  if (unit === 'A') return 'A’s';
  if (!/[a-z]$/i.test(unit)) return unit; // symbols stay as-is
  return unit.endsWith('s') ? unit : `${unit}s`;
}

/** Normalizes an email into the users/{id} document key. */
export function userKey(email: string): string {
  return email.trim().toLowerCase();
}
