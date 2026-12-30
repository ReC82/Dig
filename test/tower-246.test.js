/**
 * #246 — Tour des mineurs : jugement au seuil exact et dans la fenêtre, mêmes seuils anti-triche que les duels, un seul essai par compte, envoi unique et
 * renvoi, récompense une fois par étage et par jour, défi du jour déterministe, records, réglages, ouverture unique ; minage et duels intacts ; essai isolé
 * (base ENTIÈRE comparée, compte standard et lody) ; langues et règle de frappe du navigateur.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-tower-246-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db         = require('../server/db');
const previews   = require('../server/previews');
const monuments  = require('../server/monuments');
const pvp        = require('../server/pvpDuels');
const Core       = require('../server/towerCore');
const tower      = require('../server/tower');
const filons     = require('../server/filons');
const T          = require('../server/towerTrial');
const challenges = require('../server/challenges');
const UI         = require('../public/js/tower');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const NOON = Date.parse('2026-12-29T12:00:00Z');
let clock = NOON, seq = 0;

function newUser(name = `t246_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
/** Frappes humaines : `n` appuis irréguliers, à environ `gap` ms. */
const human = (n, gap = 170, from = 200) => { const out = []; let t = from; for (let i = 0; i < n; i++) { out.push(t); t += gap + ((i * 37) % 61) - 30; } return out; };
const stock = u => monuments.stockOf('real', u);
/** Joue un essai entier : départ, attente de la fenêtre, envoi. */
function play(u, slot, taps, { wait } = {}) {
  const { started: a } = tower.start(u, { slot, requestId: rid() });
  clock += wait ?? Core.COUNTDOWN_MS + a.seconds * 1000;
  return tower.submit(u, { id: a.id, taps, input: 'touch' }).ended;
}
const climb = (u, n) => { for (let i = 1; i <= n; i++) assert.strictEqual(play(u, `e${i}`, human(Core.STAGES[i - 1].target, 180)).status, 'won'); };
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'tower_trial'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('./helpers/free-plays')(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); require('../server/creatures').init(); require('../server/creatureExplore').init(); require('../server/iconStudio').init(); filons.init(); pvp.init(); tower.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test 246' });
  tower._setNow(() => clock); filons._setNow(() => clock); T.trial._setNow(() => clock);
});
test.beforeEach(() => { clock = NOON; });
test.after(() => { tower._setNow(null); filons._setNow(null); T.trial._setNow(null); });

test('ouverture : fermé par défaut, bêta réelle et essai une seule fois, un OFF du panel n\'est jamais rejoué', () => {
  const u = newUser();
  assert.strictEqual(tower.playerView(u), null); assert.deepStrictEqual(challenges.available(u), []); err(() => tower.start(u, { slot: 'e1', requestId: rid() }), 'preview_off');
  assert.strictEqual(tower.applyOpening().done.tower, 'public'); assert.strictEqual(tower.applyOpening(), null); assert.strictEqual(T.applyOpening().done.tower_trial, 'test'); assert.strictEqual(T.applyOpening(), null);
  assert.deepStrictEqual(challenges.available(u), [{ id: 'tower', done: 0, total: 6, daily: null }], 'dès l\'inscription, sans bloc, village, Digling ni duel');
  previews.updateSettings('tower', { mode: 'off' }); assert.strictEqual(tower.applyOpening(), null); assert.deepStrictEqual(challenges.available(u), []);
  previews.updateSettings('tower', { mode: 'public', go: 'GO', note: 'test 246' });
});

test('barème de départ : croissant, à portée d\'une cadence tranquille, loin des seuils anti-triche', () => {
  const pace = Core.STAGES.map(s => s.target / s.seconds);
  assert.deepStrictEqual(Core.STAGES.map(s => [s.target, s.seconds]), [[30, 30], [60, 45], [100, 60], [160, 75], [220, 90], [330, 120]]);
  assert.ok(pace.every((p, i) => !i || p > pace[i - 1]) && pace[5] < 3 && Core.LIMITS.pace < pvp.DEFAULTS.maxCps / 3);
});

