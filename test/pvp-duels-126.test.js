/**
 * Duels PvP quotidiens (#126) — module serveur :
 * - drapeau OFF par défaut (aucun accès), pilote (comptes listés), « on » seulement avec GO + note ;
 * - défi ouvert → acceptation atomique (un seul accepteur, même palier) → prêts → départ et réservation du quota ;
 * - 3 combats par jour au plus, ordre 60/120/180 s et 1/2/3 fragments, 6 fragments au plus, reset Bruxelles ;
 * - invitations, refus et expirations ne consomment pas de quota ; un seul duel à la fois ;
 * - recomptage serveur du journal : bornes, ordre, rebonds, cadence, rafale, régularité ; score client ignoré ;
 * - envoi idempotent, trop tôt / trop tard, absent, égalité, faible activité, invalide = forfait ;
 * - crédit unique des fragments dans la sauvegarde (OFF = rien), anti-bot ; barème figé (pas de rétroactivité).
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-pvp-test-'));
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
/** Journal humain plausible : `n` taps répartis sur `durS` secondes, intervalles irréguliers. */
function humanTaps(n, durS, seed = 1) {
  const out = []; let x = seed;
  const step = (durS * 1000 - 200) / n;
  for (let i = 0; i < n; i++) { x = (x * 9301 + 49297) % 233280; out.push(Math.round(100 + i * step + (x / 233280) * step * 0.6)); }
  return out;
}
/** Duel complet A contre B jusqu'au départ ; renvoie le duel « running ». */
function startDuel(a, b, nowMs = T0) {
  const d = pvp.createChallenge(a, { nowMs });
  pvp.acceptChallenge(b, d.id, { nowMs: nowMs + 1000 });
  pvp.ready(a, d.id, { nowMs: nowMs + 2000 });
  return pvp.ready(b, d.id, { nowMs: nowMs + 3000 });
}
const endOf = d => Date.parse(d.end_at);

test('drapeau OFF par défaut : aucun accès, aucune action ; « on » exige GO + note', () => {
  const s = pvp.settings();
  assert.strictEqual(s.mode, 'off');
  assert.deepStrictEqual(s.durations, [60, 120, 180]);
  assert.deepStrictEqual(s.rewards, [1, 2, 3]);
  assert.strictEqual(s.maxFragmentsPerDay, 6);
  const a = newUser();
  assert.throws(() => pvp.stateFor(a), code('pvp_off'));
  assert.throws(() => pvp.createChallenge(a), code('pvp_off'));
  assert.throws(() => pvp.deliverInto(a, {}), code('pvp_off'), 'aucune distribution OFF');
  assert.throws(() => pvp.updateSettings({ mode: 'on' }), code('go_required'));
  assert.throws(() => pvp.updateSettings({ mode: 'on', go: 'GO' }), code('note_required'));
  assert.throws(() => pvp.updateSettings({ mode: 'on', go: 'go', note: 'décision' }), code('go_required'));
  assert.strictEqual(pvp.settings().mode, 'off');
  // Pilote : seuls les comptes listés
  const b = newUser();
  pvp.updateSettings({ mode: 'pilot', pilots: [db.getUserById(a).username, { id: b }], minManualBlocks: 0 });
  const st = pvp.settings();
  assert.strictEqual(st.mode, 'pilot');
  assert.ok(st.pilots.includes(a) && st.pilots.includes(b));
  assert.ok(pvp.accessFor(a).allowed && !pvp.accessFor(newUser()).allowed);
  assert.ok(conn().prepare("SELECT 1 FROM pvp_log WHERE action = 'settings'").get(), 'journalisé');
  pvp.updateSettings({ mode: 'on', go: 'GO', note: 'test #126' });
  assert.strictEqual(pvp.settings().mode, 'on');
});

