/**
 * Duels PvP ASYNCHRONES (#126, cadrage du propriétaire du 09/12/2026) — module serveur :
 * - drapeau OFF par défaut (aucun accès), pilote (comptes listés), « on » seulement avec GO + note ;
 * - le créateur joue sa manche, puis un autre joueur relève le défi PLUS TARD (jamais connectés en même temps) ;
 * - configuration d'arène immuable et identique pour les deux (blocs, PV, pioche standard), rejeu déterministe ;
 * - score du créateur caché à l'adversaire jusqu'au verrouillage de sa manche ;
 * - durée au choix, chaque palier 60/120/180 s une fois par jour (GO du 09/12), 1/2/3 fragments, 6 au plus, reset Bruxelles, quota réservé
 *   au lancement / à l'acceptation ; une seule manche en cours ;
 * - recomptage serveur : rebonds, bornes, ordre, cadence, rafale, régularité, rejeu (blocs/PV) ; score client ignoré ;
 * - envoi idempotent, hors ligne puis renvoi, trop tôt / trop tard, adversaire absent, égalité, expiration ;
 * - crédit unique des fragments (OFF = rien), anti-bot ; barème figé ; popup de lancement une fois par compte.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-pvp-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db  = require('../server/db');
const pvp = require('../server/pvpDuels');

db.initDb();
pvp.init();
const conn = () => db.getDb();
let seq = 0;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`pvp_user_${++seq}`, 'x').lastInsertRowid;
const code = c => err => err instanceof pvp.PvpError && err.code === c;

// Horloge de test : 10/12/2026 10:00 Bruxelles
const T0 = Date.parse('2026-12-10T09:00:00.000Z');
const H = 3_600_000;
/** Journal humain plausible : `n` taps répartis sur `durS` secondes, intervalles irréguliers. */
function humanTaps(n, durS, seed = 1) {
  const out = []; let x = seed;
  const step = (durS * 1000 - 200) / n;
  for (let i = 0; i < n; i++) { x = (x * 9301 + 49297) % 233280; out.push(Math.round(100 + i * step + (x / 233280) * step * 0.6)); }
  return out;
}
/** Envoi « client honnête » : journal + blocs cassés / PV restants calculés sur la configuration reçue. */
function play(userId, m, n, nowMs, seed = 1) {
  const arena = JSON.parse(m.arena);
  const taps = humanTaps(n, m.duration_s, seed);
  return pvp.submit(userId, m.id, { taps, ...pvp.replay(arena, n) }, { nowMs });
}
const after = (m, startMs) => startMs + m.duration_s * 1000 + 4000;
const rounds = id => conn().prepare('SELECT * FROM pvp_rounds WHERE match_id = ? ORDER BY role').all(id);

test('drapeau OFF par défaut : aucun accès, aucune action ; « on » exige GO + note', () => {
  const s = pvp.settings();
  assert.strictEqual(s.mode, 'off');
  assert.deepStrictEqual([s.durations, s.rewards, s.maxFragmentsPerDay, s.openTtlHours], [[60, 120, 180], [1, 2, 3], 6, 24]);
  const a = newUser();
  assert.throws(() => pvp.stateFor(a), code('pvp_off'));
  assert.throws(() => pvp.createChallenge(a), code('pvp_off'));
  assert.throws(() => pvp.deliverInto(a, {}), code('pvp_off'), 'aucune distribution OFF');
  assert.throws(() => pvp.markIntroSeen(a), code('pvp_off'), 'aucune popup OFF');
  assert.throws(() => pvp.updateSettings({ mode: 'on' }), code('go_required'));
  assert.throws(() => pvp.updateSettings({ mode: 'on', go: 'GO' }), code('note_required'));
  assert.strictEqual(pvp.settings().mode, 'off');
  const b = newUser();
  pvp.updateSettings({ mode: 'pilot', pilots: [db.getUserById(a).username, { id: b }], minManualBlocks: 0 });
  assert.ok(pvp.accessFor(a).allowed && pvp.accessFor(b).allowed && !pvp.accessFor(newUser()).allowed);
  assert.ok(conn().prepare("SELECT 1 FROM pvp_log WHERE action = 'settings'").get(), 'journalisé');
  pvp.updateSettings({ mode: 'on', go: 'GO', note: 'test #126' });
  assert.strictEqual(pvp.settings().mode, 'on');
});

