import { config } from './config.js';
import { teamCode, teamColours, teamIcon, teamStripe } from './teams.js';
import { effectiveResult, winnerOf, startMs, marginGameOf, MISSING_MARGIN_ERR } from './scoring.js';

const YEAR = config.season;
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');

const S = { be: null, user: null, profile: null, ladder: null, round: null, isAdmin: false };

// ── Formatting ────────────────────────────────────────────────────────────
const fmtWhen = (ms) => new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Sydney', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
}).format(new Date(ms));
function fmtCountdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} hr ${m % 60} min`;
  return `${Math.floor(h / 24)} days`;
}
function chip(team) {
  const [bg, fg] = teamColours(team);
  return `<span class="chip" style="background:${bg};color:${fg}">${esc(teamCode(team))}</span>`;
}
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 2400);
}
function banner(html, warn = false) {
  const b = $('#banner');
  if (!html) { b.hidden = true; return; }
  b.innerHTML = html;
  b.className = 'banner' + (warn ? ' warn' : '');
  b.hidden = false;
}

// ── Boot ──────────────────────────────────────────────────────────────────
const JOIN_KEY = 'sanTipping.joinCode';
const storeGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const storeSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

async function boot() {
  $('#season').textContent = YEAR;
  // An invite link like ...?join=SAN-XXXXX fills in the join code for later.
  const join = new URLSearchParams(location.search).get('join');
  if (join) storeSet(JOIN_KEY, join.trim().toUpperCase());
  const demo = !config.firebase.apiKey || new URLSearchParams(location.search).has('demo');
  try {
    if (demo) {
      const { createDemoBackend } = await import('./backend-demo.js');
      S.be = createDemoBackend();
    } else {
      const { createFirebaseBackend } = await import('./backend-firebase.js');
      S.be = await createFirebaseBackend(config);
      await S.be.completeEmailLinkIfPresent(async () => prompt('Please confirm your email address to finish signing in'));
    }
  } catch (e) {
    view.innerHTML = `<div class="card"><h2>Couldn't start</h2><p class="muted">${esc(e.message)}</p></div>`;
    return;
  }
  S.be.onAuth(onUser);
  window.addEventListener('hashchange', route);
}

async function onUser(user) {
  S.user = user;
  if (!user) { S.profile = null; showSignIn(); return; }
  S.profile = await S.be.getProfile(user.uid);
  if (!S.profile) { showProfileSetup(); return; }
  S.isAdmin = S.be.mode === 'demo' || config.adminEmails.map((e) => e.toLowerCase()).includes(user.email);
  $('#admin-tab').hidden = !S.isAdmin;
  $('#tabs').hidden = false;
  const me = $('#me-btn');
  me.hidden = false;
  me.textContent = S.profile.name;
  me.onclick = showProfile;
  if (S.be.mode === 'demo') banner('Demo mode — made-up games and tipsters. Have a play; nothing is saved.');
  else banner('');
  if (!S.profile.approved && !S.isAdmin) { showWaiting(); return; }
  try { S.ladder = await S.be.getLadder(YEAR); } catch { S.ladder = null; }
  route();
}

// ── Sign in ───────────────────────────────────────────────────────────────
function showSignIn() {
  $('#tabs').hidden = true;
  $('#me-btn').hidden = true;
  banner(S.be.mode === 'demo' ? 'Demo mode — no Firebase project connected yet.' : '');
  view.innerHTML = `
    <div class="hero">
      <svg class="big-ball" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="32" rx="27" ry="17" transform="rotate(-35 32 32)" fill="#67c7c9"/><path d="M21 43 43 21" stroke="#2d317d" stroke-width="3" stroke-linecap="round"/><path d="M27 33l4 4M31 29l4 4M35 25l4 4" stroke="#2d317d" stroke-width="2.4" stroke-linecap="round"/></svg>
      <h1>The San Footy Tipping ${YEAR}</h1>
      <p class="muted">A free, friendly tipping comp for San staff. Pick your winners each round and see how you stack up.</p>
    </div>
    <div class="card">
      ${S.be.mode === 'demo' ? `
        <button class="btn teal" id="demo-in" style="width:100%">Try the demo</button>
      ` : `
        <form id="link-form">
          <label class="field"><span>Your email</span><input type="email" id="email" required autocomplete="email" placeholder="name@example.com"></label>
          <button class="btn" style="width:100%">Email me a sign-in link</button>
        </form>
        <div class="or">or</div>
        <button class="btn ghost" id="google" style="width:100%">Sign in with Google</button>
        <p class="muted small" style="margin-top:12px">No password needed. If the email doesn't arrive in a minute or two, check your junk folder.</p>
      `}
    </div>
    ${footer()}`;
  if (S.be.mode === 'demo') {
    $('#demo-in').onclick = () => S.be.signInGoogle();
    return;
  }
  $('#link-form').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim();
    try {
      await S.be.sendEmailLink(email);
      view.querySelector('.card').innerHTML = `<h2>Check your email</h2><p>We've sent a sign-in link to <b>${esc(email)}</b>. Open it on this device to sign in.</p>`;
    } catch (err) { toast(err.message, true); }
  };
  $('#google').onclick = () => S.be.signInGoogle().catch((err) => toast(err.message, true));
}