test('jugement : seuil exact, fenêtre stricte, rebond, réussite dès l\'objectif, échec seulement à la fin', () => {
  const rules = { target: 30, seconds: 30, maxCps: 15, burstCps: 20 }, end = 3000 + 30_000, j = (taps, now = end) => Core.judge(taps, rules, 0, now);
  assert.strictEqual(j(human(29)).status, 'lost'); const w = j(human(30)); assert.strictEqual(w.status, 'won'); assert.strictEqual(w.score, 30); assert.strictEqual(w.reachedMs, human(30)[29]);
  const late = [...human(29), 30_000]; assert.strictEqual(j(late).status, 'won', 'dernière milliseconde comptée'); assert.strictEqual(j([...human(29), 30_001]).status, 'lost', 'une milliseconde après : non comptée, sans sanction');
  assert.strictEqual(j([-1, ...human(30)]).status, 'invalid', 'avant le départ'); const b = human(29); assert.strictEqual(j([...b, b[28] + 34]).status, 'lost', 'rebond : une seule frappe'); assert.strictEqual(j([...b, b[28] + 35]).status, 'won');
  const last = human(30)[29]; assert.strictEqual(j(human(30), 3000 + last).status, 'won', 'arrêt volontaire dès l\'objectif'); assert.deepStrictEqual(j(human(30), 3000 + last - Core.TOLERANCE_MS - 1), { early: true }); assert.deepStrictEqual(j(human(29), end - Core.TOLERANCE_MS - 1), { early: true }, 'un échec attend la fin');
  assert.strictEqual(j([]).status, 'lost');
});

test('arrêt à l\'objectif : exactement 160, frappes suivantes ignorées, envoi accepté dès la 160e, jamais avant', () => {
  const rules = { target: 160, seconds: 75, ...Core.guard() }, taps = human(200, 170), at = taps[159], j = (t, now = 1e9) => Core.judge(t, rules, 0, now);
  for (const t of [taps.slice(0, 160), taps.slice(0, 173), taps]) assert.deepStrictEqual((({ status, score, reachedMs }) => [status, score, reachedMs])(j(t)), ['won', 160, at], String(t.length));
  assert.strictEqual(j(taps, 3000 + at).status, 'won', 'surplus d\'une page ancienne : jugé à la 160e frappe'); assert.deepStrictEqual(j(taps.slice(0, 160), 3000 + at - Core.TOLERANCE_MS - 1), { early: true });
  const fake = [...taps.slice(0, 159), taps[158] + 10]; assert.deepStrictEqual([j(fake).status, j(fake).score], ['lost', 159], '160 envoyées, 159 valides : score corrigé');
  assert.strictEqual(j([...taps.slice(0, 159), 75_001, 75_050]).status, 'lost', 'fin du temps sans l\'objectif');
});

test('records d\'avant l\'arrêt à l\'objectif : frappes gardées en base, seul le temps mesuré compte, colonne ajoutée sans perte', () => {
  const u = newUser(); c().prepare("INSERT INTO tower_records (user_id, slot, rule, best_score, best_ms, last_score) VALUES (?, 'e1', '30/30', 43, 6000, 43)").run(u); const row = () => c().prepare('SELECT * FROM tower_records WHERE user_id = ?').get(u), was = row();
  c().exec('ALTER TABLE tower_records DROP COLUMN last_ms'); tower.init(); tower.init(); assert.deepStrictEqual(row(), was); assert.deepStrictEqual(tower.playerView(u).stages[0].record, { score: 43, ms: 6000, last: 43, lastMs: null });
  assert.strictEqual(play(u, 'e1', human(30, 210)).isRecord, false, 'plus lent'); assert.strictEqual(row().best_ms, 6000); assert.strictEqual(play(u, 'e1', human(30, 130)).isRecord, true); assert.deepStrictEqual([row().best_score, row().best_ms, row().last_ms], [43, human(30, 130)[29], human(30, 130)[29]]);
});

