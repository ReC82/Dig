/**
 * #266 — courbe des PV et matériaux ×2 dans la vraie mine : bascule au reset du 04/01/2027 pour tous, jamais en cours de saison, retour arrière par saison,
 * deuxième matériau selon la profondeur du serveur, addition avec la Forge, runes, Auto-Dig hors ligne, page du joueur.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');
const at = iso => test.mock.timers.setTime(Date.parse(iso));
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-03T23:50:00Z') });   // #234 : jour fixe, dix minutes avant le reset
process.env.DB_FILE = path.join(makeTmpDir('dig-curve-266-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), catalog = require('../server/blockCatalog'), monuments = require('../server/monuments');
const R = require('../server/miningRules'), C = require('../server/miningCurve'), S = require('../server/seasons'), H = require('../server/harvest'), O = require('../server/autodigOffline');
const c = () => db.getDb(), src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const newUser = () => Number(c().prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(`c266_${++n}`).lastInsertRowid);
const stock = u => monuments.stockOf('real', u);
const depth = (u, d) => db.upsertDepthTracking(u, { ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0, last_gap: 0, updated_ms: Date.now(), ...db.getDepthTracking(u), season_id: db.getActiveSeason().id, accepted_depth: d });
/** Une sauvegarde : `blocks` nouveaux blocs validés par le serveur, à la profondeur retenue `d`. */
function save(u, d, blocks) {
  depth(u, d);
  for (const [id, k] of Object.entries(blocks)) c().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value').run(u, `blocks:${id}`, k);
  return monuments.processSave(u)?.credited;
}
const poll = () => S.buildCurrentSeasonResponse(null);

test.before(() => {
  db.initDb(); catalog.init(); previews.init(); monuments.init(); O.init(); require('../server/badges').init();
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test' });
});

test('bascule : rien avant le reset, tous ensemble à la nouvelle saison ; réglage refusé s\'il touche la saison en cours', () => {
  assert.strictEqual(db.getAdminConfig()[R.FROM], '2027-01-04');
  const before = poll(); assert.strictEqual(before.config.miningCurve, 0); assert.match(before.season.startAt, /^2026-12-28/);
  const u = newUser(); save(u, 900, {}); assert.deepStrictEqual(save(u, 920, { charbon: 5 }), { charbon: 5 }, 'ancienne saison : 1 par bloc, même à 900 m');
  assert.match(R.validateConfigValue(R.FROM, '2026-12-28').error, /saison en cours/);
  for (const bad of ['', '04/01/2027', '2027-02-30']) assert.ok(R.validateConfigValue(R.FROM, bad).error, bad);
  assert.strictEqual(R.validateConfigValue('league_mode', 'x'), null);
  at('2027-01-04T00:00:30Z');
  const after = poll(); assert.match(after.season.startAt, /^2027-01-04 00:00:00/); assert.strictEqual(after.config.miningCurve, 1); assert.strictEqual(poll().season.id, after.season.id);
  assert.match(R.validateConfigValue(R.FROM, 'jamais').error, /saison en cours/); assert.match(R.validateConfigValue(R.UNTIL, '2027-01-04').error, /saison en cours/);
});

test('matériaux : 2 par bloc dès 250 m, profondeur du serveur, une seule fois, matériaux de base seulement', () => {
  const u = newUser(); save(u, 100, {});
  assert.deepStrictEqual(save(u, 200, { pierre: 40, charbon: 10 }), { pierre: 40, charbon: 10 });
  assert.deepStrictEqual(save(u, 250, { pierre: 20 }), { pierre: 20 }, 'arrivé à 250 m, aucun bloc de 250 m encore cassé');
  assert.deepStrictEqual(save(u, 253, { pierre: 8 }), { pierre: 11 }, 'passage : 3 mètres sous 250 m, donc 3 blocs doublés au plus');
  assert.deepStrictEqual(save(u, 290, { pierre: 10, charbon: 5, gres: 4, granite: 3, minerai_fer: 2, diamant: 1, quartz: 2 }), { pierre: 20, charbon: 10, gres: 8, granite: 6, minerai_fer: 4, diamant: 1, quartz: 2 });
  assert.deepStrictEqual(save(u, 290, {}), {}, 'sauvegarde rejouée : rien');
  const l = c().prepare("SELECT SUM(delta) q FROM inventory_ledger WHERE user_id = ? AND kind = 'mined_deep'").get(u); assert.strictEqual(l.q, 27);
  assert.ok(save(u, 290, { charbon: 500 }).charbon <= 500 + 40, 'jamais plus de blocs doublés que de mètres sous 250 m');
  depth(u, 1); save(u, 1, {}); assert.deepStrictEqual(save(u, 260, { charbon: 4 }), { charbon: 8 }, 'partie remise à zéro : compte repris du début');
});