test('défi → acceptation atomique → prêts → départ ; quota réservé au départ seulement', () => {
  const a = newUser(), b = newUser(), c = newUser();
  const d = pvp.createChallenge(a, { nowMs: T0 });
  assert.strictEqual(d.status, 'open');
  assert.strictEqual(pvp.usedToday(a, pvp.today(T0)), 0, 'invitation : aucun quota');
  assert.throws(() => pvp.createChallenge(a, { nowMs: T0 }), code('busy'), 'un seul défi à la fois');
  assert.throws(() => pvp.acceptChallenge(a, d.id, { nowMs: T0 }), code('own'));
  const st = pvp.stateFor(b, { nowMs: T0 + 500 });
  assert.ok(st.open.some(o => o.id === d.id), 'défi visible au même palier');
  pvp.acceptChallenge(b, d.id, { nowMs: T0 + 1000 });
  assert.throws(() => pvp.acceptChallenge(c, d.id, { nowMs: T0 + 1001 }), code('gone'), 'un seul accepteur');
  pvp.ready(a, d.id, { nowMs: T0 + 2000 });
  assert.strictEqual(pvp.usedToday(a, pvp.today(T0)), 0, 'un seul prêt : aucun quota');
  const run = pvp.ready(b, d.id, { nowMs: T0 + 3000 });
  assert.strictEqual(run.status, 'running');
  assert.strictEqual(run.duration_s, 60);
  assert.strictEqual(Date.parse(run.start_at), T0 + 3000 + pvp.COUNTDOWN_MS);
  assert.strictEqual(pvp.usedToday(a, run.day), 1);
  assert.strictEqual(pvp.usedToday(b, run.day), 1);
  assert.throws(() => pvp.createChallenge(a, { nowMs: T0 + 4000 }), code('busy'), 'pas de combat simultané');
  // Vue joueur : pas de score adverse avant la fin, pas de journal
  const v = pvp.duelFor(a, d.id, { nowMs: T0 + 10_000 }).duel;
  assert.strictEqual(v.otherScore, null);
  assert.strictEqual(v.opponent, db.getUserById(b).username);
});

test('refus, annulation, expirations : aucun quota consommé', () => {
  const a = newUser(), b = newUser();
  const d1 = pvp.createChallenge(a, { nowMs: T0 });
  pvp.cancel(a, d1.id, { nowMs: T0 + 1 });
  const d2 = pvp.createChallenge(a, { nowMs: T0 + 2 });
  pvp.acceptChallenge(b, d2.id, { nowMs: T0 + 3 });
  const x = pvp.cancel(b, d2.id, { nowMs: T0 + 4 });
  assert.strictEqual(x.end_reason, 'declined_by_opponent');
  const d3 = pvp.createChallenge(a, { nowMs: T0 + 5 });
  pvp.sweepTx(T0 + 5 + pvp.OPEN_TTL_MS);
  assert.strictEqual(conn().prepare('SELECT status FROM pvp_duels WHERE id = ?').get(d3.id).status, 'expired');
  const d4 = pvp.createChallenge(a, { nowMs: T0 + pvp.OPEN_TTL_MS + 10 });
  pvp.acceptChallenge(b, d4.id, { nowMs: T0 + pvp.OPEN_TTL_MS + 20 });
  pvp.ready(a, d4.id, { nowMs: T0 + pvp.OPEN_TTL_MS + 30 });
  pvp.sweepTx(T0 + pvp.OPEN_TTL_MS + 20 + pvp.READY_WINDOW_MS);
  assert.strictEqual(conn().prepare('SELECT end_reason FROM pvp_duels WHERE id = ?').get(d4.id).end_reason, 'not_ready');
  assert.strictEqual(pvp.usedToday(a, pvp.today(T0)), 0);
  assert.strictEqual(pvp.usedToday(b, pvp.today(T0)), 0);
  assert.throws(() => pvp.cancel(newUser(), d4.id), code('not_found'));
});

