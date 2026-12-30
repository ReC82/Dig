/**
 * #269 — essais rapides : un seul accès volontaire (Paramètres → Bêta), aucun bouton d'essai dans le jeu normal, liste venue des drapeaux,
 * lecture seule, invité refusé, cinq langues.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
process.env.NODE_ENV = 'test';
process.env.DB_FILE = `test-trial-hub-269-${process.pid}.sqlite`;
const db = require('../server/db');
const previews = require('../server/previews');
const hub = require('../server/trialHub');
const UI = require('../public/js/trialHub');
const JS = path.join(__dirname, '../public/js'), read = f => fs.readFileSync(path.join(JS, f), 'utf8');

test.before(() => { db.initDb(); require('../server/creatures').init(); previews.init(); });
const c = () => db.getDb();
const user = n => Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(n, 'x', '2026-12-29 18:00:00').lastInsertRowid);
const dump = () => Object.fromEntries(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => [name, JSON.stringify(c().prepare(`SELECT * FROM "${name}"`).all())]));

test('liste : un drapeau fermé n\'apparaît pas ; tous les inscrits voient les mêmes ; un essai coupé disparaît ; aucune écriture', () => {
  const lody = user('lody'), fresh = user('nouveau');
  assert.deepStrictEqual(hub.view(fresh).open.filter(k => k !== 'anim'), []);
  for (const k of hub.KEYS) previews.updateSettings(k, { mode: 'test', note: 'test 269' });
  hub.view(fresh); const before = dump();
  assert.deepStrictEqual(hub.view(fresh).open.filter(k => k !== 'anim'), hub.KEYS); assert.deepStrictEqual(hub.view(lody), hub.view(fresh)); assert.deepStrictEqual(dump(), before);
  previews.updateSettings('tower_trial', { mode: 'off' }); assert.ok(!hub.view(fresh).open.includes('tower_trial'));
  for (const guest of [0, null, undefined]) assert.deepStrictEqual(hub.view(guest).open.filter(k => k !== 'anim'), []);
});

test('route : invité 401, inscrit 200, jamais mise en cache', () => {
  let h; hub.register({ get: (p, l, fn) => { assert.strictEqual(p, '/api/quick-trials'); h = fn; } }, { limit: { profile: () => {} } });
  const call = uid => { const r = { code: 200, head: {}, setHeader(k, v) { this.head[k] = v; }, status(n) { this.code = n; return this; }, json(b) { this.body = b; return this; } }; h({ session: { userId: uid } }, r); return r; };
  assert.deepStrictEqual([call(null).code, call(null).body.code], [401, 'no_session']);
  const r = call(user('inscrit')); assert.deepStrictEqual([r.code, r.head['Cache-Control']], [200, 'no-store']); assert.ok(r.body.open.length > 20);
});

test('catalogue : chaque essai du serveur a sa ligne, son nom en cinq langues et une durée de 3 minutes au plus', () => {
  assert.deepStrictEqual(UI.ITEMS.map(i => i.key).sort(), [...hub.KEYS, 'anim'].sort());
  const T = UI._test.TXT, keys = Object.keys(T.fr).sort(), marks = s => (s.match(/\{\w+\}/g) || []).sort();
  for (const l of ['fr', 'en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual(marks(T[l][k]), marks(T.fr[k]), `${l}.${k}`); }
  for (const i of UI.ITEMS) { assert.ok(T.fr[i.key] && T.fr[`g_${i.group}`], i.key); assert.ok(i.sec > 0 && i.sec <= 180, i.key); }
  const html = fs.readFileSync(path.join(JS, '../index.html'), 'utf8'); assert.match(html, /js\/quickTrial\.js[^]*js\/trialHub\.js/); assert.match(html, /css\/trial-hub\.css/);
});

test('jeu normal : aucun écran n\'ouvre un essai ; seul le catalogue le fait, depuis Paramètres → Bêta', () => {
  // Fichiers qui définissent un essai, ou l'enchaînent à l'intérieur d'un autre essai (salle enfouie → Tour)
  const opens = /Dig(?:ActivityTrials|ForgePower|Yield|Foundry|BagsTrial|StatsTrial|SkillTrial|SealTrial|MiningTrial|ChestTrial)\.open\(|\.openTrial\(/;
  assert.deepStrictEqual(fs.readdirSync(JS).filter(f => f.endsWith('.js') && opens.test(read(f))).sort(), ['rooms.js', 'trialHub.js']);
  assert.strictEqual(read('rooms.js').split('.openTrial(').length - 1, 1); assert.match(read('rooms.js'), /ui\.act\('enter'\)[^\n]*DigTower\.openTrial/);
  assert.deepStrictEqual(fs.readdirSync(JS).filter(f => f.endsWith('.js') && /DigTrialHub\.(entry|open)\(/.test(read(f))), ['beta.js']);
  assert.doesNotMatch(read('village.js'), /[eE]ssai(s)? (rapide|accéléré)s? \(1 min\)|_quick|DigActivityTrials/); assert.ok(!('strip' in require('../public/js/quickTrial')));
});

test('premier terrain : raison de l\'achat impossible liée au bouton ; une rupture est une information, pas un bouton', () => {
  const V = read('village.js'), acq = V.slice(V.indexOf('function _renderAcq'), V.indexOf('function _buildMap'));
  assert.match(acq, /b\.disabled = !ok;/); assert.match(acq, /aria-describedby/); assert.strictEqual((acq.match(/btn\(/g) || []).length, 1, 'une seule action : acheter le terrain');
  const M = read('materialShop.js'), cut = M.slice(M.indexOf('function shortcut'), M.indexOf('return { setDeps')); assert.match(cut, /if \(pool === 0\) \{ const o = el\('span'/);
});