test('asynchrone : le créateur joue seul, l\'adversaire relève le défi des heures plus tard ; score caché jusqu\'au verrouillage', () => {
  const a = newUser(), b = newUser(), c = newUser();
  // 10:00 — A lance un défi : quota réservé, configuration servie, manche à jouer (pas de « prêt », pas d'adversaire)
  const m = pvp.createChallenge(a, { nowMs: T0 });
  assert.strictEqual(m.status, 'creator_play');
  assert.strictEqual(pvp.usedToday(a, pvp.today(T0)), 1, 'quota du créateur réservé au lancement');
  let st = pvp.stateFor(a, { nowMs: T0 + 1000 });
  assert.strictEqual(st.playing.id, m.id);
  assert.ok(st.playing.myTurn && st.playing.arena && st.playing.arena.blocks.length > 0, 'configuration servie au joueur dont c\'est le tour');
  assert.strictEqual(pvp.stateFor(b, { nowMs: T0 + 1000 }).open.length, 0, 'pas encore ouvert : la manche du créateur n\'est pas jouée');
  assert.throws(() => pvp.createChallenge(a, { nowMs: T0 + 2000 }), code('busy'), 'une seule manche en cours');
  assert.throws(() => play(a, m, 80, T0 + 30_000), code('too_early'));
  // A envoie (hors ligne pendant la manche : un seul envoi à la fin) puis quitte le jeu
  const sub = play(a, m, 80, T0 + 70_000);
  assert.strictEqual(sub.status, 'open');
  st = pvp.stateFor(a, { nowMs: T0 + 71_000 });
  assert.strictEqual(st.playing, null);
  assert.strictEqual(st.waiting[0].id, m.id);
  assert.strictEqual(st.waiting[0].myScore, 80, 'le créateur voit son propre score');
  // 15:00 — B (jamais connecté en même temps que A) voit le défi, sans le score de A
  const later = T0 + 5 * H;
  st = pvp.stateFor(b, { nowMs: later });
  const o = st.open.find(x => x.id === m.id);
  assert.ok(o, 'défi ouvert visible au même palier');
  assert.deepStrictEqual(Object.keys(o).sort(), ['creator', 'durationS', 'id', 'openUntil', 'reward', 'tier'], 'aucun score dans la liste');
  const acc = pvp.acceptChallenge(b, m.id, { nowMs: later });
  assert.strictEqual(acc.status, 'opponent_play');
  assert.throws(() => pvp.acceptChallenge(c, m.id, { nowMs: later + 10 }), code('gone'), 'un seul adversaire');
  assert.strictEqual(pvp.usedToday(b, pvp.today(later)), 1, 'quota de l\'adversaire réservé à l\'acceptation');
  let v = pvp.duelFor(b, m.id, { nowMs: later + 1000 }).duel;
  assert.deepStrictEqual([v.myTurn, v.otherScore, v.otherBroken, v.result], [true, null, null, null], 'score du créateur caché');
  assert.deepStrictEqual(v.arena, JSON.parse(m.arena), 'MÊME configuration pour les deux joueurs');
  assert.strictEqual(v.myScore, null);
  // B verrouille sa manche → résultat
  const fin = play(b, acc, 70, after(acc, later), 7);
  assert.strictEqual(fin.status, 'finished');
  v = pvp.duelFor(b, m.id, { nowMs: after(acc, later) + 10 }).duel;
  assert.deepStrictEqual([v.outcome, v.myScore, v.otherScore], ['loss', 70, 80]);
  v = pvp.duelFor(a, m.id, { nowMs: after(acc, later) + 10 }).duel;
  assert.deepStrictEqual([v.outcome, v.fragments, v.fragmentsStatus], ['win', 1, 'pending']);
  assert.strictEqual(pvp.duelFor(a, m.id, { nowMs: after(acc, later) + 10 }).duel.arena, null, 'configuration plus servie après la manche');
});