function showProfileSetup() {
  $('#tabs').hidden = true;
  view.innerHTML = `
    <div class="card">
      <h1>Welcome!</h1>
      <p class="muted">Choose the name others will see on the ladder — first name plus department works well (e.g. "Mel – Theatres").</p>
      <form id="pf">
        <label class="field"><span>Display name</span><input id="nm" maxlength="30" required></label>
        <label class="field"><span>Join code</span><input id="jc" maxlength="20" required autocapitalize="characters" autocomplete="off" value="${esc(storeGet(JOIN_KEY))}" placeholder="From your invite, e.g. SAN-XXXXX"></label>
        <button class="btn">Join the comp</button>
      </form>
    </div>`;
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#nm').value.trim();
    const code = $('#jc').value.trim().toUpperCase();
    if (!name) return;
    try {
      await S.be.createProfile(S.user.uid, S.user.email, name, code);
      storeSet(JOIN_KEY, code);
      onUser(S.user);
    } catch (err) {
      toast(String(err.code || err.message).includes('permission') ? 'That join code isn’t right — check your invite' : err.message, true);
    }
  };
}

function showWaiting() {
  $('#tabs').hidden = true;
  view.innerHTML = `
    <div class="card">
      <h1>Thanks for joining, ${esc(S.profile.name)}!</h1>
      <p>An organiser will approve you shortly. Once you're approved you'll see the games, the ladder and everyone's tips.</p>
      <button class="btn teal" id="again">Check again</button>
      <button class="btn ghost" id="out" style="margin-left:6px">Sign out</button>
    </div>${footer()}`;
  $('#again').onclick = () => onUser(S.user);
  $('#out').onclick = () => S.be.signOut();
}

function showProfile() {
  view.innerHTML = `
    <div class="card">
      <h2>Your details</h2>
      <p class="muted small">Signed in as ${esc(S.user.email)}</p>
      <form id="pf">
        <label class="field"><span>Display name</span><input id="nm" maxlength="30" value="${esc(S.profile.name)}" required></label>
        <button class="btn">Save</button>
        <button type="button" class="btn ghost" id="out" style="margin-left:6px">Sign out</button>
      </form>
    </div>`;
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#nm').value.trim();
    try {
      await S.be.updateName(S.user.uid, name);
      S.profile.name = name;
      $('#me-btn').textContent = name;
      toast('Saved — the ladder shows your new name after the next update');
    } catch (err) { toast(err.message, true); }
  };
  $('#out').onclick = () => S.be.signOut();
}