test('recomptage serveur du journal : rebonds fusionnés, bornes, ordre, cadence, rafale, régularité', () => {
  const r = { ...pvp.DEFAULTS };
  assert.deepStrictEqual(pvp.scoreTaps(humanTaps(300, 60), 60, r), { score: 300, raw: 300, flags: [] }, '5 taps/s humain');
  assert.strictEqual(pvp.scoreTaps([100, 110, 120, 500], 60, r).score, 2, 'rebonds < 35 ms : un seul tap, sans sanction');
  assert.deepStrictEqual(pvp.scoreTaps([100, 60_400], 60, r).flags, ['out_of_bounds'], 'après la fin');
  assert.deepStrictEqual(pvp.scoreTaps([-1], 60, r).flags, ['out_of_bounds']);
  assert.deepStrictEqual(pvp.scoreTaps([500, 400], 60, r).flags, ['unordered']);
  assert.deepStrictEqual(pvp.scoreTaps([1.5], 60, r).flags, ['out_of_bounds']);
  assert.deepStrictEqual(pvp.scoreTaps('999', 60, r).flags, ['malformed']);
  assert.deepStrictEqual(pvp.scoreTaps(new Array(60 * 25 + 6).fill(0), 60, r).flags, ['overflow']);
  // Moyenne 16/s sur 60 s (au-delà de 15) : cadence non humaine
  assert.ok(pvp.scoreTaps(humanTaps(960, 60), 60, r).flags.includes('cadence'));
  // 12/s en moyenne : humain rapide accepté (pas de faux positif)
  assert.deepStrictEqual(pvp.scoreTaps(humanTaps(720, 60), 60, r).flags, []);
  // Rafale : 120 taps en 5 s (24/s) au milieu d'un journal calme
  const burst = [...humanTaps(100, 20), ...Array.from({ length: 120 }, (_, i) => 30_000 + i * 41 + (i % 3) * 3)];
  assert.ok(pvp.scoreTaps(burst, 60, r).flags.includes('burst'));
  // Régularité robotique : 10 taps/s pile toutes les 100 ms
  assert.ok(pvp.scoreTaps(Array.from({ length: 500 }, (_, i) => 100 + i * 100), 60, r).flags.includes('regular'));
});

test('résultat : victoire, crédit unique dans la sauvegarde, score client ignoré, envoi idempotent', () => {
  const a = newUser(), b = newUser();
  const d = startDuel(a, b);
  const end = endOf(d);
  assert.throws(() => pvp.submit(a, d.id, humanTaps(200, 60), { nowMs: end - 10_000 }), code('too_early'));
  const tapsA = humanTaps(240, 60, 7);
  pvp.submit(a, d.id, tapsA, { nowMs: end + 500 });
  assert.strictEqual(pvp.submit(a, d.id, tapsA, { nowMs: end + 900 }).status, 'running', 'rejeu identique : même état');
  assert.throws(() => pvp.submit(a, d.id, humanTaps(299, 60), { nowMs: end + 1000 }), code('already_submitted'), 'journal différent refusé');
  // Résultat en attente de l'adversaire
  const wait = pvp.duelFor(a, d.id, { nowMs: end + 1100 }).duel;
  assert.ok(wait.meSubmitted && !wait.otherSubmitted && wait.result === null);
  const fin = pvp.submit(b, d.id, humanTaps(180, 60, 3), { nowMs: end + 2000 });
  assert.strictEqual(fin.status, 'finished');
  assert.strictEqual(fin.winner_id, a);
  const va = pvp.duelFor(a, d.id, { nowMs: end + 3000 }).duel;
  assert.strictEqual(va.outcome, 'win'); assert.strictEqual(va.myScore, 240); assert.strictEqual(va.otherScore, 180);
  assert.strictEqual(va.fragments, 1); assert.strictEqual(va.fragmentsStatus, 'pending');
  const vb = pvp.duelFor(b, d.id, { nowMs: end + 3000 }).duel;
  assert.strictEqual(vb.outcome, 'loss'); assert.strictEqual(vb.fragments, 0, 'défaite : rien, aucune perte');
  const data = { relicFragments: 4 };
  assert.deepStrictEqual(pvp.deliverInto(a, data, { nowMs: end + 4000 }).fragments, 1);
  assert.strictEqual(data.relicFragments, 5);
  assert.strictEqual(pvp.deliverInto(a, data, { nowMs: end + 5000 }).fragments, 0, 'crédit unique');
  assert.strictEqual(data.relicFragments, 5);
  assert.strictEqual(pvp.deliverInto(b, {}).fragments, 0);
});

