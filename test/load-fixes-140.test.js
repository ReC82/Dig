'use strict';
/** #140 — corrections issues de la mesure de charge du VPS : ordres SQL gardés compilés, un seul enregistrement par sauvegarde, session non réécrite à chaque requête. */
const test = require('node:test'), assert = require('node:assert'), path = require('path'), { spawnSync } = require('child_process');
const Database = require('better-sqlite3');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('charge-140-'), 't.sqlite');
const db = require('../server/db');

test('ordres SQL : même texte = même ordre compilé, résultats toujours relus, modes et schéma jamais partagés', () => {
  const d = require('../server/stmtCache').install(new Database(':memory:'));
  d.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
  const q = 'SELECT * FROM t ORDER BY id', add = v => d.prepare('INSERT INTO t (v) VALUES (?)').run(v);
  add('a'); assert.strictEqual(d.prepare(q), d.prepare(q)); assert.deepStrictEqual(d.prepare(q).all(), [{ id: 1, v: 'a' }]);
  add('b'); assert.strictEqual(d.prepare(q).all().length, 2, 'aucun résultat gardé');
  assert.deepStrictEqual(d.prepare('SELECT v FROM t ORDER BY id').pluck().all(), ['a', 'b']); assert.deepStrictEqual(d.prepare('SELECT v FROM t ORDER BY id').all(), [{ v: 'a' }, { v: 'b' }], 'pluck ne change pas l\'ordre partagé');
  const seen = []; for (const r of d.prepare(q).iterate()) seen.push([r.v, d.prepare(q).all().length]); assert.deepStrictEqual(seen, [['a', 2], ['b', 2]], 'même ordre utilisable pendant un parcours');
  d.exec('ALTER TABLE t ADD COLUMN w INTEGER DEFAULT 7'); assert.strictEqual(d.prepare(q).get().w, 7, 'colonne ajoutée visible');
  assert.throws(() => d.prepare('SELECT * FROM absente')); assert.throws(() => d.transaction(() => { add('c'); throw new Error('x'); })()); assert.strictEqual(d.prepare(q).all().length, 2, 'annulation intacte');
  for (let i = 0; i < 2100; i++) d.prepare(`SELECT ${i} n`).get(); assert.strictEqual(d.prepare(q).all().length, 2, 'mémoire bornée');
  d.close();
});

test('sauvegarde : une seule transaction, étape en échec annulée seule, réponse après enregistrement, échec total = 500 sans écriture', () => {
  db.initDb(); const c = db.getDb(); c.exec('CREATE TABLE essai (v TEXT)');
  const call = h => { const out = { status: 0, open: null }; const res = { status(s) { out.status = s; return res; }, json(b) { out.body = b; out.open = c.inTransaction; } }; db.oneCommit('[essai]', h)({}, res); return out; };
  const put = v => c.prepare('INSERT INTO essai VALUES (?)').run(v), all = () => c.prepare('SELECT v FROM essai').all().map(r => r.v);
  const r = call((_q, reply) => { db.runTransaction(() => put('partie')); try { db.runTransaction(() => { put('perdu'); throw new Error('étape'); }); } catch (_) { /* journalisé */ } put('suite'); reply.status(201).json({ ok: true }); });
  assert.deepStrictEqual(r, { status: 201, open: false, body: { ok: true } }); assert.deepStrictEqual(all(), ['partie', 'suite']);
  const err = console.error; console.error = () => {}; let k; try { k = call(() => { put('jamais'); throw new Error('panne'); }); } finally { console.error = err; }
  assert.strictEqual(k.status, 500); assert.deepStrictEqual(all(), ['partie', 'suite']);
  assert.match(require('fs').readFileSync(path.join(ROOT, 'server/index.js'), 'utf8'), /app\.post\('\/api\/me\/save', limit\.save, oneCommit\(/);
});

test('session : prolongation écrite au plus toutes les 10 min, changement et déconnexion aussitôt, échec retenté', async () => {
  let now = 0, writes = 0, fail = false; const gone = [];
  const s = require('../server/sessionTouch').throttle({ touch: (_i, _s, cb) => { writes++; cb(fail ? new Error('disque') : null); }, destroy: (id, cb) => { gone.push(id); cb?.(); } }, { now: () => now });
  const touch = id => new Promise(ok => s.touch(id, {}, ok));
  await touch('a'); await touch('a'); assert.strictEqual(writes, 1); await touch('b'); assert.strictEqual(writes, 2);
  now = 10 * 60_000; await touch('a'); assert.strictEqual(writes, 3);
  s.destroy('a'); await touch('a'); assert.strictEqual(writes, 4); assert.deepStrictEqual(gone, ['a']);
  fail = true; assert.ok(await touch('c')); fail = false; await touch('c'); assert.strictEqual(writes, 6, 'un échec n\'est pas pris pour une écriture');
});

test('banc : machine lente imitée sur GitHub seulement, paliers contrôlés, sonde absente du jeu en service', () => {
  const run = (f, args, env) => spawnSync('bash', [f, ...args], { cwd: ROOT, encoding: 'utf8', env: { PATH: process.env.PATH, ...env } }), sha = 'a'.repeat(40);
  assert.strictEqual(run('deploy/vps/session.sh', []).status, 2); assert.strictEqual(run('deploy/vps/session.sh', ['--suite']).status, 2); assert.strictEqual(spawnSync('bash', ['-n', 'deploy/vps/session.sh'], { cwd: ROOT }).status, 0);
  for (const a of [[sha, '--compare', 'x'], [sha, '100:40:autre'], [sha, '100:40:ancien'], ['abc']]) { const r = run('tools/load/bench-vps.sh', a); assert.strictEqual(r.status, 2); assert.match(r.stderr, /REFUSÉ : (--compare|palier|commit)/); }
  const fs = require('fs'); assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'deploy/vps/install.sh'), 'utf8'), /sonde|DIG_PROBE/); assert.match(fs.readFileSync(path.join(ROOT, 'tools/load/bench.sh'), 'utf8'), /machine lente imitée sur GitHub seulement/);
});