// ── Routing ───────────────────────────────────────────────────────────────
function route() {
  if (!S.user || !S.profile) return;
  const [tab = 'tips', arg] = location.hash.replace('#', '').split('/');
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  const round = arg ? Number(arg) : S.round ?? S.ladder?.currentRound ?? 1;
  S.round = round;
  const fn = { tips: renderTips, ladder: renderLadder, round: renderRound, rules: renderRules, admin: renderAdmin }[tab] || renderTips;
  fn(round).catch((e) => {
    console.error(e);
    view.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p></div>`;
  });
}

function roundList() {
  return S.ladder?.rounds?.length ? S.ladder.rounds : [{ round: S.round ?? 1, name: `Round ${S.round ?? 1}` }];
}
function roundNav(round, tab) {
  const list = roundList();
  const i = Math.max(0, list.findIndex((r) => r.round === round));
  const prev = list[i - 1], next = list[i + 1];
  const name = list[i]?.name || `Round ${round}`;
  return `
    <div class="round-nav">
      <button aria-label="Previous round" ${prev ? `onclick="location.hash='${tab}/${prev.round}'"` : 'disabled'}>‹</button>
      <div class="round-title"><h1>${esc(name)}</h1>${round === S.ladder?.currentRound ? '<span class="tag">Current round</span>' : ''}</div>
      <button aria-label="Next round" ${next ? `onclick="location.hash='${tab}/${next.round}'"` : 'disabled'}>›</button>
    </div>`;
}

// ── Tips ──────────────────────────────────────────────────────────────────
async function renderTips(round) {
  view.innerHTML = roundNav(round, 'tips') + '<div class="loading">Loading games…</div>';
  const [games, tips, rdoc] = await Promise.all([
    S.be.getGames(YEAR, round),
    S.be.getMyTips(S.user.uid, YEAR, round),
    S.be.getRound(YEAR, round),
  ]);
  if (!games.length) {
    view.innerHTML = roundNav(round, 'tips') + `<div class="card"><p>The ${YEAR} fixture hasn't loaded yet.</p><p class="muted small">It appears automatically after the first results sync.</p></div>`;
    return;
  }
  const now = S.be.now();
  const mg = marginGameOf(games);
  const open = games.filter((g) => startMs(g) > now);
  const tippedOpen = open.filter((g) => tips[g.id]?.team).length;
  const myScore = rdoc?.scores?.[S.user.uid];
  const nextLock = open.map(startMs).sort((a, b) => a - b)[0];

  let head = `<div class="card">`;
  if (open.length) {
    head += `<div class="row spread"><b>${tippedOpen} of ${open.length} open games tipped</b>${nextLock ? `<span class="muted small">Next lock in ${fmtCountdown(nextLock - now)}</span>` : ''}</div>
      <div class="progress"><div style="width:${open.length ? (tippedOpen / open.length) * 100 : 100}%"></div></div>`;
  } else {
    head += `<div class="row spread"><b>All games locked</b>${myScore ? `<span class="tag navy">${myScore.pts} pts this round</span>` : ''}</div>`;
  }
  if (myScore && open.length) head += `<p class="muted small" style="margin:8px 0 0">So far this round: <b>${myScore.pts}</b> pts</p>`;
  head += `<p class="muted small" style="margin:8px 0 0">Each game locks at its first bounce. Tap a team to tip — it saves straight away.</p></div>`;

  view.innerHTML = roundNav(round, 'tips') + head + games.map((g) => gameCard(g, tips[g.id], g.id === mg?.id, now)).join('');

  view.querySelectorAll('.pick:not(:disabled)').forEach((btn) => {
    btn.onclick = () => choose(games.find((g) => g.id === btn.dataset.game), btn.dataset.team, round);
  });
  view.querySelectorAll('input.margin').forEach((inp) => {
    inp.onchange = () => saveMargin(games.find((g) => g.id === inp.dataset.game), inp.value, tips, round);
  });
}

function gameCard(g, tip, isMargin, now) {
  const started = startMs(g) <= now;
  const r = effectiveResult(g);
  const w = winnerOf(g);
  const live = started && !r.complete;
  const canTip = !started && S.profile.approved;
  const mult = Number(g.multiplier) > 1 ? `<span class="tag navy">×${g.multiplier} points</span>` : '';
  const side = (team, score) => {
    const sel = tip?.team === team;
    let cls = 'pick';
    let mark = '';
    if (sel) cls += ' sel';
    if (sel && w) {
      if (w === 'draw' || w === team) { cls += ' right'; mark = w === 'draw' ? '<span class="mark" style="color:var(--good)">Draw · point</span>' : '<span class="mark" style="color:var(--good)">✓ Correct</span>'; }
      else { cls += ' wrong'; mark = '<span class="mark" style="color:var(--bad)">✗</span>'; }
    } else if (sel) mark = '<span class="mark" style="color:var(--teal)">Your tip</span>';
    return `<button class="${cls}" style="--club:${teamStripe(team)}" data-game="${g.id}" data-team="${esc(team)}" ${canTip ? '' : 'disabled'} aria-pressed="${sel}">
      ${teamIcon(team, 44)}<span class="tname">${esc(team)}</span>${started && score != null ? `<span class="score">${score}</span>` : ''}${mark}</button>`;
  };
  let marginHtml = '';
  if (isMargin) {
    if (!started) {
      marginHtml = `<div class="margin-row"><label for="m${g.id}"><b>Margin:</b> ${tip?.team ? esc(teamCode(tip.team)) : 'your team'} by</label>
        <input class="margin" id="m${g.id}" data-game="${g.id}" type="number" inputmode="numeric" min="0" max="200" value="${tip?.margin ?? ''}" ${canTip && tip?.team ? '' : 'disabled'} placeholder="pts">
        <span class="muted small">${tip?.team ? 'Tiebreaker for the ladder' : 'Pick a team first'}</span></div>`;
    } else if (tip?.margin != null) {
      marginHtml = `<div class="margin-row muted small">Your margin: ${esc(teamCode(tip.team))} by ${tip.margin}</div>`;
    }
  }
  let status = '';
  if (live) status = '<span class="tag live">In play</span>';
  else if (r.complete) status = '<span class="tag">Final</span>';
  return `<div class="card game">
    <div class="game-meta"><span>${fmtWhen(startMs(g))} · ${esc(g.venue)}</span><span>${isMargin ? '<span class="tag navy">Margin game</span> ' : ''}${mult} ${status}</span></div>
    <div class="picks">${side(g.hteam, r.hs)}<span class="vs">v</span>${side(g.ateam, r.as)}</div>
    ${marginHtml}
    ${started && !tip?.team ? '<div class="lock">🔒 Locked — no tip entered</div>' : ''}
  </div>`;
}

async function choose(game, team, round) {
  if (startMs(game) <= S.be.now()) { toast('That game has started — tips are locked', true); return route(); }
  try {
    const tips = await S.be.getMyTips(S.user.uid, YEAR, round);
    const margin = tips[game.id]?.margin ?? null;
    await S.be.saveTip(S.user.uid, game, team, margin);
    toast(`Tipped ${team}`);
    renderTips(round);
  } catch (e) { toast(niceError(e), true); }
}
async function saveMargin(game, value, tips, round) {
  const t = tips[game.id];
  if (!t?.team) return;
  const n = value === '' ? null : Math.max(0, Math.min(200, Math.round(Number(value))));
  try {
    await S.be.saveTip(S.user.uid, game, t.team, n);
    t.margin = n;
    toast(n == null ? 'Margin cleared' : `Margin saved: ${teamCode(t.team)} by ${n}`);
  } catch (e) { toast(niceError(e), true); }
}
function niceError(e) {
  if (String(e.code || e.message).includes('permission')) return 'Not saved — the game may have started, or you’re not approved yet';
  return e.message || 'Something went wrong';
}

// ── Ladder ────────────────────────────────────────────────────────────────
async function renderLadder() {
  S.ladder = await S.be.getLadder(YEAR);
  const rows = S.ladder?.rows || [];
  if (!rows.length) {
    view.innerHTML = `<h1>Ladder</h1><div class="card"><p>No scores yet — the ladder fills in once the first game of the season is played.</p></div>${footer()}`;
    return;
  }
  const leader = rows[0];
  view.innerHTML = `
    <h1>Ladder</h1>
    <div class="card" style="padding:6px 10px">
      <table>
        <thead><tr><th>#</th><th>Tipster</th><th class="num">Pts</th><th class="num" title="Total margin error — lower is better">Margin ±</th></tr></thead>
        <tbody>${rows.map((r) => `
          <tr class="clickable ${r.uid === S.user.uid ? 'me' : ''}" data-uid="${esc(r.uid)}">
            <td class="rank">${r.rank}</td>
            <td>${esc(r.name)}${r.roundWins ? `<span class="medal" title="Round wins">★${r.roundWins > 1 ? r.roundWins : ''}</span>` : ''}</td>
            <td class="num"><b>${r.pts}</b></td>
            <td class="num muted">${r.marginErr}</td>
          </tr>
          <tr class="detail" data-for="${esc(r.uid)}" hidden><td></td><td colspan="3"><div class="rounds-mini">${
            Object.entries(r.rounds || {}).map(([k, v]) => `<span>R${k}: <b>${v}</b></span>`).join('') || '<span>No rounds yet</span>'
          }</div><div class="muted small">${r.correct} correct tips${r.pts !== leader.pts ? ` · ${leader.pts - r.pts} behind the leader` : ''}</div></td></tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p class="muted small">Ties are split on total margin error (lower is better). ★ = round wins. Tap a name for round-by-round points.${S.ladder.updatedMs ? ` Updated ${fmtWhen(S.ladder.updatedMs)}.` : ''}</p>
    ${footer()}`;
  view.querySelectorAll('tr.clickable').forEach((tr) => {
    tr.onclick = () => { const d = view.querySelector(`tr.detail[data-for="${CSS.escape(tr.dataset.uid)}"]`); d.hidden = !d.hidden; };
  });
}

// ── Round: who tipped what ────────────────────────────────────────────────
async function renderRound(round) {
  view.innerHTML = roundNav(round, 'round') + '<div class="loading">Loading…</div>';
  const [games, rdoc, users] = await Promise.all([S.be.getGames(YEAR, round), S.be.getRound(YEAR, round), S.be.getUsers()]);
  const now = S.be.now();
  if (!rdoc || !games.length) {
    view.innerHTML = roundNav(round, 'round') + `<div class="card"><p>Nobody's tips are shown until each game starts.</p><p class="muted small">Come back after the first bounce of this round.</p></div>`;
    return;
  }
  const names = Object.fromEntries(users.filter((u) => u.approved).map((u) => [u.uid, u.name]));
  const uids = Object.keys(rdoc.scores || {}).filter((u) => names[u])
    .sort((a, b) => rdoc.scores[b].pts - rdoc.scores[a].pts || (rdoc.scores[a].marginErr ?? 999) - (rdoc.scores[b].marginErr ?? 999) || names[a].localeCompare(names[b]));
  const cols = games;
  const mgId = rdoc.marginGameId;
  const cell = (g, uid) => {
    if (startMs(g) > now || !rdoc.reveal?.[g.id]) return '<td class="muted">🔒</td>';
    const t = rdoc.reveal[g.id][uid];
    if (!t) return '<td class="muted">–</td>';
    const w = winnerOf(g);
    const cls = w ? (w === 'draw' || w === t.team ? 'r' : 'w') : '';
    return `<td class="${cls}">${esc(teamCode(t.team))}${g.id === mgId && t.margin != null ? `<br><span class="small">${t.margin}</span>` : ''}</td>`;
  };
  const head = cols.map((g) => {
    const r = effectiveResult(g);
    const started = startMs(g) <= now;
    return `<th title="${esc(g.hteam)} v ${esc(g.ateam)}">${esc(teamCode(g.hteam))}<br>v ${esc(teamCode(g.ateam))}${g.id === mgId ? '<br><span class="tag" style="font-size:.6rem">margin</span>' : ''}${started && r.hs != null ? `<br><span class="small muted">${r.hs}–${r.as}</span>` : ''}</th>`;
  }).join('');
  view.innerHTML = roundNav(round, 'round') + `
    <div class="card" style="padding:8px">
      <div class="scroll-x">
        <table class="grid">
          <thead><tr><th class="name">Tipster</th>${head}<th>Pts</th><th title="Margin error">±</th></tr></thead>
          <tbody>${uids.map((uid) => `<tr class="${uid === S.user.uid ? 'me' : ''}"><td class="name">${esc(names[uid])}</td>${cols.map((g) => cell(g, uid)).join('')}
            <td><b>${rdoc.scores[uid].pts}</b></td><td class="muted">${rdoc.scores[uid].marginErr ?? ''}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </div>
    <p class="muted small">Tips appear as each game starts. Green = correct (draws count for everyone who tipped). The number under the margin-game tip is that person's margin.</p>`;
}