test('3 combats par jour dans l\'ordre 60/120/180 s, 1/2/3 fragments, 6 au plus ; reset à minuit Bruxelles', () => {
  const a = newUser(), b = newUser();
  let now = T0;
  const durs = [];
  for (let i = 0; i < 3; i++) {
    const d = startDuel(a, b, now);
    durs.push([d.duration_s, d.reward]);
    pvp.submit(a, d.id, humanTaps(d.duration_s * 4, d.duration_s), { nowMs: endOf(d) + 100 });
    pvp.submit(b, d.id, humanTaps(d.duration_s * 2, d.duration_s), { nowMs: endOf(d) + 200 });
    now = endOf(d) + 1000;
  }
  assert.deepStrictEqual(durs, [[60, 1], [120, 2], [180, 3]]);
  assert.strictEqual(pvp.fragmentsOn(a, pvp.today(T0)), 6);
  assert.throws(() => pvp.createChallenge(a, { nowMs: now }), code('quota'), '4e combat refusé');
  assert.throws(() => pvp.createChallenge(b, { nowMs: now }), code('quota'), 'quota de l\'accepteur aussi');
  const st = pvp.stateFor(a, { nowMs: now });
  assert.strictEqual(st.used, 3); assert.strictEqual(st.next, null); assert.strictEqual(st.fragmentsToday, 6);
  // Minuit Bruxelles (23:00 UTC en hiver) : nouveau jour, palier 0
  const midnight = Date.parse('2026-12-10T23:00:00.000Z');
  assert.strictEqual(pvp.nextDayMs(T0), midnight);
  assert.strictEqual(pvp.stateFor(a, { nowMs: midnight + 1 }).used, 0);
  const d = pvp.createChallenge(a, { nowMs: midnight + 1 });
  assert.strictEqual(d.duration_s, 60);
});

test('paliers différents : défi invisible et refusé ; jour changé entre défi et départ → palier recalculé', () => {
  const a = newUser(), b = newUser(), c = newUser();
  const d0 = startDuel(a, b);
  pvp.submit(a, d0.id, humanTaps(200, 60), { nowMs: endOf(d0) + 1 });
  pvp.submit(b, d0.id, humanTaps(200, 60, 9), { nowMs: endOf(d0) + 2 });   // égalité possible ou non : peu importe ici
  const now = endOf(d0) + 1000;
  const dc = pvp.createChallenge(c, { nowMs: now });            // c au palier 0, a au palier 1
  assert.ok(!pvp.stateFor(a, { nowMs: now }).open.some(o => o.id === dc.id), 'autre palier invisible');
  assert.throws(() => pvp.acceptChallenge(a, dc.id, { nowMs: now }), code('tier'));
  // Défi créé à 23:59 (palier 1 pour a et b), départ après minuit : palier 0 du nouveau jour
  pvp.cancel(c, dc.id, { nowMs: now });
  const late = Date.parse('2026-12-10T22:59:00.000Z');
  const d = pvp.createChallenge(a, { nowMs: late });
  assert.strictEqual(d.tier, 1);
  pvp.acceptChallenge(b, d.id, { nowMs: late + 1000 });
  pvp.ready(a, d.id, { nowMs: late + 59_000 });
  const run = pvp.ready(b, d.id, { nowMs: late + 61_000 });
  assert.strictEqual(run.status, 'running');
  assert.strictEqual(run.day, '2026-12-11'); assert.strictEqual(run.tier, 0); assert.strictEqual(run.duration_s, 60);
});

