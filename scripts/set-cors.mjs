// Apply cors.json to the Cloud Storage bucket so the deployed web app can upload profile
// photos (fixes "storage/unknown" on upload). Run from the project root:
//
//   node scripts/set-cors.mjs
//
// Uses the gitignored service-account.json for auth. Pass a bucket name as the first arg to
// override the default. Avatar writes stay protected by storage.rules regardless of CORS.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// @google-cloud/storage is CommonJS; require it so Node's ESM loader doesn't choke on the import.
const require = createRequire(import.meta.url);
const { Storage } = require('@google-cloud/storage');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUCKET = process.argv[2] || 'cmiihouse.firebasestorage.app';

const cors = JSON.parse(readFileSync(path.join(root, 'cors.json'), 'utf8'));
const storage = new Storage({ keyFilename: path.join(root, 'service-account.json'), projectId: 'cmiihouse' });
const bucket = storage.bucket(BUCKET);

const [before] = await bucket.getMetadata();
console.log('Bucket   :', BUCKET);
console.log('CORS was :', JSON.stringify(before.cors ?? null));
await bucket.setCorsConfiguration(cors);
const [after] = await bucket.getMetadata();
console.log('CORS now :', JSON.stringify(after.cors));
console.log('\nDone — retry the photo upload (hard-refresh the app first).');