test('configuration immuable : mêmes blocs et PV, aucun aléa, rejeu déterministe ; triche sur les blocs = journal refusé', () => {
  const x = pvp.buildArena(60, 'abcdef0123456789'), y = pvp.buildArena(60, 'abcdef0123456789');
  assert.deepStrictEqual(x, y, 'même graine → même suite');
  assert.strictEqual(x.damage, 1);
  assert.strictEqual(x.cycle, true, 'suite cyclique : jamais épuisée');
  assert.strictEqual(x.blocks.length, pvp.ARENA_CYCLE_BLOCKS);
  assert.ok(x.materials.every(mm => mm.id && mm.icon) && x.blocks.every(b => Number.isInteger(b[1]) && b[1] > 0));
  assert.deepStrictEqual(pvp.replay(x, 0), { broken: 0, hpLeft: x.blocks[0][1] });
  const h0 = x.blocks[0][1], h1 = x.blocks[1][1];
  assert.deepStrictEqual(pvp.replay(x, h0), { broken: 1, hpLeft: h1 });
  assert.deepStrictEqual(pvp.replay(x, h0 + 1), { broken: 1, hpLeft: h1 - 1 });
  // Barème modifié après la création : le défi garde sa configuration et ses règles
  const a = newUser(), b = newUser();
  const m = pvp.createChallenge(a, { nowMs: T0 });
  pvp.updateSettings({ durations: [30, 60, 90], rewards: [2, 2, 2] });
  try {
    const arena = JSON.parse(m.arena);
    const taps = humanTaps(90, 60);
    const r = pvp.replay(arena, 90);
    // Blocs annoncés faux (client modifié) → refusé, aucun point, défi non ouvert
    const bad = pvp.submit(a, m.id, { taps, broken: r.broken + 3, hpLeft: r.hpLeft }, { nowMs: T0 + 64_000 });
    assert.strictEqual(bad.status, 'expired');
    assert.strictEqual(bad.end_reason, 'creator_invalid');
    const ra = rounds(m.id)[0];
    assert.deepStrictEqual([ra.score, JSON.parse(ra.flags), ra.outcome], [0, ['replay_mismatch'], 'invalid']);
    assert.strictEqual(pvp.stateFor(b, { nowMs: T0 + 70_000 }).open.length, 0);
    assert.strictEqual(m.duration_s, 60);
  } finally { pvp.updateSettings({ durations: [60, 120, 180], rewards: [1, 2, 3] }); }
});

test('suite de blocs sans épuisement : cycle déterministe répété, franchissement de fin de cycle (complément du 09/12)', () => {
  for (const d of [60, 120, 180]) {
    const x = pvp.buildArena(d, '00ff00ff00ff00ff');
    assert.strictEqual(x.blocks.length, pvp.ARENA_CYCLE_BLOCKS, `cycle de même longueur quelle que soit la durée (${d} s)`);
    assert.deepStrictEqual(x, pvp.buildArena(d, '00ff00ff00ff00ff'), 'strictement identique pour les deux joueurs');
  }
  const x = pvp.buildArena(180, '0f1e2d3c4b5a6978');
  const L = x.blocks.length, cyc = x.blocks.reduce((t, b) => t + b[1], 0);
  for (let k = 0; k < 5; k++) for (let i = 0; i < L; i++) assert.deepStrictEqual(pvp.arenaBlock(x, k * L + i), x.blocks[i], 'bloc n° k·L+i = bloc i');
  // Fin du cycle : dernier PV du dernier bloc, puis retour au premier bloc
  assert.deepStrictEqual(pvp.replay(x, cyc - 1), { broken: L - 1, hpLeft: 1 });
  assert.deepStrictEqual(pvp.replay(x, cyc), { broken: L, hpLeft: x.blocks[0][1] }, 'aucun épuisement : le cycle recommence');
  assert.deepStrictEqual(pvp.replay(x, 3 * cyc + x.blocks[0][1]), { broken: 3 * L + 1, hpLeft: x.blocks[1][1] });
  // Rejeu = minage tap par tap (même logique que l'écran du joueur) jusqu'à la cadence maximale sur 180 s
  const maxTaps = 180 * pvp.HARD_TAPS_PER_SEC + 5;
  assert.ok(maxTaps > 3 * cyc, 'la cadence maximale franchit plusieurs fins de cycle');
  let broken = 0, hp = pvp.arenaBlock(x, 0)[1];
  for (let n = 1; n <= maxTaps; n++) {
    hp -= x.damage;
    if (hp <= 0) { broken++; hp = pvp.arenaBlock(x, broken)[1]; }
    if (n % 97 === 0 || n === maxTaps || hp === pvp.arenaBlock(x, broken)[1]) {
      assert.deepStrictEqual(pvp.replay(x, n), { broken, hpLeft: hp }, `rejeu ${n}`);
    }
  }
});

