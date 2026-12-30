/**
 * #249 — Salles enfouies : première porte entre 10 et 20 blocs manuels, cadence, garantie et plafond du jour, une seule porte fermée par type, types
 * impossibles ou fermés jamais tirés, Auto-Dig exclu, coups comptés une fois, entrée = épreuve existante (même récompense unique, porte ou accès direct),
 * réglages, ouverture unique ; aucune autre table touchée par une découverte ; essai isolé (base ENTIÈRE comparée, compte standard et lody) ; langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-rooms-249-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db         = require('../server/db');
const previews   = require('../server/previews');
const monuments  = require('../server/monuments');
const creatures  = require('../server/creatures');
const pvp        = require('../server/pvpDuels');
const Core       = require('../server/towerCore');
const tower      = require('../server/tower');
const filons     = require('../server/filons');
const survival   = require('../server/survival');
const rooms      = require('../server/rooms');
const T          = require('../server/roomsTrial');
const challenges = require('../server/challenges');
const UI         = require('../public/js/rooms');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const NOON = Date.parse('2026-12-29T12:00:00Z'), DAY = 86_400_000;
let clock = NOON, seq = 0, season;

function newUser(name = `r249_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  c().prepare('INSERT INTO season_rankings (user_id, season_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, 0, 0, 0)').run(id, season);
  return id;
}
const hand = new Map();
/** Mine `n` blocs, puis sauvegarde. `auto` : validés mais finis par l'Auto-Dig. */
function mine(u, n = 1, { auto = false, rand = () => 0.999 } = {}) {
  c().prepare('UPDATE season_rankings SET max_depth = max_depth + ?, manual_blocks = manual_blocks + ?, effective_manual_blocks = effective_manual_blocks + ? WHERE user_id = ?').run(n, n, n, u);
  if (!auto) hand.set(u, (hand.get(u) ?? 0) + n);
  return rooms.onSave(u, { seasonStats: { handFinalByType: { terre: hand.get(u) ?? 0 } }, rand });
}
/** Bloc par bloc jusqu'à une porte ; renvoie le nombre de blocs. */
function until(u, max, opt) { for (let i = 1; i <= max; i++) { const f = mine(u, 1, opt); if (f) return { n: i, ...f }; } return null; }
function clear(u, id, step = 1) { let r; for (let from = rooms.view(u).doors.find(d => d.id === id).hits; from < 6; from += step) { clock += 300; r = rooms.dig(u, { id, from, to: from + step }).door; } return r; }
const rows = u => c().prepare('SELECT * FROM buried_doors WHERE user_id = ? ORDER BY rowid').all(u);
function fingerprint(skip = () => false) {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    if (skip(name)) continue;
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'buried_rooms_trial'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('./helpers/free-plays')(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); creatures.init(); require('../server/creatureExplore').init(); require('../server/iconStudio').init();
  require('../server/wildCave').init(); require('../server/seals').init(); filons.init(); survival.init(); pvp.init(); tower.init(); require('../server/brotherhoods').init(); rooms.init(); rooms.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  season = c().prepare("SELECT id FROM seasons WHERE status = 'active' LIMIT 1").get()?.id;
  if (!season) season = Number(c().prepare("INSERT INTO seasons (name, start_date, end_date, status) VALUES ('T249', '2026-12-01', '2027-01-31', 'active')").run().lastInsertRowid);
  for (const k of ['inventory', 'filons', 'tower']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 249' });
  for (const m of [rooms, tower, filons, T.trial]) m._setNow(() => clock);
});
test.beforeEach(() => { clock = NOON; });
test.after(() => { for (const m of [rooms, tower, filons, T.trial]) m._setNow(null); });

test('ouverture : fermé par défaut, ouvert une seule fois, un OFF du panel n\'est jamais rejoué', () => {
  const u = newUser();
  assert.strictEqual(rooms.view(u), null); assert.strictEqual(mine(u, 1), null); err(() => rooms.dig(u, {}), 'preview_off');
  assert.strictEqual(rooms.applyOpening().done.buried_rooms, 'public'); assert.strictEqual(rooms.applyOpening(), null);
  assert.strictEqual(T.applyOpening().done.buried_rooms_trial, 'test'); assert.strictEqual(T.applyOpening(), null);
  previews.updateSettings('buried_rooms', { mode: 'off' }); assert.strictEqual(rooms.applyOpening(), null); assert.strictEqual(rooms.isPublic(), false);
  previews.updateSettings('buried_rooms', { mode: 'public', go: 'GO', note: 'test 249' });
  assert.deepStrictEqual(rooms.view(u), { doors: [], rooms: [], needDigling: false });
});

