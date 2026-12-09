import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreRound, buildLadder, MISSING_MARGIN_ERR } from '../docs/scoring.js';
import { runSync } from './sync-core.mjs';

const g = (id, h, a, startMs, hs, as, complete = 100, extra = {}) => ({ id, hteam: h, ateam: a, startMs, hscore: hs, ascore: as, complete, round: 1, ...extra });

test('correct tips score 1, wrong 0, draw scores for either team', () => {
  const games = [g('1', 'Sydney', 'Geelong', 1000, 90, 80), g('2', 'Carlton', 'Essendon', 2000, 70, 70), g('3', 'Richmond', 'Hawthorn', 3000, 50, 99)];
  const tips = [
    { uid: 'a', gameId: '1', team: 'Sydney', margin: 4 },
    { uid: 'a', gameId: '2', team: 'Carlton' },
    { uid: 'a', gameId: '3', team: 'Richmond' },
    { uid: 'b', gameId: '1', team: 'Geelong', margin: 20 },
    { uid: 'b', gameId: '2', team: 'Essendon' },
  ];
  const { scores, marginGameId } = scoreRound(games, tips, ['a', 'b', 'c']);
  assert.equal(marginGameId, '1');
  assert.equal(scores.a.pts, 2);
  assert.equal(scores.b.pts, 1);
  assert.equal(scores.c.pts, 0);
  // Sydney won by 10. a said Sydney by 4 → 6. b said Geelong by 20 → |20 - (-10)| = 30.
  assert.equal(scores.a.marginErr, 6);
  assert.equal(scores.b.marginErr, 30);
  assert.equal(scores.c.marginErr, MISSING_MARGIN_ERR);
});

test('unfinished games score nothing; margin error waits for the margin game', () => {
  const games = [g('1', 'Sydney', 'Geelong', 1000, 40, 30, 55), g('2', 'Carlton', 'Essendon', 2000, 70, 60)];
  const { scores } = scoreRound(games, [{ uid: 'a', gameId: '1', team: 'Sydney', margin: 5 }, { uid: 'a', gameId: '2', team: 'Carlton' }], ['a']);
  assert.equal(scores.a.pts, 1);
  assert.equal(scores.a.marginErr, null);
});

test('multiplier and manual override', () => {
  const games = [g('1', 'Sydney', 'Geelong', 1000, 90, 80, 100, { multiplier: 2, manual: { hscore: 60, ascore: 70, complete: true } })];
  const { scores } = scoreRound(games, [{ uid: 'a', gameId: '1', team: 'Geelong', margin: 10 }], ['a']);
  assert.equal(scores.a.pts, 2);
  assert.equal(scores.a.marginErr, 0);
});

test('unapproved tips are ignored', () => {
  const games = [g('1', 'Sydney', 'Geelong', 1000, 90, 80)];
  const { scores } = scoreRound(games, [{ uid: 'x', gameId: '1', team: 'Sydney' }], ['a']);
  assert.deepEqual(Object.keys(scores), ['a']);
});

test('ladder sorts by points then margin error, shares tied ranks, counts round wins', () => {
  const rounds = [
    { round: 1, complete: true, scores: { a: { pts: 5, correct: 5, marginErr: 10 }, b: { pts: 5, correct: 5, marginErr: 3 }, c: { pts: 4, correct: 4, marginErr: 0 } } },
    { round: 2, complete: true, scores: { a: { pts: 6, correct: 6, marginErr: 2 }, b: { pts: 6, correct: 6, marginErr: 9 }, c: { pts: 7, correct: 7, marginErr: 50 } } },
  ];
  const ladder = buildLadder(rounds, { a: 'Ann', b: 'Bob', c: 'Cat' });
  assert.deepEqual(ladder.map((r) => [r.name, r.pts, r.marginErr, r.rank, r.roundWins]), [
    ['Ann', 11, 12, 1, 0],
    ['Bob', 11, 12, 1, 1],
    ['Cat', 11, 50, 3, 1],
  ]);
});