test('cadence élevée sur 180 s : plusieurs cycles franchis, les deux manches validées sur la même suite', () => {
  pvp.updateSettings({ durations: [180, 180, 180], rewards: [1, 2, 3], maxCps: 25, burstCps: 30 });
  try {
    const a = newUser(), b = newUser();
    const m = pvp.createChallenge(a, { nowMs: T0 });
    const arena = JSON.parse(m.arena);
    const cyc = arena.blocks.reduce((t, x) => t + x[1], 0);
    // ≈ 22,7 taps/s, intervalles 36 à 52 ms (humainement irréguliers, jamais fusionnés)
    const fastTaps = (off) => { const out = []; let t = 100; for (let i = 0; t <= 179_900; i++) { out.push(t); t += 36 + 2 * ((i * 5 + off) % 9); } return out; };
    const ta = fastTaps(0), tb = fastTaps(3).slice(0, -40);
    assert.ok(ta.length > 2 * cyc && tb.length > 2 * cyc, 'au-delà de deux cycles complets');
    assert.deepStrictEqual(pvp.scoreTaps(ta, 180, { ...pvp.settings() }).flags, []);
    assert.strictEqual(pvp.submit(a, m.id, { taps: ta, ...pvp.replay(arena, ta.length) }, { nowMs: after(m, T0) }).status, 'open');
    const acc = pvp.acceptChallenge(b, m.id, { nowMs: T0 + H });
    const v = pvp.duelFor(b, m.id, { nowMs: T0 + H + 10 }).duel;
    assert.deepStrictEqual(v.arena, arena, 'même cycle pour l\'adversaire');
    assert.strictEqual(pvp.submit(b, m.id, { taps: tb, ...pvp.replay(v.arena, tb.length) }, { nowMs: after(acc, T0 + H) }).status, 'finished');
    const [ra, rb] = rounds(m.id);
    assert.deepStrictEqual([ra.score, ra.flags, ra.broken], [ta.length, null, pvp.replay(arena, ta.length).broken]);
    assert.deepStrictEqual([rb.score, rb.flags, rb.broken], [tb.length, null, pvp.replay(arena, tb.length).broken]);
    assert.ok(ra.broken > 2 * arena.blocks.length, 'blocs cassés au-delà de deux cycles');
    assert.deepStrictEqual([ra.outcome, rb.outcome], ['win', 'loss']);
  } finally { pvp.updateSettings({ durations: [60, 120, 180], rewards: [1, 2, 3], maxCps: 15, burstCps: 20 }); }
});