// ── Rules ─────────────────────────────────────────────────────────────────
async function renderRules() {
  view.innerHTML = `
    <h1>How it works</h1>
    <div class="card rules">
      <ul>
        <li><b>Pick a winner</b> for every game in each round, from Opening Round through to the Grand Final.</li>
        <li><b>1 point</b> for each correct tip. Some games may be worth bonus points — they'll be marked on the Tips page.</li>
        <li><b>Draws:</b> everyone who tipped that game gets the point, whichever team they picked.</li>
        <li><b>Margin game:</b> the first game of each round. Enter how much your team will win by. The difference from the real margin is your margin error — lower is better. If you don't enter a margin, your error for that round is ${MISSING_MARGIN_ERR}.</li>
        <li><b>Ladder:</b> most points wins. Ties are split on total margin error for the season.</li>
        <li><b>Lockout:</b> each game locks at its scheduled first bounce. You can change a tip any time before then. Missed tips score zero.</li>
        <li><b>Privacy:</b> nobody can see your tip for a game until it starts.</li>
        <li><b>Results</b> update automatically during game days, usually within 15–30 minutes of the final siren.</li>
      </ul>
    </div>
    <div class="card">
      <h3>Play nice</h3>
      <p class="muted" style="margin:0">This is a free comp just for fun and a bit of friendly rivalry between departments. There's no entry fee and no money involved.</p>
    </div>
    ${footer()}`;
}

