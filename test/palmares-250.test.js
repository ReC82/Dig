/**
 * #250 — Palmarès par activité : score officiel identique avant / après, matériaux comptés à la main seulement et une seule fois, espèces distinctes, épreuves sans rejeu
 * ni essai, périodes et dates de départ, égalités, comptes écartés, visibilité, pagination, réglages, ouverture unique, textes des cinq langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-13T11:00:00Z') });   // #234 : mercredi, en cours de saison
process.env.DB_FILE = path.join(makeTmpDir('dig-palmares-250-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), P = require('../server/palmares'), H = require('../server/harvest');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const c = () => db.getDb(), NOW = Date.now(), DAY = 86_400_000;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let seq = 0, season;
const user = () => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`p250_${++seq}`, 'x').lastInsertRowid);
const hand = {};
/** `valid` blocs validés par le serveur, `manual` blocs manuels validés, `claim` blocs déclarés à la main par le navigateur. */
function mine(u, id, valid, { claim = valid, manual = claim } = {}) {
  const s = hand[u] ??= {}; s[id] = (s[id] ?? 0) + claim;
  const add = (k, v) => c().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value').run(u, k, v);
  add(`blocks:${id}`, valid); add('manual_blocks', manual);
  return H.processSave(u, { seasonId: db.getActiveSeason().id, manualByType: { ...s } });
}
const start = u => H.processSave(u, { seasonId: db.getActiveSeason().id, manualByType: {} });
const table = (key, q = {}, u = null) => { P.clearCache(); return P.table(u, key, q); };
const top = (key, q, u) => table(key, q, u).rows.map(r => [r.userId, r.value]);
const OFFICIAL = ['season_rankings', 'season_standings', 'season_snapshots', 'leagues', 'reward_point_ledger', 'reward_point_wallets', 'inventory_stock', 'inventory_ledger'];
const dump = () => { const have = new Set(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(x => x.name)); return JSON.stringify(OFFICIAL.filter(t => have.has(t)).map(t => [t, c().prepare(`SELECT * FROM ${t}`).all()])); };

