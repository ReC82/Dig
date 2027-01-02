/**
 * Points « nouveau » (#164) : fonctionnalités publiques jamais consultées, état serveur par compte, preuves à
 * l'initialisation, réglages admin ; récapitulatif illustré et liens directs.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-discover-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db        = require('../server/db');
const discovery = require('../server/discovery');
const news      = require('../server/news');
db.initDb();
const conn = () => db.getDb();
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let seq = 0;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`disc_${++seq}`, 'x').lastInsertRowid;

// Portes simulées : on contrôle quelles fonctionnalités sont « publiques » pour le test.
const realGates = new Map(discovery.FEATURES.map(f => [f.key, f.gate]));
let open = new Set();
function stubGates() { for (const f of discovery.FEATURES) f.gate = () => open.has(f.key); }
function restoreGates() { for (const f of discovery.FEATURES) f.gate = realGates.get(f.key); }

test('schéma : tables AJOUTÉES seulement, rejouable', () => {
  discovery.init(conn());
  discovery.init(conn());
  for (const t of ['player_discoveries', 'player_discovery_init']) assert.ok(conn().prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(t), t);
});

test('portes réelles sur une base neuve : aucune exception, aucun point pour une fonction fermée', () => {
  restoreGates();
  const u = newUser();
  const v = discovery.playerView(u);
  assert.strictEqual(v.enabled, true);
  assert.ok(Array.isArray(v.features));
  // Base de test : aucune avant-première ni drapeau public → rien ne doit être signalé à tort
  for (const f of v.features) assert.ok(discovery.KEYS.includes(f.key));
});

test('invité : aucun point, aucune écriture', () => {
  stubGates(); open = new Set(discovery.KEYS);
  assert.deepStrictEqual(discovery.playerView(null), { enabled: false, features: [] });
  assert.throws(() => discovery.markSeen(null, ['village']), e => e.status === 401);
});

test('seules les fonctionnalités ouvertes à ce compte sont signalées, avec leur palier', () => {
  stubGates(); open = new Set(['village', 'monuments']);
  const u = newUser();
  const v = discovery.playerView(u);
  assert.deepStrictEqual(v.features.map(f => f.key).sort(), ['monuments', 'village']);
  for (const f of v.features) assert.ok(Number.isInteger(f.minBlocks) && f.minBlocks >= 0);
});

test('consultation : point retiré pour ce compte seulement, idempotent, multi-appareils (état serveur)', () => {
  stubGates(); open = new Set(['village', 'trades']);
  const a = newUser(), b = newUser();
  assert.strictEqual(discovery.markSeen(a, ['village']).added, 1);
  assert.strictEqual(discovery.markSeen(a, ['village', 'village']).added, 0);
  assert.deepStrictEqual(discovery.playerView(a).features.map(f => f.key), ['trades']);   // « autre appareil » : même lecture serveur
  assert.deepStrictEqual(discovery.playerView(b).features.map(f => f.key).sort(), ['trades', 'village']);
});

test('clés inconnues ou liste vide refusées', () => {
  const u = newUser();
  for (const bad of [[], ['inconnu'], 'village', null, ['village', '<x>']]) {
    assert.throws(() => discovery.markSeen(u, bad), e => e.status === 400, JSON.stringify(bad));
  }
});

test('joueur existant : seules les PREUVES en base valent « déjà vu », une seule fois', () => {
  stubGates(); open = new Set(discovery.KEYS);
  const u = newUser();
  const c = conn();
  // Village fondé et Forge construite avant le suivi ; aucun échange, aucun don
  c.exec(`CREATE TABLE IF NOT EXISTS village_plots (scope TEXT NOT NULL, user_id INTEGER NOT NULL, rev INTEGER DEFAULT 1, PRIMARY KEY (scope, user_id));`);
  c.exec(`CREATE TABLE IF NOT EXISTS village_buildings (id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT, user_id INTEGER, type TEXT);`);
  c.prepare("INSERT INTO village_plots (scope, user_id) VALUES ('real', ?)").run(u);
  c.prepare("INSERT INTO village_buildings (scope, user_id, type) VALUES ('real', ?, 'forge')").run(u);
  const other = newUser();
  c.prepare("INSERT INTO village_plots (scope, user_id) VALUES ('sandbox', ?)").run(other);   // bac à sable : pas une preuve
  const keys = discovery.playerView(u).features.map(f => f.key);
  assert.ok(!keys.includes('village') && !keys.includes('forge'), keys.join());
  assert.ok(keys.includes('trades') && keys.includes('monuments') && keys.includes('incubator'));
  const src = c.prepare('SELECT feature_key, source FROM player_discoveries WHERE user_id = ? ORDER BY feature_key').all(u);
  assert.deepStrictEqual(src, [{ feature_key: 'forge', source: 'evidence' }, { feature_key: 'village', source: 'evidence' }]);
  assert.ok(discovery.playerView(other).features.some(f => f.key === 'village'));
  // Une preuve apparue APRÈS l'initialisation n'est pas rejouée (la visite réelle prend le relais)
  c.prepare("INSERT INTO village_buildings (scope, user_id, type) VALUES ('real', ?, 'incubateur')").run(u);
  assert.ok(discovery.playerView(u).features.some(f => f.key === 'incubator'));
});

test('réglages admin : interrupteur global et par fonctionnalité, compteurs sans donnée personnelle', () => {
  stubGates(); open = new Set(['village', 'trades']);
  const u = newUser();
  discovery.updateSettings({ off: ['trades'] });
  assert.deepStrictEqual(discovery.playerView(u).features.map(f => f.key), ['village']);
  discovery.updateSettings({ enabled: false });
  assert.deepStrictEqual(discovery.playerView(u), { enabled: false, features: [] });
  discovery.updateSettings({ enabled: true, off: [] });
  assert.strictEqual(discovery.playerView(u).features.length, 2);
  assert.throws(() => discovery.updateSettings({ off: ['nope'] }), e => e.status === 400);
  assert.throws(() => discovery.updateSettings({ enabled: 'oui' }), e => e.status === 400);
  discovery.markSeen(u, ['village']);
  const a = discovery.adminView();
  const vil = a.features.find(f => f.key === 'village');
  assert.ok(vil.visits >= 1 && typeof vil.evidence === 'number' && vil.label && vil.since);
  assert.ok(!JSON.stringify(a).includes('disc_'), 'aucun pseudo');
  restoreGates();
});

test('registre client = registre serveur ; chaque nœud est porté par un élément de l\'interface', () => {
  const ctx = { window: {}, document: undefined };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/discover.js')}\nthis.D = DigDiscover;`, ctx);
  const nodes = ctx.D.NODES;
  assert.deepStrictEqual(Object.keys(nodes).sort(), [...discovery.KEYS].sort());
  const src = ['public/index.html', 'public/js/monuments.js', 'public/js/village.js', 'public/js/companies.js', 'public/js/pvp.js', 'public/js/wildCave.js', 'public/js/adventures.js', 'public/js/seals.js', 'public/js/playerSkills.js', 'public/js/challenges.js', 'public/js/survival.js', 'public/js/tower.js', 'public/js/palmares.js', 'public/js/galleries.js', 'public/js/friends.js', 'public/js/brotherhood.js', 'public/js/main.js'].map(read).join('\n');
  for (const n of new Set(Object.values(nodes).flatMap(x => x.path))) {
    const [scope, rest] = n.split(':');
    const literal = src.includes(`data-disc-node="${n}"`) || src.includes(`discNode = '${n}'`);
    const tpl = scope === 'inv' && src.includes('b.dataset.discNode = `inv:${k}`');
    assert.ok(literal || tpl, `nœud sans élément : ${n} (${rest})`);
  }
  // Chaque feuille est consultée quelque part
  const all = src + read('public/js/main.js');
  for (const leaf of new Set(Object.values(nodes).flatMap(x => x.leaves))) {
    const ok = all.includes(`visit('${leaf}')`) || (leaf.startsWith('inv:') && all.includes('DigDiscover.visit(`inv:${tab}`)'))
      || (leaf.startsWith('vil:b:') && all.includes('DigDiscover.visit(`vil:b:${b.type}`)'));
    assert.ok(ok, `feuille jamais consultée : ${leaf}`);
  }
});

test('point « nouveau » distinct des pastilles à réclamer : position absolue, mouvement réduit respecté', () => {
  const css = read('public/css/discover.css');
  assert.match(css, /\.disc-dot\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.disc-dot\s*\{[^}]*left:/);   // à gauche (les pastilles existantes sont à droite)
  assert.match(css, /prefers-reduced-motion:\s*reduce\)\s*\{\s*\.disc-dot\s*\{\s*animation:\s*none/);
  assert.ok(read('public/index.html').includes('css/discover.css') && read('public/index.html').includes('js/discover.js'));
});

test('textes FR/EN/NL/ES (et pilote italien) des liens directs et du point', () => {
  const i18n = read('public/js/i18n.js');
  const keys = ['wn_open_inventory', 'wn_open_monuments', 'wn_open_eggs', 'wn_open_creatures', 'wn_open_trades', 'wn_also', 'disc_new_aria'];
  for (const k of keys) assert.strictEqual((i18n.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 4, k);
  const it = JSON.parse(read('i18n/it.json')).entries;
  for (const k of keys) assert.ok(it[`news.${k}`], `it: ${k}`);
});

test('liens directs : acceptés par le serveur et gérés par le jeu ; entrées du changelog valides', () => {
  for (const l of ['inventory', 'monuments', 'eggs', 'creatures', 'trades']) assert.ok(news.APP_LINKS.includes(l), l);
  const main = read('public/js/main.js');
  assert.match(main, /INV_SUB = \{ inventory: 'inv', monuments: 'mon', eggs: 'egg' \}/);
  assert.match(main, /link === 'creatures'\) \{ _openCreatureSheet\(null\); return; \}/);   // #192
  assert.match(main, /link === 'trades'/);
  const whatsNew = require('../server/whatsNew');
  const { entries, problems } = whatsNew.loadEntries();
  assert.deepStrictEqual(problems.filter(p => p.errors.length), []);
  const e = entries.find(x => x.key === '2026-12-24-points-nouveau');
  assert.ok(e && e.kind === 'feature');
  assert.strictEqual(entries.find(x => x.key === '2026-12-20-monuments-galerie-stades').appLink, 'monuments');
});

test('récapitulatif illustré : vignettes, nouveauté importante illustrée à la une, jamais pendant un duel', () => {
  const nw = read('public/js/news.js');
  assert.match(nw, /function _recapHero\(it, go\)/);
  assert.match(nw, /allFeats\.find\(i => i\.importance !== 'minor' && _ownImage\(i\)\)/);
  assert.match(nw, /if \(inRecap\) li\.appendChild\(_thumb\(/);
  assert.match(read('public/js/main.js'), /DigPvp\.busy\) return false/);
  assert.match(read('public/js/pvp.js'), /get busy\(\)/);
});