test('recomptage serveur du journal : rebonds fusionnés, bornes, ordre, cadence, rafale, régularité', () => {
  assert.deepStrictEqual(pvp.scoreTaps([100, 110, 200, 230, 400], 60), { score: 3, raw: 5, flags: [] }, 'rebonds < 35 ms fusionnés sans sanction');
  assert.deepStrictEqual(pvp.scoreTaps([100, 61_000], 60).flags, ['out_of_bounds']);
  assert.deepStrictEqual(pvp.scoreTaps([500, 100], 60).flags, ['unordered']);
  assert.deepStrictEqual(pvp.scoreTaps('x', 60).flags, ['malformed']);
  assert.deepStrictEqual(pvp.scoreTaps(new Array(60 * 25 + 6).fill(1), 60).flags, ['overflow']);
  const fast = []; for (let t = 0; t < 60_000; t += 50) fast.push(t + (t % 7));
  assert.ok(pvp.scoreTaps(fast, 60).flags.includes('cadence'));
  const regular = []; for (let i = 0; i < 300; i++) regular.push(1000 + i * 150);
  assert.ok(pvp.scoreTaps(regular, 60).flags.includes('regular'), 'autoclicker parfaitement régulier');
  assert.deepStrictEqual(pvp.scoreTaps(humanTaps(600, 60), 60).flags, [], 'doigt rapide humain (10 taps/s) : pas de faux positif');
});

test('score falsifié : un « score » envoyé est ignoré, un journal impossible perd contre un humain', () => {
  const a = newUser(), b = newUser();
  const m = pvp.createChallenge(a, { nowMs: T0 });
  play(a, m, 90, T0 + 65_000);
  const acc = pvp.acceptChallenge(b, m.id, { nowMs: T0 + 2 * H });
  const taps = []; for (let i = 0; i < 1400; i++) taps.push(i * 40);   // 25/s parfaitement régulier
  const arena = JSON.parse(acc.arena);
  pvp.submit(b, m.id, { taps, score: 99999, ...pvp.replay(arena, 1400) }, { nowMs: after(acc, T0 + 2 * H) });
  const rs = rounds(m.id);
  const rb = rs.find(r => r.user_id === b);
  assert.strictEqual(rb.score, 0);
  assert.ok(JSON.parse(rb.flags).length > 0);
  assert.strictEqual(rs.find(r => r.user_id === a).outcome, 'win');
  assert.strictEqual(rb.outcome, 'invalid');
});

test('envoi hors ligne puis renvoi : idempotent, journal différent refusé, trop tard refusé', () => {
  const a = newUser(), b = newUser();
  const m = pvp.createChallenge(a, { nowMs: T0 });
  const arena = JSON.parse(m.arena);
  const body = { taps: humanTaps(75, 60), ...pvp.replay(arena, 75) };
  // Manche jouée hors ligne ; envoi 50 min plus tard (dans la fenêtre de 2 h)
  const late = T0 + 50 * 60_000;
  assert.strictEqual(pvp.submit(a, m.id, body, { nowMs: late }).status, 'open');
  assert.strictEqual(pvp.submit(a, m.id, body, { nowMs: late + 5000 }).status, 'open', 'renvoi identique après coupure');
  assert.throws(() => pvp.submit(a, m.id, { taps: humanTaps(90, 60), ...pvp.replay(arena, 90) }, { nowMs: late + 6000 }), code('already_submitted'));
  // Manche jamais envoyée dans les 2 h : défi jamais ouvert, créateur « absent »
  const m2 = pvp.createChallenge(b, { nowMs: T0 });
  assert.throws(() => play(b, m2, 70, T0 + pvp.ROUND_SUBMIT_MS + 1000), code('too_late'));
  const r2 = rounds(m2.id)[0];
  assert.strictEqual(r2.outcome, 'absent');
  assert.strictEqual(conn().prepare('SELECT status, end_reason FROM pvp_matches WHERE id = ?').get(m2.id).end_reason, 'creator_absent');
});