test('anti-triche : mêmes refus que les duels, sans sanction ni seuil révélé', () => {
  const rules = { target: 100, seconds: 60, ...Core.guard() }, j = taps => Core.judge(taps, rules, 0, 1e9);
  const cases = { machine: Array.from({ length: 200 }, (_, i) => i * 120), rafale: Array.from({ length: 150 }, (_, i) => i * 40 + (i % 3)), desordre: [500, 400], texte: ['1', '2'], nul: null, objet: [{}], decimal: [1.5] };
  for (const [k, taps] of Object.entries(cases)) { assert.strictEqual(j(taps).status, 'invalid', k); if (k === 'machine' || k === 'rafale') assert.deepStrictEqual(j(taps).flags, pvp.scoreTaps(taps, 60, pvp.settings()).flags, k); }
  const u = newUser(), r = play(u, 'e1', Array.from({ length: 200 }, (_, i) => i * 120));
  assert.strictEqual(r.status, 'invalid'); assert.strictEqual(r.score, 0); assert.deepStrictEqual(stock(u), {}); assert.ok(!/flags|regular|cps/i.test(JSON.stringify([r, tower.playerView(u)])), 'motif réservé au panel');
  assert.strictEqual(tower.playerView(u).stages[0].record, null); assert.strictEqual(play(u, 'e1', human(30)).status, 'won', 'rejouer aussitôt'); assert.deepStrictEqual(tower.adminView().recent.find(x => x.status === 'invalid').flags, ['regular']);
});

test('parcours : étages dans l\'ordre, récompense une fois par étage, rejouer pour le record', () => {
  const u = newUser(), save0 = db.getUserSave(u).data; err(() => tower.start(u, { slot: 'e2', requestId: rid() }), 'locked'); err(() => tower.start(u, { slot: 'e7', requestId: rid() }), 'bad_slot'); err(() => tower.start(u, { slot: 'e1', requestId: 'x' }), 'bad_request_id');
  const lost = play(u, 'e1', human(12)); assert.deepStrictEqual([lost.status, lost.score, lost.first, lost.reward, lost.isRecord], ['lost', 12, false, [], false]); assert.deepStrictEqual(tower.playerView(u).stages[0].record, { score: 12, ms: null, last: 12, lastMs: null }); err(() => tower.start(u, { slot: 'e2', requestId: rid() }), 'locked');
  const first = play(u, 'e1', human(34)); assert.deepStrictEqual([first.first, first.score, first.isRecord, first.record], [true, 30, true, { score: 30, ms: human(30)[29] }]); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
  const again = play(u, 'e1', human(60, 171)); assert.deepStrictEqual([again.status, again.score, again.first, again.reward, again.isRecord, again.record.ms], ['won', 30, false, [], false, human(30)[29]], 'plus de frappes : aucun record'); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
  assert.strictEqual(play(u, 'e1', human(30, 120)).isRecord, true, 'objectif atteint plus tôt'); assert.strictEqual(play(u, 'e1', human(29, 110)).isRecord, false, 'un échec ne bat rien'); const s = tower.playerView(u).stages[0]; assert.deepStrictEqual([s.record, s.cleared], [{ score: 30, ms: human(30, 120)[29], last: 29, lastMs: null }, true]);
  for (let i = 2; i <= 6; i++) play(u, `e${i}`, human(Core.STAGES[i - 1].target, 180));
  const v = tower.playerView(u); assert.strictEqual(v.done, 6); assert.deepStrictEqual(stock(u), { baies: 2, bois: 33, herbes: 13, pierre: 15 }, 'sans rune utilisable : du bois à la place');
  assert.strictEqual(db.getUserSave(u).data, save0, 'la sauvegarde de minage n\'est jamais écrite');
  const refs = c().prepare('SELECT DISTINCT kind, ref FROM inventory_ledger WHERE user_id = ? ORDER BY ref').all(u); assert.deepStrictEqual(refs.map(r => r.ref), [1, 2, 3, 4, 5, 6].map(n => `tower:${u}:e${n}`)); assert.ok(refs.every(r => r.kind === 'tower'));
  assert.throws(() => c().prepare('DELETE FROM tower_clears WHERE user_id = ?').run(u), /définitive/);
});