test.before(() => {
  db.initDb();
  for (const m of ['blockCatalog', 'badges', 'previews', 'monuments', 'gemLedger', 'smelting', 'village', 'creatures', 'creatureExplore', 'crops', 'filons', 'galleries', 'survival', 'tower', 'weeklyTrophies', 'playerAdmin', 'earlyAccess', 'harvest', 'palmares']) require(`../server/${m}`).init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  c().prepare("UPDATE seasons SET status = 'closed'").run();
  season = Number(c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Saison 2-2027', '2027-01-11 00:00:00', '2027-01-17 23:59:59', 'active')").run().lastInsertRowid);
  for (const k of ['inventory', 'creatures', 'crops', 'filons', 'galleries', 'survival', 'tower']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 250' });
});

test('ouverture : une seule fois, un OFF du panel est respecté, vue fermée sans le drapeau', () => {
  const u = user();
  assert.strictEqual(P.open(u), false); err(() => P.overview(u), 'preview_off'); err(() => P.table(u, 'ore'), 'preview_off');
  assert.strictEqual(P.applyOpening().done.palmares, 'public'); assert.strictEqual(P.applyOpening(), null);
  previews.updateSettings('palmares', { mode: 'off' }); assert.strictEqual(P.applyOpening(), null); assert.strictEqual(P.open(u), false);
  previews.updateSettings('palmares', { mode: 'public', go: 'GO', note: 'test 250' });
  assert.ok(P.open(u) && P.open(null), 'invité : lecture, comme le classement officiel');
  assert.strictEqual(P.overview(null).hidden, null); assert.strictEqual(P.overview(u).hidden, false);
});

test('matériaux : à la main seulement, une fois par bloc, bornés par le serveur ; ni achat, ni don, ni Auto-Dig', () => {
  const a = user(), b = user(), mon = require('../server/monuments');
  start(a); start(b);
  mine(a, 'pierre', 10); mine(b, 'pierre', 4); mine(b, 'charbon', 3);
  assert.deepStrictEqual(top('ore', { item: 'pierre' }), [[a, 10], [b, 4]]); assert.deepStrictEqual(top('ore', { item: 'charbon' }), [[b, 3]]);
  H.processSave(a, { seasonId: season, manualByType: { ...hand[a] } }); assert.deepStrictEqual(top('ore', { item: 'pierre' })[0], [a, 10], 'même sauvegarde renvoyée');
  mine(a, 'pierre', 50, { claim: 0, manual: 0 }); assert.strictEqual(top('ore')[0][1], 10, 'Auto-Dig : blocs validés mais non déclarés à la main');
  for (const kind of ['buy', 'exploration', 'mined_chest', 'rune', 'autodig_offline']) mon.adjustStock('real', a, 'pierre', 500, { kind }); H.processSave(a, { seasonId: season, manualByType: { ...hand[a] } });
  assert.strictEqual(top('ore')[0][1], 10, 'stock acheté, reçu ou transformé : jamais compté');
  mine(b, 'charbon', 1, { claim: 900, manual: 1 }); assert.deepStrictEqual(top('ore', { item: 'charbon' }), [[b, 4]], 'déclaration gonflée : bornée aux blocs validés');
  assert.deepStrictEqual(P.overview(a).measures[0].items, ['pierre', 'charbon'], 'aucun minerai sans résultat');
  err(() => table('ore', { item: 'diamant' }), 'bad_item');
});

test('saison suivante : la saison repart à zéro, le cumul reste, la date de départ est donnée', () => {
  const u = user(); start(u); mine(u, 'granite', 7);
  const o = P.overview(u).measures[0]; assert.strictEqual(o.since, NOW); assert.deepStrictEqual(o.periods, ['season', 'all']);
  c().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(season);
  const next = Number(c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Saison 3-2027', '2027-01-13 00:00:00', '2027-01-24 23:59:59', 'active')").run().lastInsertRowid);
  assert.deepStrictEqual(top('ore', { item: 'granite' }), []); assert.deepStrictEqual(top('ore', { item: 'granite', period: 'all' }), [[u, 7]]);
  hand[u] = {}; mine(u, 'granite', 2);
  assert.deepStrictEqual(top('ore', { item: 'granite' }), [[u, 2]]); assert.deepStrictEqual(top('ore', { item: 'granite', period: 'all' }), [[u, 9]]);
  c().prepare('DELETE FROM palmares_ore WHERE season_id = ?').run(next); c().prepare('DELETE FROM seasons WHERE id = ?').run(next); c().prepare("UPDATE seasons SET status = 'active' WHERE id = ?").run(season);
});

test('profondeur : record validé, joueurs classés, jamais une saison d\'avant la validation serveur', () => {
  const [a, b, x] = [user(), user(), user()];
  const old = Number(c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Saison 41-2026', '2026-10-05 00:00:00', '2026-10-11 23:59:59', 'closed')").run().lastInsertRowid);
  const last = Number(c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Saison 1-2027', '2027-01-04 00:00:00', '2027-01-10 23:59:59', 'closed')").run().lastInsertRowid);
  const put = (s, u, depth, manual, at) => c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active, max_depth_reached_at) VALUES (?, ?, ?, ?, ?, 1, ?)').run(s, u, depth, manual, manual, at);
  put(old, a, 9000, 5, null); put(last, a, 300, 5, '2027-01-05 10:00:00.000'); put(season, a, 120, 5, '2027-01-12 10:00:00.000'); put(season, b, 120, 90, '2027-01-12 09:00:00.000'); put(season, x, 700, 0, '2027-01-12 09:00:00.000');
  assert.deepStrictEqual(top('depth'), [[b, 120], [a, 120]], 'égalité : premier arrivé ; Auto-Dig seul : non classé'); assert.deepStrictEqual(top('depth', { period: 'all' }), [[a, 300], [b, 120]]);
  assert.strictEqual(P.overview(a).measures.find(m => m.key === 'depth').since, Date.parse('2026-10-30T15:45:00Z'));
  // Le classement officiel ne suit ni la profondeur ni le palmarès
  assert.deepStrictEqual(db.getSeasonLeaderboard(season).map(r => r.user_id), [b, a]);
});

test('Diglings : espèces distinctes écloses, sans double, essai, œuf offert par l\'administration ni nom révélé', () => {
  const u = user(), o = user(); let n = 0;
  const hatch = (owner, species, { test: t = 0, channel = 'mining', scope = 'real', synth = 0, at = '2027-01-12 10:00:00' } = {}) => {
    const id = `250-${++n}`; c().prepare('INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, test) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(`e${id}`, scope, synth, 'ed250', species, n, channel, owner, owner, 'hatched', t);
    c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, hatched_at, test) VALUES (?, ?, ?, ?, 'ed250', ?, ?, ?, ?, 'm', 'commun', 'a', '{}', '[]', 1, 1, ?, ?)").run(`c${id}`, scope, synth, `e${id}`, species, n, owner, owner, at, t);
  };
  hatch(u, 'esp_a', { at: '2027-01-02 10:00:00' }); hatch(u, 'esp_a'); hatch(u, 'esp_b'); hatch(u, 'esp_c', { test: 1 }); hatch(u, 'esp_d', { channel: 'admin' }); hatch(u, 'esp_e', { scope: 'sandbox', synth: 1 }); hatch(o, 'esp_a');
  assert.deepStrictEqual(top('species'), [[u, 2], [o, 1]]); assert.deepStrictEqual(top('species', { period: 'season' }), [[o, 1], [u, 1]].sort((x, y) => x[0] - y[0]), 'espèce déjà connue avant la saison : pas une nouvelle');
  assert.doesNotMatch(JSON.stringify([P.overview(o), P.table(o, 'species')]), /esp_|ed250|uuid|hatched|"at_ms"|email/);
});

test('voyages, énigmes, Tour, Survie, récoltes, collections : terminés pour de vrai, une fois chacun', () => {
  const u = user(), v = user(), t = NOW - DAY, old = NOW - 20 * DAY, q = (s, ...a) => c().prepare(s).run(...a);
  const ex = (id, st, test, at) => q("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, status, started_ms, ends_ms, stamina_cost, loot, params, claimed_ms) VALUES (?, ?, ?, ?, 'z', ?, 1, 2, 1, '{}', '{}', ?)", id, u, id, test, st, at);
  ex('a', 'claimed', 0, t); ex('b', 'claimed', 0, old); ex('c', 'claimed', 1, t); ex('d', 'away', 0, null); ex('e', 'cancelled', 0, null);
  assert.deepStrictEqual(top('expeditions'), [[u, 1]]); assert.deepStrictEqual(top('expeditions', { period: 'all' }), [[u, 2]]);
  const solve = (tb, slot, at, replays = 0) => q(`INSERT INTO ${tb} (user_id, slot, version, reward, request_id, first_ms, replays) VALUES (?, ?, 1, '{}', ?, ?, ?)`, u, slot, `${tb}${slot}`, at, replays);
  solve('filon_solves', 'n1', t, 25); solve('filon_solves', 'j-2027-01-12', t); solve('gallery_solves', 'n1', old);
  assert.deepStrictEqual(top('puzzles'), [[u, 2]], 'rejouer 25 fois ne compte pas'); assert.deepStrictEqual(top('puzzles', { period: 'all' }), [[u, 3]]);
  for (const [who, slot, at] of [[u, 'e1', old], [u, 'e2', t], [v, 'e1', old], [v, 'e2', t - 5], [u, 'j-2027-01-12', t]]) q("INSERT INTO tower_clears (user_id, slot, attempt_id, reward, first_ms) VALUES (?, ?, 'x', '{}', ?)", who, slot, at);
  assert.deepStrictEqual(top('tower'), [[v, 2], [u, 2]], 'même étage : premier arrivé'); err(() => table('tower', { period: 'season' }), 'bad_period');
  const run = (who, id, st, waves, at) => q("INSERT INTO survival_runs (uuid, user_id, creature_uuid, request_id, status, waves, state, params, stamina_cost, started_ms, ended_ms) VALUES (?, ?, 'c', ?, ?, ?, '{}', '{}', 1, 1, ?)", id, who, id, st, waves, at);
  run(u, 'r1', 'lost', 4, t); run(u, 'r2', 'left', 6, old); run(u, 'r3', 'cancelled', 30, t); run(u, 'r4', 'active', 40, null); run(v, 'r5', 'capped', 5, t); run(v, 'r6', 'lost', 0, t);
  assert.deepStrictEqual(top('survival'), [[v, 5], [u, 4]]); assert.deepStrictEqual(top('survival', { period: 'all' }), [[u, 6], [v, 5]], 'meilleure épreuve, jamais une somme');
  const crop = (scope, end, x, at) => q("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms, ended_ms, ended) VALUES (?, ?, ?, 1, 'ble', 'g', 'ble', 3, 1, 0, 1, 1, ?, ?)", scope, u, x, at, end);
  crop('real', 'harvest', 1, t); crop('real', 'harvest', 1, t); crop('real', 'uproot', 2, t); crop('sandbox', 'harvest', 3, t); crop('real', null, 4, null);
  assert.deepStrictEqual(top('harvests'), [[u, 2]]);
  q("INSERT INTO weekly_trophies (user_id, series_id, trophy, effect, version, items, earned_at) VALUES (?, 's1', '{}', '{}', '1', '[]', '2027-01-10T14:04:04Z')", u);
  assert.deepStrictEqual(top('collections'), [[u, 1]]);
});

test('propre résultat, visibilité, comptes écartés, pages : dans l\'ordre et sans trou', () => {
  const us = Array.from({ length: 125 }, user), add = (u, n, at) => c().prepare("INSERT INTO palmares_ore (user_id, season_id, item, blocks, at_ms) VALUES (?, ?, 'argile', ?, ?)").run(u, season, n, at);
  us.forEach((u, i) => add(u, 1000 - i, NOW));
  const q = { item: 'argile' }, me = us[60], first = table('ore', q, me);
  assert.strictEqual(first.rows.length, 10); assert.strictEqual(first.total, 125); assert.deepStrictEqual(first.me, { value: 940, rank: 61 }); assert.strictEqual(table('ore', q).me, null);
  const all = [...first.rows]; while (all.length < first.total) all.push(...table('ore', { ...q, offset: all.length, limit: 50 }).rows);
  assert.deepStrictEqual(all.map(r => r.userId), us); assert.deepStrictEqual(all.map(r => r.rank), us.map((_, i) => i + 1)); assert.deepStrictEqual(Object.keys(all[0]).filter(k => k !== 'pioneer').sort(), ['rank', 'userId', 'username', 'value']);
  for (const bad of [{ offset: -1 }, { limit: 51 }, { limit: 'x' }]) err(() => table('ore', { ...q, ...bad }), 'bad_page'); err(() => table('nope'), 'closed');
  P.setHidden(us[0], true); assert.strictEqual(top('ore', q)[0][0], us[1]); assert.deepStrictEqual(table('ore', q, us[0]).me, { value: 1000, rank: null }, 'garde ses propres chiffres'); assert.strictEqual(P.overview(us[0]).hidden, true); err(() => P.setHidden(us[0], 1), 'bad_hidden');
  P.setHidden(us[0], false); assert.strictEqual(top('ore', q)[0][0], us[0]);
  c().prepare("INSERT INTO qa_accounts (user_id, identity) VALUES (?, 'x')").run(us[0]); c().prepare('INSERT INTO test_accounts (user_id) VALUES (?)').run(us[1]);
  assert.strictEqual(top('ore', q)[0][0], us[2]); assert.strictEqual(P.table(us[0], 'ore', q).me.rank, null);
  // Un calcul par tableau et par demi-minute
  const at = P.table(null, 'ore', q).at; add(user(), 5000, NOW); assert.strictEqual(P.table(null, 'ore', q).rows[0].userId, us[2]); assert.strictEqual(P.table(null, 'ore', q).at, at);
  P._setNow(() => NOW + 30_000); assert.strictEqual(P.table(null, 'ore', q).rows[0].value, 5000); P._setNow(null);
});

test('panel : une mesure fermée disparaît, activité fermée non proposée, contrôle du calcul et journal', () => {
  const u = user(), keys = () => P.overview(u).measures.map(m => m.key);
  assert.deepStrictEqual(keys(), P.MEASURES.map(m => m.key));
  assert.deepStrictEqual(P.updateSettings({ off: ['tower'] }, { actor: 'test' }), { changed: true }); assert.deepStrictEqual(P.updateSettings({ off: ['tower'] }), { changed: false });
  assert.ok(!keys().includes('tower')); err(() => table('tower'), 'closed'); err(() => P.updateSettings({ off: ['x'] }), 'bad_measure'); P.updateSettings({ off: [] });
  previews.updateSettings('survival', { mode: 'off' }); assert.ok(!keys().includes('survival')); previews.updateSettings('survival', { mode: 'public', go: 'GO', note: 'test 250' });
  const a = P.adminView(); assert.ok(a.measures.every(m => m.source && !m.error)); assert.strictEqual(a.log.length, 2);
  c().prepare("DELETE FROM palmares_ore WHERE item = 'argile'").run(); let v = P.verify(); assert.ok(v.checks >= 15); assert.deepStrictEqual([v.failed, v.over], [[], []]);
  c().prepare("INSERT INTO palmares_ore (user_id, season_id, item, blocks, at_ms) VALUES (?, ?, 'pierre', 3, 1)").run(u, season); v = P.verify(); assert.deepStrictEqual(v.over, [{ user_id: u, item: 'pierre', counted: 3, validated: 0 }]);
});

test('saison officielle : aucune table officielle, monnaie ni stock ne change en consultant ou en réglant les palmarès', () => {
  const u = user(), before = dump(), rank = JSON.stringify(db.getSeasonLeaderboard(season));
  for (const m of P.overview(u).measures) for (const period of m.periods) table(m.key, { period }, u);
  P.setHidden(u, true); P.updateSettings({ off: ['ore'] }); P.verify(); P.adminView(); P.updateSettings({ off: [] });
  assert.strictEqual(dump(), before); assert.strictEqual(JSON.stringify(db.getSeasonLeaderboard(season)), rank);
  const src = read('server/palmares.js'); assert.doesNotMatch(src, /(INSERT INTO|UPDATE|DELETE FROM)\s+(?!palmares_|admin_config_decisions|OR |SET )[a-z_]+\s/i, 'n\'écrit que ses propres tables');
  for (const f of ['standings', 'rewardPoints', 'seasonEnd', 'contest', 'seasonMail']) assert.doesNotMatch(read(`server/${f}.js`), /palmares/);
  // Une panne du palmarès n'empêche jamais la récolte
  start(u); c().exec('ALTER TABLE palmares_ore RENAME TO palmares_ore_x'); const e = console.error; console.error = () => {}; try { assert.ok(mine(u, 'pierre', 2)); } finally { console.error = e; c().exec('ALTER TABLE palmares_ore_x RENAME TO palmares_ore'); }
});

test('écran : textes complets dans les cinq langues, vue officielle par défaut, retour, aucun bouton d\'essai', () => {
  const C = require('../public/js/palmares.js'), T = C._txt, base = Object.keys(T.fr).sort();
  assert.deepStrictEqual(Object.keys(T).sort(), ['en', 'es', 'fr', 'it', 'nl']);
  const vars = s => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const l of Object.keys(T)) { assert.deepStrictEqual(Object.keys(T[l]).sort(), base, l); for (const k of base) assert.strictEqual(vars(T[l][k]), vars(T.fr[k]), `${l}.${k}`); assert.doesNotMatch(Object.values(T[l]).join(' '), /b[êe]ta|\btest\b|pilote/i); }
  for (const m of P.MEASURES) { for (const p of ['m_', 'h_', 'u_']) assert.ok(T.fr[p + m.key], p + m.key); assert.ok(C._cats[m.cat] && T.fr[`c_${m.cat}`]); assert.ok(m.periods.length && m.periods.every(p => ['season', 'all'].includes(p))); }
  const M = read('public/js/main.js');
  assert.match(M, /let _seasView = 'official'/); assert.match(M, /function _leaveSeason\(\) \{\s*_seasView = 'official'/); assert.match(M, /_seasView !== 'official'\) add\(1, 'season-view', _seasonUp\)/);
  assert.match(read('public/js/discover.js'), /'season:palmares'/); assert.match(read('server/discovery.js'), /key: 'palmares'/);
});