test('compte neuf et ancien compte : première porte entre 10 et 20 blocs, seconde d\'un autre type, une porte fermée par type', () => {
  for (const r of [0, 0.5, 0.999]) {
    const u = newUser(), f = until(u, 30, { rand: () => r });
    assert.ok(f.n >= 10 && f.n <= 20, `compte neuf : ${f.n}`); assert.strictEqual(f.depth, f.n);
  }
  const old = newUser(); c().prepare('UPDATE season_rankings SET max_depth = 900, manual_blocks = 800, effective_manual_blocks = 800 WHERE user_id = ?').run(old); hand.set(old, 700);
  assert.strictEqual(rooms.onSave(old, { seasonStats: { handFinalByType: { terre: 700 } } }), null, 'aucun rétro-tirage');
  const f = until(old, 20); assert.ok(f.n >= 10 && f.n <= 20, `ancien compte : ${f.n}`); assert.ok(f.depth > 900);
  const again = until(old, 160); assert.strictEqual(again.n, 150, 'garantie');
  const [a, b] = rows(old); assert.notStrictEqual(a.room, b.room); assert.deepStrictEqual([a.source, b.source], ['intro', 'pity']);
  assert.strictEqual(until(old, 200, { rand: () => 0 }), null, 'les deux types attendent déjà : aucune porte inutile');
  assert.ok(!rows(old).some(d => d.room === 'depths'), 'sans Digling ni mode ouvert, jamais l\'arène');
  clear(old, a.id); assert.strictEqual(until(old, 1, { rand: () => 0 }).n, 1, 'une place libérée'); assert.strictEqual(rows(old)[2].room, a.room);
});

test('Auto-Dig, sauvegarde rejouée, bloc non validé et vérification anti-bot : jamais de porte ni de bloc compté', () => {
  const u = newUser(); mine(u, 1);
  for (let i = 0; i < 40; i++) assert.strictEqual(mine(u, 1, { auto: true, rand: () => 0 }), null);
  assert.strictEqual(c().prepare('SELECT blocks FROM buried_cursors WHERE user_id = ?').get(u).blocks, 1);
  mine(u, 3); const st = { handFinalByType: { terre: hand.get(u) } };
  for (let i = 0; i < 40; i++) rooms.onSave(u, { seasonStats: st, rand: () => 0 });
  assert.strictEqual(c().prepare('SELECT blocks FROM buried_cursors WHERE user_id = ?').get(u).blocks, 4, 'même sauvegarde : rien de plus');
  assert.strictEqual(rooms.onSave(u, {}), null);
  const hold = creatures.antibotHold; creatures.antibotHold = () => ({}); try { for (let i = 0; i < 30; i++) assert.strictEqual(mine(u, 1, { rand: () => 0 }), null); } finally { creatures.antibotHold = hold; }
  assert.strictEqual(rows(u).length, 0);
});

test('plafond du jour (Bruxelles) et cadence : la répétition donne environ une porte pour 78 blocs, jamais plus de 3 par jour', () => {
  const u = newUser(); let n = 0, doors = 0, x = 42; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let day = 0; day < 40; day++) {
    clock = NOON + day * DAY; let today = 0;
    for (let i = 0; i < 100; i++) { n++; const f = mine(u, 1, { rand }); if (f) { doors++; today++; clear(u, f.id); } }
    assert.ok(today <= 3, `${today} portes`);
  }
  assert.ok(n / doors > 60 && n / doors < 100, `${(n / doors).toFixed(1)} blocs par porte`);
  const v = newUser(); let found = 0;
  for (let i = 0; i < 40; i++) { const f = mine(v, 1, { rand: () => 0 }); if (f) { found++; clear(v, f.id); } }
  assert.strictEqual(found, 3); clock += DAY; assert.ok(mine(v, 1, { rand: () => 0 }), 'le lendemain');
});

test('découverte : aucune autre donnée ne change (sauvegarde, classement, stock, œufs, missions)', () => {
  const u = newUser(); mine(u, 9);
  c().prepare('UPDATE season_rankings SET max_depth = max_depth + 11, manual_blocks = manual_blocks + 11, effective_manual_blocks = effective_manual_blocks + 11 WHERE user_id = ?').run(u); hand.set(u, 20);
  const mineOnly = n => /^buried_/.test(n) || n === 'user_events', before = fingerprint(mineOnly);
  const f = rooms.onSave(u, { seasonStats: { handFinalByType: { terre: 20 } } }); assert.ok(f);
  assert.deepStrictEqual(Object.keys(f).sort(), ['depth', 'id'], 'le type de salle n\'est pas révélé');
  clear(u, f.id); assert.deepStrictEqual(fingerprint(mineOnly), before);
});

