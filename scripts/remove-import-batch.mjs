// Removes a tagged CSV-import batch from the live project.
//
//   node scripts/remove-import-batch.mjs --tag=gosolar-fall-2026            # PREVIEW ONLY (deletes nothing)
//   node scripts/remove-import-batch.mjs --tag=gosolar-fall-2026 --delete   # actually delete
//   ... --delete --force                                                    # also delete batch members who earned points
//
// Safety: only deletes users whose importTag matches AND role === 'student'. It loads the
// newest roster-snapshot-*.json and HARD-REFUSES to delete anyone listed there (the people who
// were already in the system). Batch members with points are skipped unless --force.
import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const tag = arg('tag');
const doDelete = process.argv.includes('--delete');
const force = process.argv.includes('--force');

if (!tag) {
  console.error('✖ Pass --tag=<batch label>. Run without --delete first to preview.');
  process.exit(1);
}

const cwd = process.cwd();
const sa = JSON.parse(readFileSync(resolve(cwd, 'service-account.json'), 'utf8'));

// Load the newest baseline snapshot and build a protected-id set.
const snapFiles = readdirSync(cwd).filter((f) => /^roster-snapshot-.*\.json$/.test(f)).sort();
if (snapFiles.length === 0) {
  console.error('✖ No roster-snapshot-*.json found. Run scripts/roster-snapshot.mjs first — removal is blocked without a baseline.');
  process.exit(1);
}
const baseline = JSON.parse(readFileSync(resolve(cwd, snapFiles[snapFiles.length - 1]), 'utf8'));
const protectedIds = new Set(baseline.users.map((u) => u.id));
console.log(`Baseline: ${snapFiles[snapFiles.length - 1]} — ${protectedIds.size} protected users.`);

const app = initializeApp({ projectId: sa.project_id, credential: cert(sa) });
const db = getFirestore(app);

const snap = await db.collection('users').where('importTag', '==', tag).get();
const matches = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

const protectedHits = matches.filter((m) => protectedIds.has(m.id));
const notStudents = matches.filter((m) => m.role !== 'student');
const withPoints = matches.filter((m) => (m.totalPoints ?? 0) > 0);
const deletable = matches.filter(
  (m) => !protectedIds.has(m.id) && m.role === 'student' && (force || (m.totalPoints ?? 0) === 0),
);

console.log(`\nTag "${tag}": ${matches.length} matching user(s).`);
if (protectedHits.length) console.log(`  ⚠ ${protectedHits.length} are in the baseline and will NEVER be deleted: ${protectedHits.map((m) => m.id).join(', ')}`);
if (notStudents.length) console.log(`  • ${notStudents.length} are not students (skipped).`);
if (withPoints.length) console.log(`  • ${withPoints.length} have earned points${force ? ' (will delete — --force)' : ' (skipped; use --force to delete)'}.`);
console.log(`\nWould delete ${deletable.length} student(s):`);
for (const m of deletable) console.log(`    ${m.displayName?.padEnd(28) ?? ''} ${m.id}`);

if (!doDelete) {
  console.log('\nPREVIEW ONLY. Re-run with --delete to remove them.');
  process.exit(0);
}

let n = 0;
for (let i = 0; i < deletable.length; i += 400) {
  const batch = db.batch();
  for (const m of deletable.slice(i, i + 400)) batch.delete(db.doc(`users/${m.id}`));
  await batch.commit();
  n += Math.min(400, deletable.length - i);
}
console.log(`\n✓ Deleted ${n} student(s) tagged "${tag}". Baseline users untouched.`);
process.exit(0);
