/**
 * #166 / #139 (décision du propriétaire du 26/12/2026) — TEST GRATUIT des potions de Rage, ouvert à tous et isolé :
 * base ENTIÈRE comparée avant / après un essai complet (compte standard et lody, avec de vraies potions, une jauge et une sauvegarde),
 * potions réelles fermées et conservées, mêmes accès pour tous, règles de la mine d'essai, décision appliquée une fois, routes et client.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-rage-test-166-'), 'unit.sqlite');
const db       = require('../server/db');
const previews = require('../server/previews');
const rage     = require('../server/rage');
const trial    = require('../server/ragePotionTest');
const audit    = require('../scripts/beta-flags-audit');

const c = () => db.getDb();
const T = 1_800_000_000_000, GO = { mode: 'public', go: 'GO', note: 'test #166' };
let n = 0, lody, player;
const rid = () => `req-${String(++n).padStart(8, '0')}`;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const newUser = name => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
/** Empreinte de chaque table, sauf la ligne d'état du bac à sable. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    if (name === 'preview_sandbox_state') continue;
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); previews.init(); require('../server/pvpDuels').init(); require('../server/bombs').init(); require('../server/blockCatalog').init(); rage.init();
  require('../server/seasons').checkAndRotateSeason();
  lody = newUser('lody'); player = newUser('inscrit');
  previews.updateSettings('rage', GO);
  previews.updateSettings('rage_potions', { mode: 'private', privateAccounts: ['lody'], note: 'recette' });
  for (const u of [lody, player]) {
    c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, 600)').run(db.getActiveSeason().id, u);
    db.upsertUserSave(u, JSON.stringify({ coinsCents: 1000, walletV: 2, depth: 300, blockSeed: 987654321, blockSeq: 400,
      block: { name: 'block.diamant', hp: 500, maxHp: 900, reward: 10, depth: 300, seq: 400 }, stats: { rageHits: 0, minedByType: {} } }));
    rage.adminGrant({ username: db.getUserById(u).username, fillGauge: true });
  }
  assert.strictEqual(rage.grantMilestones(lody).length, 3, 'lody a gagné ses trois potions');
});

test('décision : essai ouvert à tous une seule fois, OFF du panel respecté ensuite', () => {
  assert.deepStrictEqual(rage.applyPotionTest().done, { rage_potions: 'test' });
  assert.strictEqual(rage.applyPotionTest(), null);
  assert.deepStrictEqual(previews.settings('rage_potions').privateIds, [lody], 'liste conservée (retour arrière)');
  previews.updateSettings('rage_potions', { mode: 'off' });
  assert.strictEqual(rage.applyPotionTest(), null);
  err(() => trial.view(player), 'preview_off');
  assert.strictEqual(rage.applyPotionTest({ ...rage.POTION_TEST, id: 'essai-off' }).done.rage_potions, 'inchangé (off)');
  previews.updateSettings('rage_potions', GO);
  assert.strictEqual(rage.applyPotionTest({ ...rage.POTION_TEST, id: 'essai-public' }).done.rage_potions, 'inchangé (public)');
  previews.updateSettings('rage_potions', { mode: 'test', note: 'test #166' });
});

test('accès : identique pour lody et un inscrit, jamais un invité ; Rage OFF ferme aussi l\'essai', () => {
  for (const u of [lody, player]) {
    const v = rage.playerView(u, { nowMs: T });
    assert.deepStrictEqual([v.potionsOpen, v.potionsTest, v.potions, v.milestones], [false, true, [], []]);
    assert.strictEqual(v.keptPotions, u === lody ? 3 : 0);
    err(() => rage.activate(u, { source: 'potion', item: 'rage_1', requestId: rid() }, { nowMs: T }), 'potions_off');
    assert.deepStrictEqual(rage.grantMilestones(u), [], 'aucun palier réel pendant l\'essai');
    assert.strictEqual(previews.playerMode('rage_potions', u), 'test');
  }
  for (const g of [0, null, undefined]) err(() => trial.view(g), 'preview_off');
  previews.updateSettings('rage', { mode: 'off' });
  err(() => trial.view(player), 'preview_off');
  previews.updateSettings('rage', GO);
});

test('isolation : un essai complet ne change AUCUNE autre table, pour un inscrit comme pour lody', () => {
  const before = fingerprint();
  for (const u of [lody, player]) {
    let now = T;
    trial.view(u, { nowMs: now });
    for (const [item, secs] of [['rage_1', 45], ['rage_2', 60], ['rage_3', 90]]) {
      const d = trial.drink(u, { item, requestId: rid() }, { nowMs: now });
      assert.strictEqual(d.active.endsMs - now, secs * 1000, item);
      for (let i = 0; i < 5; i++) {   // dont un coffre
        const seq = trial.hold(u, { seq: trial.view(u, { nowMs: now }).block.seq }, { nowMs: now }).block.seq;
        now += 3000;
        assert.strictEqual(trial.breakBlock(u, { seq, requestId: rid() }, { nowMs: now }).broke.seq, seq);
      }
      const b = trial.view(u, { nowMs: now }).block;
      trial.mine(u, { seq: b.seq, hits: Math.ceil(b.hp / trial.HIT_DAMAGE) }, { nowMs: now });
      now += 100_000;
    }
    assert.strictEqual(trial.refill(u, {}, { nowMs: now }).potions.every(p => p.owned === 1), true);
    assert.strictEqual(trial.view(u, { nowMs: now }).broken, 18);
    assert.strictEqual(rage.activeSession(u, now), null, 'aucune vraie Rage');
  }
  assert.deepStrictEqual(fingerprint(), before);
  assert.deepStrictEqual(rage.stockOf(lody), { rage_1: 1, rage_2: 1, rage_3: 1 });
  assert.strictEqual(rage.playerView(player, { nowMs: T }).gauge, 500, 'vraie jauge intacte');
});

test('règles : 3 s serveur, un bloc par maintien, expiration, pas de cumul, relances sans double effet', () => {
  const u = newUser('regles'), at = ms => ({ nowMs: T + ms }), k = rid();
  const s0 = trial.view(u, at(0)); assert.deepStrictEqual([s0.block.seq, s0.block.depth], [1, trial.START_DEPTH]);
  err(() => trial.hold(u, { seq: 1 }, at(0)), 'expired');
  trial.drink(u, { item: 'rage_1', requestId: k }, at(0));
  assert.strictEqual(trial.drink(u, { item: 'rage_1', requestId: k }, at(10)).potions[0].owned, 0, 'relance : une seule potion');
  err(() => trial.drink(u, { item: 'rage_2', requestId: rid() }, at(10)), 'already_active');
  err(() => trial.refill(u, {}, at(10)), 'already_active');
  assert.strictEqual(trial.view(u, at(10)).potions[1].owned, 1);
  err(() => trial.breakBlock(u, { seq: 1, requestId: rid() }, at(20)), 'no_hold');
  trial.hold(u, { seq: 1 }, at(1000));
  err(() => trial.breakBlock(u, { seq: 1, requestId: rid() }, at(3900)), 'hold_short');
  trial.holdCancel(u, {}, at(3950));
  err(() => trial.breakBlock(u, { seq: 1, requestId: rid() }, at(4100)), 'no_hold');
  trial.hold(u, { seq: 1 }, at(5000));
  const b = rid();
  assert.strictEqual(trial.breakBlock(u, { seq: 1, requestId: b }, at(8000)).broken, 1);
  assert.strictEqual(trial.breakBlock(u, { seq: 1, requestId: b }, at(8010)).broken, 1, 'rejeu');
  err(() => trial.breakBlock(u, { seq: 2, requestId: rid() }, at(12_000)), 'no_hold');
  err(() => trial.hold(u, { seq: 1 }, at(12_000)), 'block_mismatch');
  trial.hold(u, { seq: 2 }, at(43_000));
  err(() => trial.breakBlock(u, { seq: 2, requestId: rid() }, at(46_000)), 'expired');
  err(() => trial.drink(u, { item: 'rage_1', requestId: rid() }, at(46_000)), 'no_potion');
  const cur = trial.view(u, at(46_000)).block;
  for (const hits of [0, 1.5, 'x', undefined, Math.ceil(cur.hp / trial.HIT_DAMAGE) - 1]) err(() => trial.mine(u, { seq: cur.seq, hits }, at(46_000)), 'not_broken');
  err(() => trial.drink(u, { item: 'x', requestId: rid() }, at(0)), 'not_potion'); err(() => trial.drink(u, { item: 'rage_1' }, at(0)), 'bad_request_id');
});

test('blocs d\'essai : catalogue publié, un coffre tous les 4 blocs, jamais un bloc festif', () => {
  const u = newUser('blocs'), ids = new Map(require('../server/blockCatalog').getPublished().types.map(t => [t.id, t]));
  for (let i = 1; i <= 40; i++) {
    const b = trial.view(u, { nowMs: T }).block, t = ids.get(b.id);
    assert.ok(t && t.active && !t.festive && b.hp > 0, b.id); assert.strictEqual(b.chest, i % trial.CHEST_EVERY === 0, `bloc ${i}`);
    trial.mine(u, { seq: b.seq, hits: 1e6 }, { nowMs: T });
  }
});

test('bac à sable : réinitialisation du panel limitée au compte, durées suivies du barème', () => {
  assert.ok(previews.sandboxCounts('rage_potions', player).states === 1);
  previews.resetSandbox('rage_potions', player, { confirm: 'rage_potions' });
  assert.strictEqual(trial.view(player, { nowMs: T }).broken, 0); assert.strictEqual(trial.view(lody, { nowMs: T }).broken, 18);
  rage.updateSettings({ potion1Secs: 50 });
  assert.strictEqual(trial.view(player, { nowMs: T }).potions[0].secs, 50);
  rage.updateSettings({ potion1Secs: 45 });
});

test('routes : session exigée, essai jouable, quota séparé de la vraie Rage', async () => {
  const express = require('express'), app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.session = { userId: Number(req.headers['x-user']) || undefined }; next(); });
  let real = 0, tests = 0;
  require('../server/rageRoutes').register(app, { limit: { rage: (_q, _s, nx) => { real++; nx(); }, rageTest: (_q, _s, nx) => { tests++; nx(); } }, requireAdmin: (_q, s) => s.status(403).end(), actorOf: () => 'x',
    playSession: { isValidControllerId: () => true, mayWrite: () => false }, notControllerBody: () => ({}) });
  const srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  try {
    const call = async (p, body, user = player) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/rage/test${p}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(user ? { 'x-user': String(user) } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, data: await r.json() }; };
    assert.strictEqual((await call('', null, 0)).status, 401);
    assert.strictEqual((await call('')).data.mode, 'test');
    const d = await call('/drink', { item: 'rage_3', requestId: rid() });
    assert.ok(d.data.active, 'jouable même si un autre appareil tient la vraie partie');
    assert.strictEqual((await call('/hold', { seq: d.data.block.seq })).status, 200);
    assert.strictEqual((await call('/break', { seq: d.data.block.seq, requestId: rid() })).data.code, 'hold_short');
    assert.strictEqual((await call('/hold-cancel', {})).status, 200);
    assert.deepStrictEqual([real, tests > 5], [0, true]);
  } finally { srv.close(); }
});

test('client : 4 langues complètes, aucune lecture ni écriture de la vraie partie ; audit et changelog', () => {
  const Trial = require('../public/js/rageTest');
  assert.deepStrictEqual(Trial.LANGS, ['fr', 'en', 'nl', 'es']);
  for (const l of Trial.LANGS) assert.deepStrictEqual(Object.keys(Trial.TXT[l]), Trial.KEYS, l);
  const code = fs.readFileSync(path.join(ROOT, 'public/js/rageTest.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(code, /GameState|Save\.|Blocks\.current|Blocks\.hit|_syncToCloud|api\/me\//);
  const srv = fs.readFileSync(path.join(ROOT, 'server/ragePotionTest.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(srv, /getUserSave|stockOf|logUserEvent|\.prepare\(/);
  assert.ok(!audit.FOLLOWUPS['preview:rage_potions']);
  assert.strictEqual(audit.inventory(c()).find(r => r.id === 'preview:rage_potions').status, 'EN LIGNE — TEST GRATUIT (tous)');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  for (const f of ['js/rageTest.js', 'css/rage-test.css']) assert.ok(html.includes(f), f);
  const e = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-26-essai-potions-rage.json'), 'utf8'));
  assert.strictEqual(e.audience, 'registered');
});
