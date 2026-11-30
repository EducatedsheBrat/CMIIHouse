// Populate the public People directory for students who were created before the directory shipped
// (new sign-ins self-heal via ProfileSync, but this fills in everyone at once). Run once:
//
//   node scripts/backfill-profiles.mjs
//
// Uses the gitignored service-account.json. Writes only shareable fields — never email/phone/pantherId.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const admin = require('firebase-admin');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
admin.initializeApp({ credential: admin.credential.cert(path.join(root, 'service-account.json')) });
const db = admin.firestore();

const snap = await db.collection('users').where('role', '==', 'student').get();
const students = snap.docs.filter((d) => d.get('houseId')); // sorted students only
console.log(`Found ${students.length} sorted students.`);

let written = 0;
for (let i = 0; i < students.length; i += 400) {
  const batch = db.batch();
  for (const d of students.slice(i, i + 400)) {
    const u = d.data();
    const profile = {
      id: d.id,
      displayName: u.displayName,
      houseId: u.houseId ?? null,
      major: u.major ?? null,
      classYear: u.classYear ?? null,
      bio: u.bio ?? null,
      skillsSoftware: u.skillsSoftware ?? [],
      skillsHardware: u.skillsHardware ?? [],
      badges: u.badges ?? [],
      selfBadges: u.selfBadges ?? [],
      leader: u.leader ?? false,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (u.photoURL) profile.photoURL = u.photoURL;
    batch.set(db.collection('profiles').doc(d.id), profile);
    written += 1;
  }
  await batch.commit();
}

console.log(`Done — wrote ${written} public profiles.`);
process.exit(0);
