// Shared scoring rules. Used by the web app (demo mode) and by the sync job
// that runs on GitHub Actions. Pure functions only — no Firebase here.

// If someone doesn't enter a margin for the margin game, this is their
// margin error for that round. Members can change it before the season.
export const MISSING_MARGIN_ERR = 100;

/** Effective result for a game, taking an admin's manual override first. */
export function effectiveResult(g) {
  const m = g.manual;
  if (m && m.complete) {
    return { complete: true, hs: Number(m.hscore), as: Number(m.ascore) };
  }
  return {
    complete: Number(g.complete) === 100,
    hs: g.hscore == null ? null : Number(g.hscore),
    as: g.ascore == null ? null : Number(g.ascore),
  };
}

/** Winning team name, 'draw', or null if the game isn't finished. */
export function winnerOf(g) {
  const r = effectiveResult(g);
  if (!r.complete) return null;
  if (r.hs > r.as) return g.hteam;
  if (r.as > r.hs) return g.ateam;
  return 'draw';
}

/** Milliseconds since epoch for a game's first bounce. */
export function startMs(g) {
  if (typeof g.startMs === 'number') return g.startMs;
  if (g.start && typeof g.start.toMillis === 'function') return g.start.toMillis();
  if (g.start instanceof Date) return g.start.getTime();
  if (typeof g.start === 'number') return g.start;
  if (g.unixtime) return Number(g.unixtime) * 1000;
  return NaN;
}

/** The margin game is the first game of the round by start time. */
export function marginGameOf(games) {
  const sorted = [...games].sort((a, b) => startMs(a) - startMs(b) || String(a.id).localeCompare(String(b.id)));
  return sorted[0] || null;
}

/**
 * Score one round.
 * @param games  games in the round
 * @param tips   [{uid, gameId, team, margin}]
 * @param uids   uids of approved tipsters
 * @returns {marginGameId, scores: {uid: {pts, correct, tipped, marginErr}}}
 *   marginErr is null until the margin game is complete.
 */
export function scoreRound(games, tips, uids) {
  const byGame = new Map(games.map((g) => [String(g.id), g]));
  const mg = marginGameOf(games);
  const mgId = mg ? String(mg.id) : null;
  const mgResult = mg ? effectiveResult(mg) : null;

  const scores = {};
  for (const uid of uids) scores[uid] = { pts: 0, correct: 0, tipped: 0, marginErr: null };

  for (const t of tips) {
    const s = scores[t.uid];
    if (!s) continue; // not approved
    const g = byGame.get(String(t.gameId));
    if (!g || !t.team) continue;
    s.tipped += 1;
    const w = winnerOf(g);
    if (!w) continue;
    const mult = Number(g.multiplier) > 0 ? Number(g.multiplier) : 1;
    // Correct tip, or a draw (a point for everyone who tipped, whichever team).
    if (w === 'draw' || w === t.team) {
      s.pts += mult;
      s.correct += 1;
    }
  }

  if (mg && mgResult.complete) {
    const actualHomeMargin = mgResult.hs - mgResult.as;
    for (const uid of uids) {
      const t = tips.find((x) => x.uid === uid && String(x.gameId) === mgId);
      if (!t || !t.team || t.margin == null || t.margin === '') {
        scores[uid].marginErr = MISSING_MARGIN_ERR;
        continue;
      }
      // Margin is entered as "my team by N". Compare with what my team actually won by.
      const actualForPick = t.team === mg.hteam ? actualHomeMargin : -actualHomeMargin;
      scores[uid].marginErr = Math.abs(Number(t.margin) - actualForPick);
    }
  }
  return { marginGameId: mgId, scores };
}

/**
 * Build the season ladder from per-round score maps.
 * @param rounds [{round, scores}]
 * @param users  {uid: name}
 */
export function buildLadder(rounds, users) {
  const rows = {};
  for (const [uid, name] of Object.entries(users)) {
    rows[uid] = { uid, name, pts: 0, correct: 0, marginErr: 0, rounds: {}, roundWins: 0 };
  }
  for (const r of rounds) {
    let best = null;
    for (const [uid, s] of Object.entries(r.scores || {})) {
      const row = rows[uid];
      if (!row) continue;
      row.pts += s.pts;
      row.correct += s.correct;
      if (s.marginErr != null) row.marginErr += s.marginErr;
      row.rounds[r.round] = s.pts;
      if (r.complete) {
        const key = [s.pts, -(s.marginErr ?? MISSING_MARGIN_ERR)];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) best = { key, uids: [uid] };
        else if (key[0] === best.key[0] && key[1] === best.key[1]) best.uids.push(uid);
      }
    }
    if (best && best.key[0] > 0) for (const uid of best.uids) rows[uid].roundWins += 1;
  }
  const list = Object.values(rows).sort(
    (a, b) => b.pts - a.pts || a.marginErr - b.marginErr || a.name.localeCompare(b.name)
  );
  // Rank with ties sharing a position.
  list.forEach((row, i) => {
    const prev = list[i - 1];
    row.rank = prev && prev.pts === row.pts && prev.marginErr === row.marginErr ? prev.rank : i + 1;
  });
  return list;
}

/** Stable string hash of what affects a round's scores and reveals. */
export function roundHash(games, nowMs) {
  const parts = [...games]
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .map((g) => {
      const r = effectiveResult(g);
      const started = startMs(g) <= nowMs ? 1 : 0;
      return [g.id, g.hteam, g.ateam, startMs(g), started, r.complete ? 1 : 0, r.hs, r.as, g.multiplier || 1].join(':');
    });
  return parts.join('|');
}