function memoryStore() {
  const db = { games: new Map(), rounds: new Map(), tips: [], users: { a: 'Ann', b: 'Bob' }, sync: null, ladder: null, writes: 0 };
  return {
    db,
    async getGames() { return [...db.games.values()].map((x) => ({ ...x })); },
    async putGames(gs) { db.writes += gs.length; gs.forEach((x) => db.games.set(x.id, { ...(db.games.get(x.id) || {}), ...x })); },
    async getRounds() { return [...db.rounds.values()]; },
    async putRound(y, r, d) { db.rounds.set(r, d); },
    async getTips(y, r) { return db.tips.filter((t) => t.round === r); },
    async getApprovedUsers() { return db.users; },
    async getSyncState() { return db.sync; },
    async putSyncState(s) { db.sync = { ...(db.sync || {}), ...s }; },
    async putLadder(y, d) { db.ladder = d; },
  };
}
const sq = (id, round, h, a, unix, hs, as, complete) => ({ id, year: 2027, round, roundname: `Round ${round}`, hteam: h, ateam: a, venue: 'MCG', unixtime: unix, hscore: hs, ascore: as, complete });

test('sync: loads fixture, scores, reveals only started games, and is idempotent', async () => {
  const store = memoryStore();
  const now = 10_000 * 1000;
  const games = [
    sq(1, 1, 'Sydney', 'Geelong', 1000, 100, 50, 100),
    sq(2, 1, 'Carlton', 'Essendon', 2000, 60, 70, 100),
    sq(3, 2, 'Richmond', 'Hawthorn', 20_000, null, null, 0),
    sq(4, 25, null, null, 30_000, null, null, 0), // final, teams TBC
  ];
  store.db.tips.push(
    { uid: 'a', gameId: '1', year: 2027, round: 1, team: 'Sydney', margin: 40 },
    { uid: 'a', gameId: '2', year: 2027, round: 1, team: 'Essendon' },
    { uid: 'b', gameId: '1', year: 2027, round: 1, team: 'Geelong', margin: 5 },
    { uid: 'b', gameId: '3', year: 2027, round: 2, team: 'Richmond' },
  );
  const r1 = await runSync({ year: 2027, store, squiggleGames: games, now, log: () => {} });
  assert.equal(r1.changed, 3);
  assert.equal(r1.rescored, 1);
  assert.equal(r1.currentRound, 2);
  const round1 = store.db.rounds.get(1);
  assert.equal(round1.scores.a.pts, 2);
  assert.equal(round1.scores.a.marginErr, 10);
  assert.equal(round1.scores.b.marginErr, 55);
  assert.equal(round1.reveal['1'].b.team, 'Geelong');
  assert.equal(store.db.rounds.has(2), false, 'round 2 not started, nothing revealed');
  assert.equal(store.db.ladder.rows[0].name, 'Ann');

  const writes = store.db.writes;
  const r2 = await runSync({ year: 2027, store, squiggleGames: games, now: now + 60_000, log: () => {} });
  assert.equal(r2.changed, 0);
  assert.equal(r2.rescored, 0);
  assert.equal(store.db.writes, writes);

  // Admin sets a manual result + forces: round 1 re-scored.
  store.db.games.get('2').manual = { hscore: 80, ascore: 70, complete: true };
  const r3 = await runSync({ year: 2027, store, squiggleGames: games, now: now + 120_000, log: () => {} });
  assert.equal(r3.rescored, 1);
  assert.equal(store.db.rounds.get(1).scores.a.pts, 1);

  // Round 2 kicks off: tips get revealed even before a score changes.
  const r4 = await runSync({ year: 2027, store, squiggleGames: games, now: 21_000 * 1000, log: () => {} });
  assert.equal(r4.rescored, 1);
  assert.equal(store.db.rounds.get(2).reveal['3'].b.team, 'Richmond');
});
