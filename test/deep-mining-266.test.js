/**
 * #266 — minage profond : courbe proposée (moyenne conservée, écart resserré, continuité, Chance neutre), essai isolé (vraie mine : mining-curve-266.test.js)
 * « actuel / proposé » (tirage identique au jeu, résultats impossibles refusés, aucune table réelle écrite), langues.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path'), vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-mining-266-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), catalog = require('../server/blockCatalog'), blockHp = require('../server/blockHp');
const C = require('../server/miningCurve'), T = require('../server/miningTrial'), UI = require('../public/js/miningTrial');
const { poissonCI } = require('../tools/balance/deep-mining-266-audit');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
let clock = Date.parse('2026-12-30T12:00:00Z');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const run = (k, u, b = {}) => T.trial.run(k, u, { ...b, requestId: rid() });
const newUser = name => Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
const mean = (pool, f) => pool.reduce((s, e) => s + e.p * f(e.hpBase), 0);
function game() {
  const ctx = { GameState: { upgrades: { luck: 12 }, relicBonuses: {}, blockSeed: 1, blockSeq: 0 }, console };
  vm.runInNewContext(`${['miningCurve', 'blocks'].map(f => fs.readFileSync(path.join(__dirname, `../public/js/${f}.js`), 'utf8')).join('\n')};this.B=Blocks;`, ctx);
  const p = catalog.getPublished(); assert.ok(ctx.B.applyCatalog({ version: p.version, types: p.types }));
  return ctx;
}
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all())
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'mining_trial'" : ''}`).all())).digest('hex');
  return out;
}
test.before(() => {
  db.initDb(); catalog.init(); previews.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  T.trial._setNow(() => clock);
});
test.after(() => T.trial._setNow(null));

test('courbe : moyenne du tirage conservée, écart resserré, rien avant 100 m, aucun saut', () => {
  for (const d of [50, 100, 101, 180, 250, 251, 530, 900, 2000]) {
    const pool = T.poolAt(d), before = mean(pool, h => h), after = mean(pool, h => C.baseOf(pool, h, d));
    assert.ok(Math.abs(after / before - 1) < 1e-9, `moyenne à ${d} m`);
    if (d <= 100) for (const e of pool) assert.strictEqual(C.hpProposed(pool, e.hpBase, d), C.hpNow(e.hpBase, d));
  }
  const [a, b] = T.rangeOf(530, 'now'), [x, y] = T.rangeOf(530, 'next'); assert.ok(b / a > 100 && y / x < 8, `${b / a} → ${y / x}`);
  for (let d = 2; d <= 3000; d++) { const r = C.scaleOf(d) / C.scaleOf(d - 1); assert.ok(r > 1 && C.scaleOf(d) <= C.scaleNow(d) + 1e-9); }
  assert.strictEqual(C.scaleOf(250), C.scaleNow(250)); assert.ok(Math.abs(C.gammaOf(101) - 1) < 0.01);
});

test('Chance neutre et matériau ignoré : la résistance ne dépend que de la profondeur', () => {
  const kinds = T.poolAt(700, 2.2), neutral = T.poolAt(700), avg = l => l.reduce((s, k) => s + k.p * mean(neutral, h => C.hpProposed(neutral, h, 700)), 0);
  assert.ok(Math.abs(avg(kinds) / avg(neutral) - 1) < 1e-9);
});

test('rendement : matériaux de base seulement, par palier', () => {
  assert.deepStrictEqual([249, 250, 900].map(d => C.yieldOf('charbon', d)), [1, 2, 2]);
  for (const id of ['diamant', 'emeraude', 'coffre_bois', 'festif_boule_neige', 'minerai_or']) assert.strictEqual(C.yieldOf(id, 900), 1);
});

test('essai : côté « actuel » = tirage exact du jeu hors courbe, côté « proposé » = tirage exact du jeu avec la courbe', () => {
  const ctx = game(), seed = 4242;
  for (const depth of T.DEPTHS) {
    ctx.GameState.blockSeed = seed; ctx.GameState.blockSeq = 0;
    const real = Array.from({ length: 60 }, () => { const b = ctx.B.spawn(depth); return { id: ctx.B.idOf(b.type), hp: b.hp }; });
    assert.deepStrictEqual(T.blocksOf(seed, depth, 'now', 60).map(({ id, hp }) => ({ id, hp })), real);
    ctx.GameState.blockSeq = 0; ctx.GameState.seasonStats = { curve: 1 };
    const next = Array.from({ length: 60 }, () => { const b = ctx.B.spawn(depth); return { id: ctx.B.idOf(b.type), hp: b.hp }; }); delete ctx.GameState.seasonStats;
    assert.deepStrictEqual(T.blocksOf(seed, depth, 'next', 60).map(({ id, hp }) => ({ id, hp })), next);
    assert.deepStrictEqual(next.map(b => b.id), real.map(b => b.id), 'mêmes blocs des deux côtés');
  }
  assert.strictEqual(blockHp.HP_SCALE_PER_M, C.SLOPE);
});

test('intervalle de Poisson : valeurs connues', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);
  near(poissonCI(0)[0], 0); near(poissonCI(0)[1], 3.689); near(poissonCI(10)[0], 4.795); near(poissonCI(10)[1], 18.39);
});

test('essai : ouvert une fois à tous, isolé, impossible refusé, manche abandonnée effacée', () => {
  assert.ok(T.applyOpening()); assert.strictEqual(T.applyOpening(), null); assert.strictEqual(previews.settings('mining_trial').mode, 'test');
  assert.throws(() => previews.updateSettings('mining_trial', { mode: 'public', go: 'GO', note: 'x' }));
  for (const name of ['lody', 'm266_std']) {
    const u = newUser(name), before = fingerprint();
    run('setup', u, { depth: 900, gear: 'fresh' }); err(() => run('setup', u, { depth: 901 }), 'bad_choice'); err(() => run('setup', u, { gear: 'toString' }), 'bad_choice'); err(() => run('finish', u, { hits: [] }), 'stale');
    for (const side of ['now', 'next']) {
      run('start', u, { side }); const v = T.view(u), g = v.gears.fresh; assert.strictEqual(v.round.blocks.length, T.MAX_BLOCKS); err(() => run('start', u, { side }), 'stale');
      clock += T.ROUND_MS; const hits = v.round.blocks.slice(0, 2).map(b => Math.ceil(b.hp / g.damage));
      err(() => run('finish', u, { hits: [1, 1] }), 'bad_choice'); err(() => run('finish', u, { hits: [5000] }), 'bad_choice'); err(() => run('finish', u, { hits: 'x' }), 'bad_choice');
      const fast = hits.reduce((a, b) => a + b, 0) <= 41 * 20 ? hits : hits.slice(0, 1);
      if (fast[0] <= 820) { run('finish', u, { hits: fast }); assert.deepStrictEqual(T.view(u).results[side].blocks.map(b => b.hits), fast); } else run('finish', u, { hits: [] });
    }
    assert.strictEqual(T.view(u).round, null); assert.ok(T.view(u).legendOneIn > 10);
    run('start', u, { side: 'now' }); clock += T.ROUND_MS + 6000; assert.strictEqual(T.view(u).round, null);
    assert.deepStrictEqual(fingerprint(), before, `rien de réel (${name})`);
  }
});

test('textes : quatre langues complètes, sans mot « bêta »', () => {
  const t = UI._test.TXT, keys = Object.keys(t.fr).sort();
  for (const l of ['fr', 'en', 'nl', 'es']) { assert.deepStrictEqual(Object.keys(t[l]).sort(), keys); assert.ok(!/b[êeè]ta|undefined/i.test(JSON.stringify(t[l])), l); }
  assert.match(fs.readFileSync(path.join(__dirname, '../public/js/trialHub.js'), 'utf8'), /'mining_trial'/);
});