test('un seul essai à la fois : renvoi du départ, autre appareil, abandon, fenêtre finie', () => {
  const u = newUser(), req = rid(), { started: a } = tower.start(u, { slot: 'e1', requestId: req }); clock += 5000;
  const dup = tower.start(u, { slot: 'e1', requestId: req }); assert.strictEqual(dup.started.id, a.id); assert.strictEqual(dup.started.agoMs, 5000, 'aucun temps rendu');
  err(() => tower.start(u, { slot: 'e1', requestId: rid() }), 'busy'); assert.strictEqual(tower.playerView(u).active.id, a.id); assert.strictEqual(tower.playerView(u).active.leftMs, 28_000);
  tower.quit(newUser(), { id: a.id }); assert.ok(tower.playerView(u).active, 'l\'essai d\'un autre compte est intouchable'); tower.quit(u, { id: a.id }); assert.strictEqual(tower.playerView(u).active, null); err(() => tower.submit(u, { id: a.id, taps: human(30) }), 'already_submitted'); assert.deepStrictEqual(stock(u), {});
  const { started: b } = tower.start(u, { slot: 'e1', requestId: rid() }); clock += 34_001; assert.strictEqual(tower.playerView(u).active, null); const { started: d } = tower.start(u, { slot: 'e1', requestId: rid() }); assert.notStrictEqual(d.id, b.id);
  assert.strictEqual(tower.submit(u, { id: b.id, taps: human(30) }).ended.first, true, 'résultat resté sur l\'autre appareil : encore compté, fenêtres jamais superposées');
});

test('envoi : trop tôt, unique, renvoyé après coupure, journal différent refusé, délai de deux heures', () => {
  const u = newUser(), { started: a } = tower.start(u, { slot: 'e1', requestId: rid() }), taps = human(40); err(() => tower.submit(u, { id: a.id, taps }), 'too_early'); assert.strictEqual(tower.playerView(u).active.id, a.id);
  clock += 33_000; err(() => tower.submit(newUser(), { id: a.id, taps }), 'not_found'); const r = tower.submit(u, { id: a.id, taps }); assert.deepStrictEqual(tower.submit(u, { id: a.id, taps }), { duplicate: true, ended: r.ended }); err(() => tower.submit(u, { id: a.id, taps: human(41) }), 'already_submitted');
  assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
  for (const [late, ok] of [[Core.SUBMIT_MS, true], [Core.SUBMIT_MS + 1, false]]) { const x = newUser(), { started } = tower.start(x, { slot: 'e1', requestId: rid() }); clock += 33_000 + late; if (ok) assert.strictEqual(tower.submit(x, { id: started.id, taps }).ended.status, 'won'); else err(() => tower.submit(x, { id: started.id, taps }), 'too_late'); }
});

test('panne pendant le versement : rien n\'est écrit, l\'essai reste à envoyer', () => {
  const u = newUser(), { started: a } = tower.start(u, { slot: 'e1', requestId: rid() }), was = db.logUserEvent; clock += 33_000;
  const before = fingerprint(); c().exec("CREATE TRIGGER t246_panne BEFORE INSERT ON tower_clears BEGIN SELECT RAISE(ABORT, 'panne'); END"); try { assert.throws(() => tower.submit(u, { id: a.id, taps: human(30) }), /panne/); } finally { c().exec('DROP TRIGGER t246_panne'); }
  assert.deepStrictEqual(fingerprint(), before); assert.strictEqual(db.logUserEvent, was); assert.strictEqual(tower.submit(u, { id: a.id, taps: human(30) }).ended.first, true); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
});

test('vérification anti-bot en cours : départ et envoi attendent, rien n\'est perdu', () => {
  const u = newUser(), was = pvp.antibotHold, { started: a } = tower.start(u, { slot: 'e1', requestId: rid() }); clock += 33_000; pvp.antibotHold = () => 'challenge';
  try { err(() => tower.submit(u, { id: a.id, taps: human(30) }), 'antibot'); err(() => tower.start(u, { slot: 'e1', requestId: rid() }), 'antibot'); } finally { pvp.antibotHold = was; }
  assert.strictEqual(tower.submit(u, { id: a.id, taps: human(30) }).ended.status, 'won');
});