test('adversaire absent : le créateur gagne ; égalité sans récompense ; manche du créateur trop faible = défi fermé', () => {
  const [a, b, c, d, e] = [newUser(), newUser(), newUser(), newUser(), newUser()];
  // Absent
  let m = pvp.createChallenge(a, { nowMs: T0 });
  play(a, m, 70, T0 + 64_000);
  pvp.acceptChallenge(b, m.id, { nowMs: T0 + H });
  pvp.sweepTx(T0 + H + pvp.ROUND_SUBMIT_MS + 1);
  let rs = rounds(m.id);
  assert.deepStrictEqual(rs.map(r => [r.role, r.outcome, r.fragments]), [['creator', 'win', 1], ['opponent', 'absent', 0]]);
  // Égalité : comptabilisée, aucune récompense
  m = pvp.createChallenge(c, { nowMs: T0 });
  play(c, m, 66, T0 + 64_000, 3);
  const acc = pvp.acceptChallenge(d, m.id, { nowMs: T0 + 3 * H });
  play(d, acc, 66, after(acc, T0 + 3 * H), 9);
  rs = rounds(m.id);
  assert.deepStrictEqual(rs.map(r => [r.outcome, r.fragments]), [['tie', 0], ['tie', 0]]);
  assert.strictEqual(conn().prepare('SELECT result FROM pvp_matches WHERE id = ?').get(m.id).result, 'tie');
  // Créateur sous le minimum (1 tap/s) : le défi ne s'ouvre pas
  m = pvp.createChallenge(e, { nowMs: T0 });
  const closed = play(e, m, 10, T0 + 64_000);
  assert.deepStrictEqual([closed.status, closed.end_reason], ['expired', 'creator_low_activity']);
});

test('expiration : défi sans adversaire fermé après 24 h, sans récompense ni perte ; refusé ensuite', () => {
  const a = newUser(), b = newUser();
  const m = pvp.createChallenge(a, { nowMs: T0 });
  play(a, m, 70, T0 + 64_000);
  pvp.sweepTx(T0 + 64_000 + 24 * H + 1);
  const row = conn().prepare('SELECT status, end_reason FROM pvp_matches WHERE id = ?').get(m.id);
  assert.deepStrictEqual([row.status, row.end_reason], ['expired', 'not_accepted']);
  assert.deepStrictEqual(rounds(m.id).map(r => [r.outcome, r.fragments]), [['unmatched', 0]]);
  assert.throws(() => pvp.acceptChallenge(b, m.id, { nowMs: T0 + 25 * H }), code('gone'));
  const h = pvp.stateFor(a, { nowMs: T0 + 25 * H }).history.find(x => x.id === m.id);
  assert.strictEqual(h.outcome, 'unmatched');
});

test('3 manches par jour (60/120/180 s), 1/2/3 fragments, 6 au plus ; paliers ; reset à minuit Bruxelles', () => {
  const a = newUser(), b = newUser(), c = newUser();
  let t = T0;
  for (let tier = 0; tier < 3; tier++) {
    const m = pvp.createChallenge(a, { nowMs: t });
    assert.deepStrictEqual([m.tier, m.duration_s, m.reward], [tier, [60, 120, 180][tier], [1, 2, 3][tier]]);
    play(a, m, m.duration_s * 2, after(m, t), tier + 1);
    t = after(m, t) + 1000;
    if (tier === 1) assert.ok(pvp.stateFor(c, { nowMs: t }).open.some(o => o.id === m.id), 'durée libre : C (aucun palier joué) voit le défi de 2 min');
    const acc = pvp.acceptChallenge(b, m.id, { nowMs: t });
    play(b, acc, m.duration_s * 1.5, after(acc, t), tier + 11);
    t = after(acc, t) + 1000;
  }
  assert.throws(() => pvp.createChallenge(a, { nowMs: t }), code('quota'));
  const st = pvp.stateFor(a, { nowMs: t });
  assert.deepStrictEqual([st.used, st.next, st.fragmentsToday], [3, null, 6]);
  assert.strictEqual(pvp.pendingFragments(a), 6);
  // Minuit Bruxelles (23:00 UTC en hiver) : nouveau jour, palier 0
  const midnight = Date.parse('2026-12-10T23:00:00.000Z');
  assert.strictEqual(pvp.nextDayMs(T0), midnight);
  assert.strictEqual(pvp.stateFor(a, { nowMs: midnight - 1 }).used, 3);
  assert.strictEqual(pvp.stateFor(a, { nowMs: midnight }).used, 0);
});