test('dégager : persistant, renvoi sans double compte, rythme humain, propriétaire seulement ; le type apparaît à l\'ouverture', () => {
  const u = newUser(), other = newUser(), f = until(u, 20); clock += 1000;
  const card = () => rooms.view(u).doors[0];
  assert.deepStrictEqual(card(), { id: f.id, depth: f.depth, need: 6, hits: 0, isNew: true });
  err(() => rooms.dig(other, { id: f.id, from: 0, to: 1 }), 'not_found'); err(() => rooms.dig(u, { id: f.id, from: 0, to: 6 }), 'too_fast');
  for (const b of [{ from: 0, to: 0 }, { from: 0, to: 7 }, { from: 0.5, to: 1 }, { from: -1, to: 1 }, {}]) err(() => rooms.dig(u, { id: f.id, ...b }), 'bad_hits');
  rooms.dig(u, { id: f.id, from: 0, to: 2 }); assert.strictEqual(rooms.dig(u, { id: f.id, from: 0, to: 2 }).duplicate, true); assert.strictEqual(card().hits, 2); assert.strictEqual(card().isNew, false);
  err(() => rooms.dig(u, { id: f.id, from: 2, to: 3 }), 'too_fast'); err(() => rooms.dig(u, { id: f.id, from: 3, to: 4 }), 'stale');
  err(() => rooms.enter(u, { room: rows(u)[0].room }), 'not_found');
  clock += DAY; const o = clear(u, f.id, 2); assert.ok(o.room && o.mode); assert.strictEqual(rooms.dig(u, { id: f.id, from: 4, to: 6 }).duplicate, true);
  assert.deepStrictEqual(rooms.view(u).doors, []); assert.deepStrictEqual(rooms.view(u).rooms, [{ room: o.room, mode: o.mode }]);
  rooms.updateSettings({ taps: 3 }); assert.strictEqual(rows(u)[0].need, 6, 'figé à la découverte'); rooms.updateSettings({ taps: 6 });
});

test('entrer : l\'épreuve existante, même progression et même récompense unique par la porte ou en accès direct', () => {
  const u = newUser(); rooms.updateSettings({ rooms: { veins: false } });
  const f = until(u, 20), o = clear(u, f.id); assert.strictEqual(o.room, 'echoes');
  assert.deepStrictEqual(rooms.enter(u, { room: 'echoes' }), { room: 'echoes', mode: 'tower' });
  assert.ok(challenges.MODES.some(m => m.id === 'tower')); assert.strictEqual(tower.summary(u).done, 0, 'ouvrir une porte ne donne rien');
  const taps = []; for (let i = 0, t = 200; i < Core.STAGES[0].target; i++, t += 170 + (i * 37) % 61) taps.push(t);
  const play = () => { const a = tower.start(u, { slot: 'e1', requestId: rid() }).started; clock += Core.COUNTDOWN_MS + a.seconds * 1000; return tower.submit(u, { id: a.id, taps }).ended; };
  assert.strictEqual(play().first, true); const had = JSON.stringify(monuments.stockOf('real', u));
  clock += 5000; rooms.enter(u, { room: 'echoes' }); const b = play(); assert.strictEqual(b.first, false); assert.deepStrictEqual(b.reward, []); assert.strictEqual(JSON.stringify(monuments.stockOf('real', u)), had);
  assert.strictEqual(rooms.adminView().rooms.find(r => r.id === 'echoes').visits, 2);
  rooms.updateSettings({ rooms: { veins: true } });
});