test('défi du jour : dès l\'étage 2, déterministe, figé au départ, une récompense par jour de Bruxelles', () => {
  const u = newUser(); assert.deepStrictEqual(tower.playerView(u).daily, { locked: true }); err(() => tower.start(u, { slot: 'j-2026-12-29', requestId: rid() }), 'locked'); climb(u, 2);
  let d = tower.playerView(u).daily; assert.strictEqual(d.slot, 'j-2026-12-29'); assert.strictEqual(d.stage, 2); assert.ok(Core.DAILY_SECONDS.includes(d.seconds)); const s0 = stock(u);
  assert.strictEqual(play(u, d.slot, human(d.target, 200)).first, true); assert.deepStrictEqual(stock(u), { ...s0, bois: s0.bois + 1, pierre: s0.pierre + 5, herbes: s0.herbes + 1 }); assert.strictEqual(play(u, d.slot, human(d.target, 200)).first, false);
  climb(u, 6); assert.deepStrictEqual((({ stage, target, seconds }) => [stage, target, seconds])(tower.playerView(u).daily), [d.stage, d.target, d.seconds], 'monter ne change pas le défi commencé'); assert.strictEqual(challenges.available(u)[0].daily, 'done');
  // Minuit : un essai parti avant compte pour son jour ; l'ancien défi ne se relance plus
  clock = Date.parse('2026-12-30T22:59:50Z'); d = tower.playerView(u).daily; assert.strictEqual(d.slot, 'j-2026-12-30'); assert.strictEqual(d.leftMs, 10_000); const { started: a } = tower.start(u, { slot: d.slot, requestId: rid() }); clock += 3000 + d.seconds * 1000;
  assert.strictEqual(tower.playerView(u).daily.slot, 'j-2026-12-31'); assert.strictEqual(tower.submit(u, { id: a.id, taps: human(d.target, 200) }).ended.first, true); assert.strictEqual(tower.playerView(u).daily.cleared, false); err(() => tower.start(u, { slot: 'j-2026-12-30', requestId: rid() }), 'day_over'); err(() => tower.start(u, { slot: 'j-2027-01-01', requestId: rid() }), 'day_over');
  const seen = new Set(); for (let i = 0; i < 400; i++) { const day = new Date(NOON + i * 86_400_000).toISOString().slice(0, 10), x = Core.dailyFor(day, [1, 2, 3, 4, 5, 6], Core.STAGES); assert.deepStrictEqual(Core.dailyFor(day, [6, 5, 4, 3, 2, 1], Core.STAGES), x); assert.ok(x.stage >= 2 && x.target / x.seconds <= 3); seen.add(`${x.stage}/${x.seconds}`); } assert.strictEqual(seen.size, 15, 'tous les étages et toutes les durées passent');
  assert.strictEqual(Core.dailyFor('2026-12-29', [1], Core.STAGES), null);
});

test('réglages : bornés, appliqués aux départs suivants, record séparé, réussites gardées, défi du jour coupable', () => {
  const stages = tower.settings().stages.map(x => ({ ...x })), one = x => [{ ...stages[0], ...x }, ...stages.slice(1)];
  for (const bad of [{ target: 4 }, { target: 601 }, { target: 30.5 }, { seconds: 9 }, { seconds: 181 }, { target: 121, seconds: 30 }, { reward: { gems: 1 } }, { reward: { bois: 51 } }, { reward: null }]) err(() => tower.updateSettings({ stages: one(bad) }), 'bad_setting');
  err(() => tower.updateSettings({ stages: stages.slice(1) }), 'bad_setting'); err(() => tower.updateSettings({ daily: { enabled: 1 } }), 'bad_setting'); assert.strictEqual(tower.updateSettings({ stages }).changed, false);
  const u = newUser(), w = newUser(); climb(w, 1); const { started: a } = tower.start(u, { slot: 'e1', requestId: rid() }); assert.ok(tower.updateSettings({ stages: one({ target: 40, reward: { bois: 9 } }) }).changed); clock += 33_000;
  assert.strictEqual(tower.submit(u, { id: a.id, taps: human(30) }).ended.status, 'won', 'règle du départ'); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 }); const v = tower.playerView(w).stages[0]; assert.deepStrictEqual([v.target, v.cleared, v.record], [40, true, null]);
  tower.updateSettings({ stages, daily: { enabled: false } }); assert.strictEqual(tower.playerView(w).daily, null); err(() => tower.start(w, { slot: 'j-2026-12-29', requestId: rid() }), 'bad_slot'); tower.updateSettings({ daily: { enabled: true } });
});

