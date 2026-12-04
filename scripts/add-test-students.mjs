// Creates two TEST student accounts on the live project (email + random 6-digit PIN), shaped
// exactly like a /join self-signup: role student, unsorted, in the lobby, NOT checked in, in the
// active season. Each is tagged importTag='test-students' so they can be removed later with:
//   node scripts/remove-import-batch.mjs --tag=test-students           (preview)
//   node scripts/remove-import-batch.mjs --tag=test-students --delete  (Firestore docs)
// (remove-import-batch only deletes the Firestore docs; delete the Auth users in the Firebase console.)
//
// Logins are written to backups/test-student-logins.txt (git-ignored), never printed.
// Re-running is safe: an existing test account is skipped, not overwritten.
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { randomInt } from 'crypto';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const root = process.cwd();
const sa = JSON.parse(readFileSync(resolve(root, 'service-account.json'), 'utf8'));
const app = initializeApp({ projectId: sa.project_id, credential: cert(sa) });
const auth = getAuth(app);
const db = getFirestore(app);

const TESTERS = [
  { email: 'test.student1@cmiihouse.test', name: 'Test Student One' },
  { email: 'test.student2@cmiihouse.test', name: 'Test Student Two' },
];

const seasons = await db.collection('seasons').where('status', '==', 'active').get();
if (seasons.size !== 1) throw new Error(`Expected exactly one active season, found ${seasons.size}`);
const seasonId = seasons.docs[0].id;

const lines = [];
for (const t of TESTERS) {
  const id = t.email.toLowerCase();
  const ref = db.collection('users').doc(id);
  if ((await ref.get()).exists) { console.log(`skip ${id} (already exists)`); continue; }
  const pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const user = await auth.createUser({ email: id, password: pin, displayName: t.name, emailVerified: true });
  await ref.set({
    email: id,
    displayName: t.name,
    role: 'student',
    houseId: null,
    sorted: false,
    sortedAt: null,
    seasonId,
    totalPoints: 0,
    major: null,
    classYear: null,
    pantherId: null,
    phone: null,
    authLinked: true,
    lobbyState: true,
    createdAt: FieldValue.serverTimestamp(),
    uid: user.uid,
    importTag: 'test-students',
  });
  lines.push(`${t.name}\n  email: ${id}\n  PIN:   ${pin}\n`);
  console.log(`created ${id} (season ${seasonId})`);
}

if (lines.length) {
  mkdirSync(resolve(root, 'backups'), { recursive: true });
  const file = resolve(root, 'backups', 'test-student-logins.txt');
  writeFileSync(file, `CMII House test student logins (created ${new Date().toISOString()})\nSign in at https://cmii-house.vercel.app/login\n\n${lines.join('\n')}`, { flag: 'a' });
  console.log('logins written to', file);
}
process.exit(0);