test('durée au choix (GO du 09/12) : chaque palier une fois par jour, adversaire à la même durée, 3 combats au plus', () => {
  const a = newUser(), b = newUser(), c = newUser();
  let t = T0 + 2 * H;
  // A commence par 3 min ; C a déjà réservé son palier 3 min aujourd'hui
  const mc = pvp.createChallenge(c, { nowMs: t, tier: 2 });
  play(c, mc, 400, after(mc, t), 7);
  const m = pvp.createChallenge(a, { nowMs: t, durationS: 180 });
  assert.deepStrictEqual([m.tier, m.duration_s, m.reward], [2, 180, 3]);
  assert.throws(() => pvp.createChallenge(b, { nowMs: t, tier: 3 }), code('bad_tier'));
  assert.throws(() => pvp.createChallenge(b, { nowMs: t, durationS: 90 }), code('bad_tier'));
  assert.throws(() => pvp.createChallenge(b, { nowMs: t, tier: '1' }), code('bad_tier'));
  play(a, m, 300, after(m, t), 3);
  t = after(m, t) + 1000;
  assert.throws(() => pvp.createChallenge(a, { nowMs: t, tier: 2 }), code('tier_done'), 'palier 3 min déjà joué');
  let st = pvp.stateFor(a, { nowMs: t });
  assert.deepStrictEqual([st.used, st.available, st.tiers.map(x => x.done)], [1, [0, 1], [false, false, true]]);
  // B (aucun palier joué) voit les deux défis de 3 min ; C ne voit pas celui de A (palier déjà joué)
  assert.ok(pvp.stateFor(b, { nowMs: t }).open.some(o => o.id === m.id));
  assert.ok(!pvp.stateFor(c, { nowMs: t }).open.some(o => o.id === m.id), 'C a déjà joué 3 min aujourd\'hui');
  assert.throws(() => pvp.acceptChallenge(c, m.id, { nowMs: t }), code('tier_done'));
  const acc = pvp.acceptChallenge(b, m.id, { nowMs: t });
  assert.strictEqual(acc.duration_s, 180, 'l\'adversaire joue la même durée');
  assert.strictEqual(pvp.duelFor(b, m.id, { nowMs: t }).duel.arena.seed, JSON.parse(m.arena).seed, 'même arène');
  play(b, acc, 250, after(acc, t), 4);
  t = after(acc, t) + 1000;
  assert.throws(() => pvp.acceptChallenge(b, mc.id, { nowMs: t }), code('tier_done'), 'B a joué 3 min en relevant le défi');
  assert.deepStrictEqual(rounds(m.id).map(r => [r.role, r.outcome, r.fragments]), [['creator', 'win', 3], ['opponent', 'loss', 0]]);
  // A enchaîne 1 min puis 2 min (ordre libre), puis plus rien : 3 combats au plus
  for (const durationS of [60, 120]) {
    const x = pvp.createChallenge(a, { nowMs: t, durationS });
    play(a, x, durationS * 2, after(x, t), durationS);
    t = after(x, t) + 1000;
  }
  assert.throws(() => pvp.createChallenge(a, { nowMs: t, tier: 0 }), code('quota'));
  st = pvp.stateFor(a, { nowMs: t });
  assert.deepStrictEqual([st.used, st.available, st.next, st.open.length], [3, [], null, 0]);
});

test('défi d\'hier relevé aujourd\'hui : quota et plafond comptés au jour de chaque joueur', () => {
  const a = newUser(), b = newUser();
  const late = Date.parse('2026-12-10T22:30:00.000Z');   // 23:30 Bruxelles
  const m = pvp.createChallenge(a, { nowMs: late });
  play(a, m, 70, after(m, late));
  const next = Date.parse('2026-12-11T08:00:00.000Z');
  const acc = pvp.acceptChallenge(b, m.id, { nowMs: next });
  play(b, acc, 90, after(acc, next));
  const rs = rounds(m.id);
  assert.deepStrictEqual(rs.map(r => [r.role, r.day, r.outcome]), [['creator', '2026-12-10', 'loss'], ['opponent', '2026-12-11', 'win']]);
  assert.strictEqual(pvp.fragmentsOn(b, '2026-12-11'), 1);
});