test('modes : fermé ou en panne → ni porte ni salle, minage intact ; arène seulement avec un Digling, après les autres', () => {
  const u = newUser(); previews.updateSettings('filons', { mode: 'off' }); previews.updateSettings('tower', { mode: 'off' });
  assert.strictEqual(until(u, 60, { rand: () => 0 }), null, 'aucune salle accessible'); assert.strictEqual(c().prepare('SELECT since FROM buried_cursors WHERE user_id = ?').get(u).since, 0, 'le compteur attend');
  for (const k of ['filons', 'tower']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 249' });
  const mode = challenges.MODES.find(m => m.id === 'survival'), was = [mode.open, survival.summary], room = rooms.ROOMS.find(r => r.id === 'depths');
  let digling = false; mode.open = () => true; const ready = room.ready; room.ready = () => digling;
  try {
    assert.deepStrictEqual(rooms.candidates(u).map(r => r.id), ['veins', 'echoes']);
    for (let i = 0; i < 2; i++) { clock += DAY; clear(u, until(u, 160, { rand: () => 0 }).id); }
    assert.strictEqual(rooms.view(u).needDigling, true); assert.deepStrictEqual(rooms.candidates(u).map(r => r.id), ['veins', 'echoes']);
    digling = true; assert.strictEqual(rooms.view(u).needDigling, false); assert.deepStrictEqual(rooms.candidates(u).map(r => r.id), ['depths'], 'le type jamais vu d\'abord');
    const f = mine(u, 1, { rand: () => 0 }); assert.strictEqual(clear(u, f.id).room, 'depths');
    mode.open = () => { throw new Error('panne'); }; assert.deepStrictEqual(rooms.view(u).rooms.map(r => r.room), ['veins', 'echoes']); err(() => rooms.enter(u, { room: 'depths' }), 'closed'); clock += DAY; assert.ok(mine(u, 1, { rand: () => 0 }));
  } finally { [mode.open] = was; room.ready = ready; }
  previews.updateSettings('buried_rooms', { mode: 'off' }); assert.strictEqual(rooms.view(u), null); assert.ok(challenges.available(u).length >= 2, 'accès direct conservé');
  previews.updateSettings('buried_rooms', { mode: 'public', go: 'GO', note: 'test 249' }); assert.strictEqual(rooms.view(u).rooms.length, 2, 'rien de perdu');
});

test('réglages : bornes, version, vue du panel', () => {
  for (const bad of [{ odds: 1 }, { pity: 1.5 }, { taps: 2 }, { taps: 11 }, { dailyMax: -1 }, { introMin: 30, introMax: 20 }, { rooms: { nope: true } }, { rooms: { veins: 1 } }]) err(() => rooms.updateSettings(bad), 'bad_setting');
  const v = rooms.settings().version; assert.strictEqual(rooms.updateSettings({ odds: 120 }).changed, true); assert.strictEqual(rooms.updateSettings({ odds: 120 }).changed, false); assert.strictEqual(rooms.settings().version, v + 1); rooms.updateSettings({ odds: 100 });
  const a = rooms.adminView(); assert.strictEqual(a.feature, 'public'); assert.strictEqual(a.rooms.length, 4); assert.ok(a.recent.length && a.sources.length);
});

test('essai : parcours complet, renvoi, remise à zéro ; aucune donnée réelle, compte standard et lody', () => {
  for (const name of ['r249_std', 'lody']) {
    const u = newUser(name), before = fingerprint(), run = (k, b = {}) => T.trial.run(k, u, { ...b, requestId: rid() });
    err(() => run('dig', { from: 0, to: 1 }), 'stale'); for (let i = 0; i < T.BLOCKS; i++) run('mine'); err(() => run('mine'), 'stale');
    err(() => run('enter'), 'stale'); run('dig', { from: 0, to: 2 }); run('dig', { from: 0, to: 2 }); assert.strictEqual(T.view(u).door.hits, 2); assert.strictEqual(T.view(u).door.room, undefined);
    run('dig', { from: 2, to: 5 }); run('dig', { from: 5, to: 6 }); assert.strictEqual(T.view(u).door.room, 'echoes'); run('enter'); assert.strictEqual(T.view(u).visited, true);
    run('reset'); assert.strictEqual(T.view(u).door, null); assert.deepStrictEqual(fingerprint(), before);
  }
});

test('langues : mêmes clés et mêmes variables en FR, EN, NL, ES, IT ; images présentes ; aucun mot de développement', () => {
  const keys = Object.keys(UI._txt.fr).sort();
  for (const [l, t] of Object.entries(UI._txt)) {
    assert.deepStrictEqual(Object.keys(t).sort(), keys, l);
    for (const k of keys) { assert.deepStrictEqual((t[k].match(/\{\w+\}/g) || []).sort(), (UI._txt.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); assert.ok(!/\bb[êe]ta\b|pilote|—/i.test(t[k]), `${l}.${k}`); }
    for (const r of rooms.ROOMS) assert.ok(t[`n_${r.id}`] && t[`g_${r.id}`], `${l} ${r.id}`);
  }
  for (const h of [0, 3, 6]) assert.ok(fs.existsSync(path.join(PUB, UI._test.doorImg({ hits: h, need: 6 }))));
});

test('navigateur : coups affichés tout de suite, envoyés dans l\'ordre, renvoyés après une coupure', async () => {
  let server = 0, down = true, t = 0, ended = null; const perf = performance.now; performance.now = () => t;
  try {
    const dg = UI._test.digger(async b => { if (down) return null; assert.strictEqual(b.from, server); assert.ok(b.to - b.from <= 3); server = b.to; return { ok: true, status: 200, data: { result: { door: { hits: server } } } }; }, d => { ended = d; });
    dg.set({ id: 'x', need: 6, hits: 0 }); assert.strictEqual(dg.tap(), true); assert.strictEqual(dg.tap(), false, 'double contact');
    for (let i = 0; i < 4; i++) { t += 120; dg.tap(); await null; } assert.strictEqual(dg.door.hits, 5); assert.strictEqual(server, 0);
    down = false; t += 120; dg.tap(); await new Promise(r => setTimeout(r, 30)); assert.strictEqual(server, 6); assert.ok(ended); assert.strictEqual(dg.tap(), false);
  } finally { performance.now = perf; }
});
