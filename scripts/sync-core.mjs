// Core of the results sync: pulls the fixture/results from Squiggle, updates
// the games in the database, re-scores any round that changed, and rebuilds
// the ladder. Storage is passed in so it can be tested without Firebase.
import { scoreRound, buildLadder, roundHash, startMs, effectiveResult } from '../docs/scoring.js';

const SQUIGGLE = 'https://api.squiggle.com.au/';

export async function fetchSquiggleGames(year, userAgent, fetchImpl = fetch) {
  const res = await fetchImpl(`${SQUIGGLE}?q=games;year=${year}`, {
    headers: { 'User-Agent': userAgent, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Squiggle returned HTTP ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body.games)) throw new Error('Squiggle response had no games array');
  return body.games;
}

/** Fields we keep from a Squiggle game. */
export function fromSquiggle(sg) {
  return {
    id: String(sg.id),
    year: Number(sg.year),
    round: Number(sg.round),
    roundname: sg.roundname || `Round ${sg.round}`,
    hteam: sg.hteam,
    ateam: sg.ateam,
    venue: sg.venue || '',
    startMs: Number(sg.unixtime) * 1000,
    hscore: sg.hscore ?? null,
    ascore: sg.ascore ?? null,
    complete: Number(sg.complete) || 0,
    is_final: Number(sg.is_final) || 0,
    timestr: sg.timestr || '',
  };
}

const SYNC_FIELDS = ['round', 'roundname', 'hteam', 'ateam', 'venue', 'startMs', 'hscore', 'ascore', 'complete', 'is_final', 'timestr'];

/**
 * store interface:
 *   getGames(year) -> [{id, ...fields, startMs, multiplier?, manual?}]
 *   putGames([{id, ...fields}])          (merge; never touches multiplier/manual)
 *   getRounds(year) -> [{round, hash, ...}]
 *   putRound(year, round, data)
 *   getTips(year, round) -> [{uid, gameId, team, margin}]
 *   getApprovedUsers() -> {uid: name}
 *   getSyncState() -> {force?: bool}
 *   putSyncState(data)
 *   putLadder(year, data)
 */
export async function runSync({ year, store, squiggleGames, now = Date.now(), log = console.log }) {
  const existing = new Map((await store.getGames(year)).map((g) => [g.id, g]));

  // 1. Update games that changed (Teams for finals appear late; times move; scores update).
  const changed = [];
  for (const sg of squiggleGames) {
    if (!sg.hteam || !sg.ateam) continue; // finals not yet decided
    const g = fromSquiggle(sg);
    const old = existing.get(g.id);
    if (!old || SYNC_FIELDS.some((f) => (old[f] ?? null) !== (g[f] ?? null))) changed.push(g);
    existing.set(g.id, { ...(old || {}), ...g });
  }
  if (changed.length) await store.putGames(changed);
  log(`games: ${squiggleGames.length} from Squiggle, ${changed.length} updated`);

  // 2. Group by round and re-score any round whose inputs changed.
  const byRound = new Map();
  for (const g of existing.values()) {
    if (g.year !== year) continue;
    if (!byRound.has(g.round)) byRound.set(g.round, []);
    byRound.get(g.round).push(g);
  }
  const state = await store.getSyncState();
  const force = !!(state && state.force);
  const rounds = new Map((await store.getRounds(year)).map((r) => [r.round, r]));
  let users = null;
  let rescored = 0;

  for (const [round, games] of [...byRound.entries()].sort((a, b) => a[0] - b[0])) {
    const anyStarted = games.some((g) => startMs(g) <= now);
    if (!anyStarted) continue;
    const hash = roundHash(games, now);
    const prev = rounds.get(round);
    if (!force && prev && prev.hash === hash) continue;

    users = users || (await store.getApprovedUsers());
    const tips = await store.getTips(year, round);
    const { marginGameId, scores } = scoreRound(games, tips, Object.keys(users));

    // Reveal everyone's tips for games that have started (tips are private until then).
    const reveal = {};
    for (const g of games) {
      if (startMs(g) > now) continue;
      reveal[g.id] = {};
      for (const t of tips) {
        if (String(t.gameId) === g.id && users[t.uid]) {
          reveal[g.id][t.uid] = { team: t.team, margin: g.id === marginGameId ? t.margin ?? null : null };
        }
      }
    }
    const complete = games.every((g) => effectiveResult(g).complete);
    const data = { round, roundname: games[0].roundname, hash, marginGameId, scores, reveal, complete, updatedMs: now };
    await store.putRound(year, round, data);
    rounds.set(round, data);
    rescored += 1;
  }
  log(`rounds re-scored: ${rescored}${force ? ' (forced)' : ''}`);

  // 3. Rebuild the ladder if anything moved (or it was forced).
  const currentRound = pickCurrentRound(byRound, now);
  if (rescored || force || !state || state.currentRound !== currentRound) {
    users = users || (await store.getApprovedUsers());
    const ladder = buildLadder([...rounds.values()], users);
    const roundsList = [...byRound.keys()].sort((a, b) => a - b).map((r) => ({
      round: r,
      name: byRound.get(r)[0].roundname,
    }));
    await store.putLadder(year, { rows: ladder, currentRound, rounds: roundsList, updatedMs: now });
    log(`ladder rebuilt: ${ladder.length} tipsters, current round ${currentRound}`);
  }
  await store.putSyncState({ force: false, lastRunMs: now, currentRound });
  return { changed: changed.length, rescored, currentRound };
}

/** The round people should be tipping: the one holding the next game to start,
 *  unless the previous round still has games in play. */
export function pickCurrentRound(byRound, now) {
  const rounds = [...byRound.keys()].sort((a, b) => a - b);
  for (const r of rounds) {
    const games = byRound.get(r);
    if (games.some((g) => !effectiveResult(g).complete)) return r;
  }
  return rounds[rounds.length - 1] ?? 1;
}