test('catalogues en lecture seule : mêmes valeurs que la copie, toute modification refusée ; formateurs de date réutilisés', () => {
  db.initDb();
  for (const m of ['blockCatalog', 'collectionCatalog']) {
    const c = require(`../server/${m}`); c.init?.(); const r = c.readPublished(), list = m === 'blockCatalog' ? 'types' : 'items';
    assert.deepStrictEqual(r, c.getPublished()); assert.strictEqual(r, c.readPublished()); assert.notStrictEqual(c.getPublished(), r);
    assert.throws(() => { r[list][0].id = 'x'; }, TypeError); assert.throws(() => { r[list].push({}); }, TypeError);
    const copy = c.getPublished(); copy[list][0].id = 'x'; assert.notStrictEqual(c.readPublished()[list][0].id, 'x');
  }
  const f = require('../server/dateFormat'), o = { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' };
  assert.strictEqual(f('en-CA', o), f('en-CA', { ...o })); assert.notStrictEqual(f('en-CA', o), f('en-GB', o)); assert.strictEqual(f('en-CA', o).format(new Date('2027-01-03T23:30:00Z')), '2027-01-04');
});

test('mots de passe : mêmes empreintes, jeu jamais bloqué pendant le calcul, arrêt du fil sans connexion perdue', async () => {
  const P = require('../server/passwords'), bcrypt = require('bcryptjs'), { monitorEventLoopDelay } = require('perf_hooks');
  const old = bcrypt.hashSync('secret', 10), h = await P.hash('secret', 10);
  assert.ok(bcrypt.compareSync('secret', h)); assert.match(h, /^\$2[ab]\$10\$/); assert.strictEqual(await P.compare('secret', old), true); assert.strictEqual(await P.compare('autre', old), false);
  await assert.rejects(P.compare('secret', null));
  let ticks = 0; const t = setInterval(() => { ticks++; }, 5), d = monitorEventLoopDelay({ resolution: 5 }); d.enable();
  await Promise.all(Array.from({ length: 4 }, () => P.compare('secret', old))); clearInterval(t); d.disable(); assert.ok(ticks >= 10, `le fil du jeu continue (${ticks})`);
  const p = Promise.all([P.compare('secret', old), P.compare('autre', old)]); await P._worker().terminate(); assert.deepStrictEqual(await p, [true, false]); assert.strictEqual(await P.compare('secret', old), true);
});