test('égalité : comptabilisée sans récompense ; absent : l\'autre gagne ; faible activité et journal invalide', () => {
  const a = newUser(), b = newUser();
  // Égalité
  let d = startDuel(a, b);
  const same = humanTaps(150, 60, 5);
  pvp.submit(a, d.id, same, { nowMs: endOf(d) });
  let f = pvp.submit(b, d.id, humanTaps(150, 60, 11), { nowMs: endOf(d) });
  assert.strictEqual(f.result, 'tie'); assert.strictEqual(f.winner_id, null);
  assert.strictEqual(pvp.usedToday(a, f.day), 1, 'combat comptabilisé');
  assert.strictEqual(pvp.pendingFragments(a) + pvp.pendingFragments(b), 0);
  // Absent : a envoie, b jamais → finalisé à l'échéance
  d = startDuel(a, b, endOf(d) + 1000);
  pvp.submit(a, d.id, humanTaps(300, 120), { nowMs: endOf(d) + 10 });
  assert.throws(() => pvp.submit(b, d.id, humanTaps(10, 120), { nowMs: Date.parse(d.submit_deadline) + 1 }), code('too_late'));
  f = conn().prepare('SELECT * FROM pvp_duels WHERE id = ?').get(d.id);
  assert.strictEqual(f.status, 'finished'); assert.strictEqual(f.winner_id, a); assert.strictEqual(f.end_reason, 'deadline');
  assert.strictEqual(conn().prepare('SELECT outcome FROM pvp_participants WHERE duel_id = ? AND user_id = ?').get(d.id, b).outcome, 'absent');
  assert.strictEqual(pvp.pendingFragments(a), 2);
  // Faible activité : 30 taps en 180 s (< 1/s) contre absent → aucune récompense ; journal falsifié de b → invalide
  d = startDuel(a, b, Date.parse(d.submit_deadline) + 1000);
  pvp.submit(a, d.id, humanTaps(30, 180), { nowMs: endOf(d) });
  f = pvp.submit(b, d.id, Array.from({ length: 4000 }, (_, i) => i * 40), { nowMs: endOf(d) });
  assert.strictEqual(f.result, 'low_activity'); assert.strictEqual(f.winner_id, null);
  const pb = conn().prepare('SELECT * FROM pvp_participants WHERE duel_id = ? AND user_id = ?').get(d.id, b);
  assert.strictEqual(pb.outcome, 'invalid'); assert.strictEqual(pb.score, 0); assert.ok(JSON.parse(pb.flags).length);
});

test('score falsifié : un journal impossible perd contre un humain, même avec un « score » énorme', () => {
  const a = newUser(), b = newUser();
  const d = startDuel(a, b);
  const robot = Array.from({ length: 1400 }, (_, i) => 40 + i * 42);   // ≈ 23,8/s, régulier
  pvp.submit(a, d.id, robot, { nowMs: endOf(d) });
  const f = pvp.submit(b, d.id, humanTaps(200, 60), { nowMs: endOf(d) });
  assert.strictEqual(f.winner_id, b);
  const pa = conn().prepare('SELECT flags, score FROM pvp_participants WHERE duel_id = ? AND user_id = ?').get(d.id, a);
  assert.ok(JSON.parse(pa.flags).includes('cadence')); assert.strictEqual(pa.score, 0);
});

