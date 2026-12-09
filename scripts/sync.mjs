// Entry point run by GitHub Actions. Needs two secrets:
//   FIREBASE_SERVICE_ACCOUNT  the service-account JSON from Firebase
//   CONTACT_EMAIL             your email, sent to Squiggle so they can reach you
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import { runSync, fetchSquiggleGames } from './sync-core.mjs';

const YEAR = Number(process.env.SEASON || 2027);
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!sa.project_id) throw new Error('FIREBASE_SERVICE_ACCOUNT secret is missing or invalid');
initializeApp({ credential: cert(sa) });
const db = getFirestore();

const store = {
  async getGames(year) {
    const snap = await db.collection('games').where('year', '==', year).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },
  async putGames(games) {
    for (let i = 0; i < games.length; i += 400) {
      const batch = db.batch();
      for (const g of games.slice(i, i + 400)) {
        const { id, ...fields } = g;
        batch.set(db.collection('games').doc(id), { ...fields, start: Timestamp.fromMillis(g.startMs), syncedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      await batch.commit();
    }
  },
  async getRounds(year) {
    const snap = await db.collection('rounds').where('year', '==', year).get();
    return snap.docs.map((d) => d.data());
  },
  async putRound(year, round, data) {
    await db.collection('rounds').doc(`${year}_${round}`).set({ year, ...data });
  },
  async getTips(year, round) {
    const snap = await db.collection('tips').where('year', '==', year).where('round', '==', round).get();
    return snap.docs.map((d) => d.data());
  },
  async getApprovedUsers() {
    const snap = await db.collection('users').where('approved', '==', true).get();
    return Object.fromEntries(snap.docs.map((d) => [d.id, d.data().name || 'Tipster']));
  },
  async getSyncState() {
    const d = await db.collection('meta').doc('sync').get();
    return d.exists ? d.data() : null;
  },
  async putSyncState(data) {
    await db.collection('meta').doc('sync').set(data, { merge: true });
  },
  async putLadder(year, data) {
    await db.collection('meta').doc(`ladder_${year}`).set({ year, ...data });
  },
};

const ua = `SanStaffFootyTipping/1.0 (${process.env.CONTACT_EMAIL || 'no contact set'})`;
const squiggleGames = await fetchSquiggleGames(YEAR, ua);
const result = await runSync({ year: YEAR, store, squiggleGames });
console.log('done', result);