test('plafond 6 fragments appliqué ; crédit unique dans la sauvegarde ; OFF et anti-bot = rien', () => {
  const a = newUser(), b = newUser();
  pvp.updateSettings({ maxFragmentsPerDay: 2 });
  try {
    let t = T0;
    for (let tier = 0; tier < 2; tier++) {
      const m = pvp.createChallenge(a, { nowMs: t });
      play(a, m, m.duration_s * 2, after(m, t));
      t = after(m, t) + 1000;
      const acc = pvp.acceptChallenge(b, m.id, { nowMs: t });
      play(b, acc, m.duration_s, after(acc, t));
      t = after(acc, t) + 1000;
    }
    assert.strictEqual(pvp.pendingFragments(a), 2, '1 + 1 (plafond 2 au lieu de 1 + 2)');
  } finally { pvp.updateSettings({ maxFragmentsPerDay: 6 }); }
  const data = { relicFragments: 5 };
  assert.strictEqual(pvp.deliverInto(a, data).fragments, 2);
  assert.strictEqual(data.relicFragments, 7);
  assert.strictEqual(pvp.deliverInto(a, data).fragments, 0, 'crédit unique');
  assert.strictEqual(data.relicFragments, 7);
  // Anti-bot : retenu
  conn().prepare(`INSERT INTO antibot_challenges (user_id, status, mode, created_ms) VALUES (?, 'pending', 'shadow', ?)`).run(b, T0);
  assert.throws(() => pvp.createChallenge(b, { nowMs: T0 + 10 * H }), code('antibot'));
  assert.throws(() => pvp.deliverInto(b, {}), code('antibot'));
  conn().prepare(`UPDATE antibot_challenges SET status = 'passed' WHERE user_id = ?`).run(b);
});

test('éligibilité : blocs manuels validés', () => {
  pvp.updateSettings({ minManualBlocks: 100 });
  try {
    const a = newUser();
    assert.throws(() => pvp.createChallenge(a, { nowMs: T0 }), code('not_eligible'));
    const st = pvp.stateFor(a, { nowMs: T0 });
    assert.deepStrictEqual([st.eligible, st.blockedReason], [false, 'not_eligible']);
  } finally { pvp.updateSettings({ minManualBlocks: 0 }); }
});

test('popup de lancement : une seule fois par compte, mémorisée côté serveur', () => {
  const a = newUser();
  assert.strictEqual(pvp.stateFor(a, { nowMs: T0 }).introSeen, false);
  pvp.markIntroSeen(a, 'open', { nowMs: T0 });
  pvp.markIntroSeen(a, 'close', { nowMs: T0 + 1 });
  assert.strictEqual(pvp.stateFor(a, { nowMs: T0 }).introSeen, true);
  assert.strictEqual(conn().prepare("SELECT COUNT(*) AS n FROM pvp_log WHERE action = 'intro_seen' AND user_id = ?").get(a).n, 1);
  assert.strictEqual(conn().prepare('SELECT action FROM pvp_intro WHERE user_id = ?').get(a).action, 'open');
});

test('admin : vue, journal en ajout seul', () => {
  const v = pvp.adminView({ nowMs: T0 + 30 * H });
  assert.ok(v.totals.duels > 0 && v.recent.length > 0 && v.recent[0].participants.length >= 1);
  assert.ok(v.recent[0].seed);
  assert.throws(() => conn().exec('DELETE FROM pvp_log'), /ajout seul/);
  assert.throws(() => conn().exec("UPDATE pvp_log SET action = 'x'"), /ajout seul/);
});
