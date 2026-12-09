// Live backend: Firebase Auth + Firestore, loaded from Google's CDN.
const V = '10.12.2';
const base = `https://www.gstatic.com/firebasejs/${V}`;

export async function createFirebaseBackend(cfg) {
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const A = await import(`${base}/firebase-auth.js`);
  const F = await import(`${base}/firebase-firestore.js`);

  const app = initializeApp(cfg.firebase);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const LINK_KEY = 'sanTipping.emailForSignIn';

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  const gameFromDoc = (d) => {
    const g = { id: d.id, ...d.data() };
    if (g.start && g.start.toMillis) g.startMs = g.start.toMillis();
    return g;
  };

  return {
    mode: 'live',
    now: () => Date.now(),

    onAuth(cb) {
      return A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: (u.email || '').toLowerCase() } : null));
    },
    async sendEmailLink(email) {
      const url = location.origin + location.pathname;
      await A.sendSignInLinkToEmail(auth, email, { url, handleCodeInApp: true });
      store.set(LINK_KEY, email);
    },
    async completeEmailLinkIfPresent(askEmail) {
      if (!A.isSignInWithEmailLink(auth, location.href)) return false;
      let email = store.get(LINK_KEY);
      if (!email) email = await askEmail();
      if (!email) return false;
      await A.signInWithEmailLink(auth, email, location.href);
      store.del(LINK_KEY);
      history.replaceState(null, '', location.pathname);
      return true;
    },
    async signInGoogle() {
      await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    },
    async signOut() { await A.signOut(auth); },

    async getProfile(uid) {
      const d = await F.getDoc(F.doc(db, 'users', uid));
      return d.exists() ? { uid, ...d.data() } : null;
    },
    async createProfile(uid, email, name, joinCode) {
      const batch = F.writeBatch(db);
      batch.set(F.doc(db, 'private', uid), { email: auth.currentUser?.email || email, joinCode: (joinCode || '').trim().toUpperCase() });
      batch.set(F.doc(db, 'users', uid), { name, approved: false, createdAt: F.serverTimestamp() });
      await batch.commit();
    },
    async updateName(uid, name) {
      await F.updateDoc(F.doc(db, 'users', uid), { name });
    },

    async getLadder(year) {
      const d = await F.getDoc(F.doc(db, 'meta', `ladder_${year}`));
      return d.exists() ? d.data() : null;
    },
    async getGames(year, round) {
      const q = F.query(F.collection(db, 'games'), F.where('year', '==', year), F.where('round', '==', round));
      const snap = await F.getDocs(q);
      return snap.docs.map(gameFromDoc).sort((a, b) => a.startMs - b.startMs);
    },
    async getMyTips(uid, year, round) {
      const q = F.query(F.collection(db, 'tips'), F.where('uid', '==', uid), F.where('year', '==', year), F.where('round', '==', round));
      const snap = await F.getDocs(q);
      const out = {};
      snap.docs.forEach((d) => { const t = d.data(); out[t.gameId] = t; });
      return out;
    },
    async saveTip(uid, game, team, margin) {
      await F.setDoc(F.doc(db, 'tips', `${game.id}_${uid}`), {
        uid, gameId: game.id, year: game.year, round: game.round, team,
        margin: margin == null ? null : Math.round(margin),
        updatedAt: F.serverTimestamp(),
      });
    },
    async getRound(year, round) {
      const d = await F.getDoc(F.doc(db, 'rounds', `${year}_${round}`));
      return d.exists() ? d.data() : null;
    },
    async getUsers({ withEmail = false } = {}) {
      const snap = await F.getDocs(F.collection(db, 'users'));
      const users = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
      if (withEmail) {
        const priv = await F.getDocs(F.collection(db, 'private'));
        const emails = Object.fromEntries(priv.docs.map((d) => [d.id, d.data().email]));
        users.forEach((u) => (u.email = emails[u.uid] || ''));
      }
      return users;
    },

    // Admin
    async setApproved(uid, approved) {
      await F.updateDoc(F.doc(db, 'users', uid), { approved });
      await this.forceRecalc();
    },
    async setMultiplier(gameId, multiplier) {
      await F.updateDoc(F.doc(db, 'games', gameId), { multiplier });
    },
    async setManual(gameId, manual) {
      await F.updateDoc(F.doc(db, 'games', gameId), { manual });
    },
    async forceRecalc() {
      await F.setDoc(F.doc(db, 'meta', 'sync'), { force: true }, { merge: true });
    },
    adminNote: 'Changes appear on the ladder after the next results sync (within about 15 minutes on game days, or overnight otherwise).',
  };
}