// ── Admin ─────────────────────────────────────────────────────────────────
async function renderAdmin(round) {
  if (!S.isAdmin) { view.innerHTML = '<div class="card">Admins only.</div>'; return; }
  const [users, games] = await Promise.all([S.be.getUsers({ withEmail: true }), S.be.getGames(YEAR, round)]);
  const pending = users.filter((u) => !u.approved);
  const approved = users.filter((u) => u.approved).sort((a, b) => a.name.localeCompare(b.name));
  view.innerHTML = `
    <h1>Admin</h1>
    <p class="muted small">${esc(S.be.adminNote)}</p>
    <div class="card">
      <h2>Waiting for approval (${pending.length})</h2>
      ${pending.length ? pending.map((u) => `<div class="row spread" style="padding:6px 0"><span><b>${esc(u.name)}</b><br><span class="muted small">${esc(u.email)}</span></span>
        <button class="btn teal small" data-approve="${esc(u.uid)}">Approve</button></div>`).join('') : '<p class="muted">Nobody waiting.</p>'}
    </div>
    <div class="card">
      <h2>Tipsters (${approved.length})</h2>
      ${approved.map((u) => `<div class="row spread" style="padding:4px 0"><span>${esc(u.name)} <span class="muted small">${esc(u.email)}</span></span>
        ${u.uid === S.user.uid ? '' : `<button class="btn ghost small" data-revoke="${esc(u.uid)}">Remove</button>`}</div>`).join('')}
    </div>
    <div class="card">
      ${roundNav(round, 'admin')}
      <p class="muted small">Set bonus points for a game, or enter a result by hand if the automatic results are ever wrong. Clear the scores to go back to automatic.</p>
      ${games.map((g) => `
        <div class="admin-game" data-g="${g.id}">
          <div><b>${esc(teamCode(g.hteam))} v ${esc(teamCode(g.ateam))}</b> <span class="muted small">${fmtWhen(startMs(g))}</span><br>
            <span class="small muted">Auto: ${g.hscore ?? '–'}–${g.ascore ?? '–'}${Number(g.complete) === 100 ? ' (final)' : ''}</span></div>
          <select data-mult aria-label="Points for this game">${[1, 2, 3].map((m) => `<option value="${m}" ${Number(g.multiplier || 1) === m ? 'selected' : ''}>×${m}</option>`).join('')}</select>
          <div class="row small">Manual: <input data-hs type="number" inputmode="numeric" value="${g.manual?.hscore ?? ''}" aria-label="Home score"> – <input data-as type="number" inputmode="numeric" value="${g.manual?.ascore ?? ''}" aria-label="Away score"></div>
          <button class="btn ghost small" data-save>Save</button>
        </div>`).join('')}
    </div>
    <div class="card">
      <button class="btn" id="recalc">Recalculate ladder</button>
      <p class="muted small">Use after approving or removing people mid-season.</p>
    </div>`;
  view.querySelectorAll('[data-approve]').forEach((b) => (b.onclick = async () => { await S.be.setApproved(b.dataset.approve, true); toast('Approved'); renderAdmin(round); }));
  view.querySelectorAll('[data-revoke]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Remove this person from the ladder? Their tips are kept and they can be re-approved later.')) return;
    await S.be.setApproved(b.dataset.revoke, false); toast('Removed'); renderAdmin(round);
  }));
  view.querySelectorAll('.admin-game').forEach((row) => {
    $('[data-save]', row).onclick = async () => {
      const id = row.dataset.g;
      const hs = $('[data-hs]', row).value, as = $('[data-as]', row).value;
      try {
        await S.be.setMultiplier(id, Number($('[data-mult]', row).value));
        await S.be.setManual(id, hs !== '' && as !== '' ? { hscore: Number(hs), ascore: Number(as), complete: true } : null);
        toast('Saved');
      } catch (e) { toast(niceError(e), true); }
    };
  });
  $('#recalc').onclick = async () => { await S.be.forceRecalc(); toast(S.be.mode === 'demo' ? 'Recalculated' : 'Queued for the next sync'); };
}

function footer() {
  return `<p class="footer-note">A staff social competition — not an official Sydney Adventist Hospital or AFL service.<br>
    Fixture and results courtesy of <a href="https://squiggle.com.au" target="_blank" rel="noopener">Squiggle</a>.</p>`;
}

boot();
