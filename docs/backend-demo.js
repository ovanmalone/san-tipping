// Demo backend: made-up fixture, results and tipsters, kept in memory.
// Used when no Firebase config is set, so you can try the app before setup.
import { scoreRound, buildLadder, effectiveResult, startMs } from './scoring.js';

const TEAMS = ['Adelaide', 'Brisbane Lions', 'Carlton', 'Collingwood', 'Essendon', 'Fremantle', 'Geelong', 'Gold Coast',
  'Greater Western Sydney', 'Hawthorn', 'Melbourne', 'North Melbourne', 'Port Adelaide', 'Richmond', 'St Kilda',
  'Sydney', 'West Coast', 'Western Bulldogs'];
const VENUES = ['M.C.G.', 'S.C.G.', 'Marvel Stadium', 'Adelaide Oval', 'Gabba', 'Perth Stadium', 'Sydney Showground', 'Kardinia Park', 'Carrara'];
const NAMES = ['Priya (ICU)', 'Tom R', 'Mel from Theatres', 'Dr Josh', 'Leanne', 'Sam K', 'Hannah (Maternity)', 'Raj',
  'Bec', 'Nathan P', 'Grace', 'Mick (Facilities)', 'Ana', 'Chris W'];

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function buildWorld(now) {
  const rand = rng(2027);
  const DAY = 86400000;
  // Round 3 started yesterday evening; rounds 1–2 are done; 4 is next week.
  const r3start = new Date(now - DAY); r3start.setHours(19, 30, 0, 0);
  const games = [];
  let id = 50000;
  for (let round = 1; round <= 5; round++) {
    const thu = r3start.getTime() + (round - 3) * 7 * DAY;
    const order = [...TEAMS].sort(() => rand() - 0.5);
    // Hours after Thursday 7:30pm: Thu night, Fri night, four on Saturday, three on Sunday.
    const slots = [0, 24, 41.5, 42.67, 44.75, 48.08, 65.67, 67.83, 70.17];
    for (let i = 0; i < 9; i++) {
      const start = thu + Math.round(slots[i] * 60) * 60000;
      const g = { id: String(id++), year: 2027, round, roundname: `Round ${round}`, hteam: order[i * 2], ateam: order[i * 2 + 1],
        venue: VENUES[i], startMs: start, hscore: null, ascore: null, complete: 0, multiplier: 1 };
      if (start < now) {
        const hs = 50 + Math.floor(rand() * 70), as = 50 + Math.floor(rand() * 70);
        const finished = start + 3 * 3600000 < now;
        g.hscore = finished ? hs : Math.floor(hs * 0.6);
        g.ascore = finished ? (round === 2 && i === 4 ? hs : as) : Math.floor(as * 0.6); // one draw in round 2
        g.complete = finished ? 100 : 62;
      }
      games.push(g);
    }
  }
  const users = [{ uid: 'me', name: 'You', email: 'you@example.com', approved: true }];
  NAMES.forEach((n, i) => users.push({ uid: `u${i}`, name: n, email: `${n.split(' ')[0].toLowerCase()}@example.com`, approved: i !== 3 }));
  users.push({ uid: 'u99', name: 'New starter', email: 'new@example.com', approved: false });

  const tips = {};
  for (const u of users) {
    for (const g of games) {
      if (u.uid === 'me' && g.round >= 3) continue; // leave the current round for you to try
      if (g.startMs > now && u.uid !== 'me') { if (rand() < 0.5) continue; }
      if (rand() < 0.05) continue; // the odd missed tip
      const team = rand() < 0.55 ? g.hteam : g.ateam;
      tips[`${g.id}_${u.uid}`] = { uid: u.uid, gameId: g.id, year: 2027, round: g.round, team, margin: 1 + Math.floor(rand() * 40) };
    }
  }
  return { games, users, tips };
}

export function createDemoBackend() {
  const now = () => Date.now();
  const world = buildWorld(now());
  let authCb = () => {};
  let user = null;
  const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));

  function roundDoc(round) {
    const games = world.games.filter((g) => g.round === round);
    const t = now();
    if (!games.some((g) => startMs(g) <= t)) return null;
    const approved = world.users.filter((u) => u.approved);
    const tips = Object.values(world.tips).filter((x) => x.round === round);
    const { marginGameId, scores } = scoreRound(games, tips, approved.map((u) => u.uid));
    const reveal = {};
    for (const g of games) {
      if (startMs(g) > t) continue;
      reveal[g.id] = {};
      for (const x of tips) if (x.gameId === g.id && approved.some((u) => u.uid === x.uid)) {
        reveal[g.id][x.uid] = { team: x.team, margin: g.id === marginGameId ? x.margin : null };
      }
    }
    return { round, roundname: `Round ${round}`, marginGameId, scores, reveal, complete: games.every((g) => effectiveResult(g).complete), updatedMs: t };
  }

  return {
    mode: 'demo',
    now,
    onAuth(cb) { authCb = cb; setTimeout(() => cb(user), 0); return () => {}; },
    async sendEmailLink() { user = { uid: 'me', email: 'you@example.com' }; authCb(user); },
    async completeEmailLinkIfPresent() { return false; },
    async signInGoogle() { user = { uid: 'me', email: 'you@example.com' }; authCb(user); },
    async signOut() { user = null; authCb(null); },

    async getProfile(uid) { await delay(); return world.users.find((u) => u.uid === uid) || null; },
    async createProfile(uid, email, name) { world.users.push({ uid, email, name, approved: false }); },
    async updateName(uid, name) { world.users.find((u) => u.uid === uid).name = name; },

    async getLadder() {
      await delay();
      const rounds = [...new Set(world.games.map((g) => g.round))];
      const docs = rounds.map(roundDoc).filter(Boolean);
      const names = Object.fromEntries(world.users.filter((u) => u.approved).map((u) => [u.uid, u.name]));
      const current = rounds.find((r) => world.games.some((g) => g.round === r && !effectiveResult(g).complete)) ?? rounds.at(-1);
      return { rows: buildLadder(docs, names), currentRound: current, rounds: rounds.map((r) => ({ round: r, name: `Round ${r}` })), updatedMs: now() };
    },
    async getGames(year, round) {
      await delay();
      return world.games.filter((g) => g.round === round).map((g) => ({ ...g })).sort((a, b) => a.startMs - b.startMs);
    },
    async getMyTips(uid, year, round) {
      const out = {};
      Object.values(world.tips).filter((t) => t.uid === uid && t.round === round).forEach((t) => { out[t.gameId] = { ...t }; });
      return out;
    },
    async saveTip(uid, game, team, margin) {
      await delay(200);
      const g = world.games.find((x) => x.id === game.id);
      if (startMs(g) <= now()) throw new Error('This game has started — tips are locked.');
      if (!world.users.find((u) => u.uid === uid)?.approved) throw new Error('Waiting for approval.');
      world.tips[`${g.id}_${uid}`] = { uid, gameId: g.id, year: g.year, round: g.round, team, margin: margin == null ? null : Math.round(margin) };
    },
    async getRound(year, round) { await delay(); return roundDoc(round); },
    async getUsers() { return world.users.map((u) => ({ ...u })); },

    async setApproved(uid, approved) { world.users.find((u) => u.uid === uid).approved = approved; },
    async setMultiplier(gameId, m) { world.games.find((g) => g.id === gameId).multiplier = m; },
    async setManual(gameId, manual) { world.games.find((g) => g.id === gameId).manual = manual; },
    async forceRecalc() {},
    adminNote: 'Demo mode: changes apply straight away. In the live app they appear after the next results sync.',
  };
}