test('barème figé à la création (aucune modification rétroactive) ; plafond 6 fragments appliqué', () => {
  const a = newUser(), b = newUser();
  const d = pvp.createChallenge(a, { nowMs: T0 });
  pvp.updateSettings({ durations: [30, 60, 90], rewards: [5, 5, 5] });
  pvp.acceptChallenge(b, d.id, { nowMs: T0 + 1 });
  pvp.ready(a, d.id, { nowMs: T0 + 2 });
  const run = pvp.ready(b, d.id, { nowMs: T0 + 3 });
  assert.strictEqual(run.duration_s, 60); assert.strictEqual(run.reward, 1, 'règles du défi conservées');
  pvp.updateSettings({ durations: [60, 120, 180], rewards: [1, 2, 3] });
  pvp.updateSettings({ durations: [30, 60, 90] });
  assert.deepStrictEqual([pvp.settings().durations, pvp.settings().rewards], [[30, 60, 90], [1, 2, 3]], 'durées seules appliquées');
  pvp.updateSettings({ durations: [60, 120, 180] });
  assert.throws(() => pvp.updateSettings({ durations: [60, 120], rewards: [1, 2, 3] }), code('bad_rewards'));
  assert.throws(() => pvp.updateSettings({ durations: [5], rewards: [1] }), code('bad_durations'));
  assert.throws(() => pvp.updateSettings({ maxCps: 3 }), code('bad_value'));
});

test('éligibilité : blocs manuels validés et anti-bot ; versement retenu pendant une vérification ; OFF = rien', () => {
  const a = newUser(), b = newUser();
  pvp.updateSettings({ minManualBlocks: 50 });
  assert.throws(() => pvp.createChallenge(a, { nowMs: T0 }), code('not_eligible'));
  assert.strictEqual(pvp.stateFor(a, { nowMs: T0 }).eligible, false);
  const season = conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', '2026-12-01', '2026-12-31', 'closed')").run().lastInsertRowid;
  for (const u of [a, b]) conn().prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks) VALUES (?, ?, 80)').run(season, u);
  conn().prepare('UPDATE season_rankings SET effective_manual_blocks = 80 WHERE user_id IN (?, ?)').run(a, b);
  const d = startDuel(a, b);
  pvp.submit(a, d.id, humanTaps(200, 60), { nowMs: endOf(d) });
  pvp.submit(b, d.id, humanTaps(100, 60), { nowMs: endOf(d) });
  conn().prepare("INSERT INTO antibot_challenges (user_id, status, mode, created_ms) VALUES (?, 'pending', 'enforce', ?)").run(a, T0);
  assert.throws(() => pvp.deliverInto(a, {}, { nowMs: endOf(d) + 10 }), code('antibot'));
  assert.throws(() => pvp.createChallenge(a, { nowMs: endOf(d) + 10 }), code('antibot'));
  conn().prepare("UPDATE antibot_challenges SET status = 'passed' WHERE user_id = ?").run(a);
  pvp.updateSettings({ mode: 'off' });
  assert.throws(() => pvp.deliverInto(a, {}, { nowMs: endOf(d) + 20 }), code('pvp_off'), 'OFF : aucune distribution');
  assert.strictEqual(pvp.pendingFragments(a), 1, 'le gain reste en attente');
  pvp.updateSettings({ mode: 'on', go: 'GO', note: 'retour' });
  const data = {};
  assert.strictEqual(pvp.deliverInto(a, data, { nowMs: endOf(d) + 30 }).fragments, 1);
  assert.strictEqual(data.relicFragments, 1);
  pvp.updateSettings({ minManualBlocks: 0 });
});

test('admin : vue, journal en ajout seul', () => {
  const v = pvp.adminView();
  assert.strictEqual(v.settings.mode, 'on');
  assert.ok(v.totals.duels > 0 && v.recent.length > 0 && v.log.length > 0);
  assert.ok(v.recent[0].participants.length >= 1);
  assert.throws(() => conn().prepare('DELETE FROM pvp_log').run(), /ajout seul/);
  assert.throws(() => conn().prepare("UPDATE pvp_log SET action = 'x'").run(), /ajout seul/);
});
