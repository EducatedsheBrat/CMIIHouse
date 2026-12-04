// READ-ONLY against Firestore. Dumps every collection (+ one level of subcollections) to backups/cmiihouse-<time>.json.
// Run from the repo root: node scripts/backup-live.mjs   (needs service-account.json)
import { readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
const root = process.cwd();
const sa = JSON.parse(readFileSync(resolve(root, 'service-account.json'), 'utf8'));
const db = getFirestore(initializeApp({ projectId: sa.project_id, credential: cert(sa) }));
const ser = (v) => v instanceof Timestamp ? { __ts: v.toDate().toISOString() } : Array.isArray(v) ? v.map(ser) : v && typeof v === 'object' && v.constructor === Object ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ser(x)])) : v;
const out = {}; const counts = {};
for (const col of await db.listCollections()) {
  const snap = await col.get(); counts[col.id] = snap.size;
  out[col.id] = {};
  for (const d of snap.docs) {
    const entry = { data: ser(d.data()) };
    const subs = await d.ref.listCollections();
    for (const s of subs) { const ss = await s.get(); entry[s.id] = Object.fromEntries(ss.docs.map(x => [x.id, ser(x.data())])); counts[`${col.id}/*/${s.id}`] = (counts[`${col.id}/*/${s.id}`] ?? 0) + ss.size; }
    out[col.id][d.id] = entry;
  }
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = resolve(root, 'backups', `cmiihouse-${stamp}.json`);
writeFileSync(file, JSON.stringify({ project: sa.project_id, takenAt: new Date().toISOString(), counts, data: out }, null, 1));
console.log('counts', counts);
const seasons = Object.entries(out.seasons ?? {}).map(([id, e]) => `${id}:${e.data.status}`);
console.log('seasons', seasons);
console.log('houses', Object.entries(out.houses ?? {}).map(([id, e]) => `${id}=${e.data.totalPoints ?? 0}pts season=${e.data.seasonId}`));
const users = Object.values(out.users ?? {}).map(e => e.data);
const by = {}; for (const u of users) { const k = `${u.role}${u.pendingRole ? '(pending ' + u.pendingRole + ')' : ''}/${u.sorted ? 'sorted' : 'unsorted'}`; by[k] = (by[k] ?? 0) + 1; }
console.log('users', by);
console.log('wrote', file);
process.exit(0);