test('addition avec le Rendement : 2 + 0,3 par bloc à la main, sans multiplication', () => {
  H.registerSource('test266', () => [{ id: 'test266', item: 'pierre', cents: 30 }]);
  const u = newUser(), hand = k => { c().prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'manual_blocks', ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value").run(u, k); return H.processSave(u, { seasonId: db.getActiveSeason().id, manualByType: { pierre: k } }); };
  save(u, 300, {}); hand(0); save(u, 310, { pierre: 10 }); hand(10);
  assert.strictEqual(stock(u).pierre, 23); assert.strictEqual(H.restOf(u).pierre ?? 0, 0);
});

test('Auto-Dig hors ligne : même courbe et même récolte de base', () => {
  const base = { secs: 14_400, dps: 14, depth: 500, isMaterial: () => true }, rand = () => { let i = 0; return () => ((i++ * 0.618) % 1); };
  const old = O.estimate({ ...base, rand: rand() }), now = O.estimate({ ...base, rand: rand(), curve: C.of(1) });
  assert.ok(now.blocks > old.blocks, `${old.blocks} → ${now.blocks}`); assert.ok(now.total > now.blocks && old.total === old.blocks);
  const same = O.estimate({ ...base, depth: 90, rand: rand(), curve: C.of(1) }); assert.deepStrictEqual(same, O.estimate({ ...base, depth: 90, rand: rand() }));
});

test('page du joueur : bloc commencé conservé, courbe suivie par la sauvegarde, version inconnue = ancien calcul', () => {
  const ctx = { GameState: { upgrades: {}, relicBonuses: {}, blockSeed: 7, blockSeq: 3, seasonStats: { curve: 0 } }, console };
  vm.runInNewContext(`${src('public/js/miningCurve.js')}\n${src('public/js/blocks.js')}\nthis.B = Blocks;`, ctx);
  const b = ctx.B.spawn(700), snap = ctx.B.snapshot(); ctx.GameState.seasonStats.curve = 1;
  assert.strictEqual(ctx.B.resume(snap, 700), true); assert.strictEqual(ctx.B.current.maxHp, b.maxHp);
  assert.notStrictEqual(ctx.B.hpOf(500, 762), Math.ceil(500 * (1 + 761 * 0.12)));
  ctx.GameState.seasonStats.curve = 2; assert.strictEqual(ctx.B.hpOf(500, 762), Math.ceil(500 * (1 + 761 * 0.12)));
  const html = src('public/index.html'); assert.ok(html.indexOf('js/miningCurve.js') > 0 && html.indexOf('js/miningCurve.js') < html.indexOf('js/blocks.js'));
  assert.match(src('public/js/save.js'), /seasonStats\.curve\s+= ss\.curve === 1/); assert.match(src('public/js/main.js'), /seasonStats\.curve = curve/);
});

test('retour arrière : au reset suivant seulement', () => {
  assert.deepStrictEqual(R.validateConfigValue(R.UNTIL, '2027-01-11'), { value: '2027-01-11' });
  db.setAdminConfig(R.UNTIL, '2027-01-11'); assert.strictEqual(poll().config.miningCurve, 1);
  at('2027-01-11T00:00:30Z'); assert.strictEqual(poll().config.miningCurve, 0);
  const u = newUser(); save(u, 400, {}); assert.deepStrictEqual(save(u, 410, { pierre: 3 }), { pierre: 3 });
});