test('duels et minage intacts : seules les tables de la Tour et le stock changent', () => {
  const u = newUser(), before = fingerprint(); climb(u, 1); const after = fingerprint();
  assert.deepStrictEqual(Object.keys(after).filter(k => after[k] !== before[k]).sort(), ['inventory_ledger', 'inventory_stock', 'tower_attempts', 'tower_clears', 'tower_records', 'user_events'].filter(k => k in after));
});

const run = (a, u, body = {}) => T.trial.run(a, u, { requestId: rid(), ...body }).result;
test('essai : réussite, échec, nouvelle tentative, récompense simulée unique, étage suivant ; base entière inchangée (compte standard et lody)', () => {
  for (const u of [newUser('voisin'), newUser('lody')]) {
    run('reset', u); const before = fingerprint(), t0 = clock, go = (slot, n) => { const { started: a } = run('start', u, { slot }); clock += 13_000; return run('submit', u, { id: a.id, taps: human(n, 160) }).ended; };
    err(() => run('start', u, { slot: 'e2' }), 'locked'); const w = go('e1', 16); assert.deepStrictEqual([w.status, w.first, w.reward], ['won', true, [{ item: 'bois', qty: 2 }, { item: 'pierre', qty: 5 }]]); assert.strictEqual(T.view(u).stages[1].unlocked, true);
    assert.strictEqual(go('e2', 10).status, 'lost'); assert.strictEqual(go('e2', 26).first, true); const again = go('e1', 17); assert.deepStrictEqual([again.first, again.reward, again.isRecord], [false, [], false]); assert.strictEqual(again.score, 15); assert.strictEqual(T.view(u).done, 2);
    assert.ok(clock - t0 <= 60_000, 'moins d\'une minute de jeu'); const { started: a } = run('start', u, { slot: 'e1' }); err(() => run('submit', u, { id: a.id, taps: human(16, 160) }), 'too_early'); run('quit', u); err(() => run('submit', u, { id: a.id, taps: [] }), 'stale');
    assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écran : cinq langues complètes, sans mot de bêta, frappe jugée comme au serveur, images légères', () => {
  const X = UI._txt, keys = Object.keys(X.fr).sort();
  for (const l of ['fr', 'en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(X[l]).sort(), keys, l); for (const k of keys) { assert.ok(!/\bb[êe]ta\b|pilote/i.test(X[l][k]), k); assert.deepStrictEqual((X[l][k].match(/\{\w+\}/g) || []).sort(), (X.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); } }
  const rule = { seconds: 30, minIntervalMs: Core.MIN_INTERVAL_MS }, taps = []; for (const [t, ok] of [[-1, false], [0, true], [34, false], [35, true], [30_000, true], [30_001, false]]) assert.strictEqual(UI.hit(taps, t, rule), ok, String(t));
  const full = []; for (let i = 0; i < 200; i++) UI.hit(full, i * 90, { ...rule, target: 160 }); assert.strictEqual(full.length, 160, 'aucune frappe après l\'objectif');
  assert.strictEqual(Core.judge(taps, { target: 3, seconds: 30, ...Core.guard() }, 0, 1e9).score, taps.length);
  for (const f of ['tour', 'tour-cible', 'tour-maitre']) assert.ok(fs.statSync(path.join(PUB, 'assets/challenges/v1', `${f}.webp`)).size < 40_000, f);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.indexOf('js/tower.js') > html.indexOf('js/challenges.js')); assert.strictEqual(UI.FLOORS.length, Core.STAGES.length);
});
