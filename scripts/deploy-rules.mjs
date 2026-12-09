// Publishes firestore.rules to Firebase, using the same service-account secret
// as the results sync. Run from GitHub: Actions → Deploy Firestore rules.
import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getSecurityRules } from 'firebase-admin/security-rules';

const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!sa.project_id) throw new Error('FIREBASE_SERVICE_ACCOUNT secret is missing or invalid');
initializeApp({ credential: cert(sa) });

const source = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const ruleset = await getSecurityRules().releaseFirestoreRulesetFromSource(source);
console.log(`Published Firestore rules to ${sa.project_id} (ruleset ${ruleset.name})`);
