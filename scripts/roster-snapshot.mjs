// READ-ONLY. Snapshots every users/* doc in the live project so we have a baseline
// of who is already in the system before any CSV import. Writes nothing to Firestore.
import { readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const sa = JSON.parse(readFileSync(resolve(process.cwd(), 'service-account.json'), 'utf8'));
const app = initializeApp({ projectId: sa.project_id, credential: cert(sa) });
const db = getFirestore(app);

const snap = await db.collection('users').get();
const users = snap.docs
  .map((d) => {
    const u = d.data();
    const created = u.createdAt?.toDate?.() ?? null;
    return {
      id: d.id,
      name: u.displayName ?? '',
      role: u.role ?? '',
      houseId: u.houseId ?? null,
      sorted: !!u.sorted,
      seasonId: u.seasonId ?? '',
      pantherId: u.pantherId ?? null,
      authLinked: u.authLinked === true || typeof u.uid === 'string',
      createdAt: created ? created.toISOString() : null,
    };
  })
  .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));

const stamp = new Date();
const out = { project: sa.project_id, takenAt: stamp.toISOString(), count: users.length, users };
const file = resolve(process.cwd(), `roster-snapshot-${stamp.toISOString().slice(0, 10)}.json`);
writeFileSync(file, JSON.stringify(out, null, 2));

const byRole = users.reduce((m, u) => ((m[u.role] = (m[u.role] ?? 0) + 1), m), {});
console.log(`\nLIVE project: ${sa.project_id}`);
console.log(`Total users already in the system: ${users.length}`);
console.log('By role:', JSON.stringify(byRole));
console.log('\nrole      sorted  name                              email');
console.log('-'.repeat(92));
for (const u of users) {
  console.log(
    `${u.role.padEnd(9)} ${(u.sorted ? 'yes' : 'no').padEnd(6)}  ${u.name.slice(0, 32).padEnd(33)} ${u.id}`,
  );
}
console.log(`\nSnapshot written to: ${file}`);
process.exit(0);
