/**
 * #252 — « Mes Diglings » : filtres, recherche et tri de 0 à 500 ; expédition ≠ aventure à durée égale (type du serveur) ; vue compacte identique ;
 * « Tout récupérer » : chaque expédition une fois, aventures à part ; séances du camp ; textes des cinq langues ; branchements.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-mes-diglings-252-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), creatures = require('../server/creatures'), explore = require('../server/creatureExplore'), viewCache = require('../server/viewCache'), training = require('../server/training'), { PLACES } = require('../server/adventureData');
const Cards = require('../public/js/diglingCards'), C = require('../public/js/creatures');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), rid = () => crypto.randomBytes(8).toString('hex'), conn = () => db.getDb();
let n = 0;
db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); require('../server/leather').init(); training.init(); creatures.init(); explore.init(); require('../server/adventures').init();
conn().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
for (const k of ['inventory', 'village', 'creatures', 'adventures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 252' });
explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 252' });
const user = name => { const id = Number(conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid); db.upsertUserSave(id, JSON.stringify({ coins: 0, depth: 1 }), 1, 1, null); return id; };
function hatched(uid) {
  const uuid = crypto.randomUUID();
  conn().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(uuid, crypto.randomUUID(), ++n, uid, uid);
  return uuid;
}
let place = 0;
const run = (uid, uuid, kind, leftMs) => { const end = Date.now() + leftMs, adv = kind === 'adventure'; conn().prepare('INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, ?, ?, ?, ?, 10, ?, ?)')
  .run(crypto.randomUUID(), uid, uuid, kind, adv ? PLACES[place++].id : 'lisiere', end - 3_600_000, end, adv ? '{}' : '{"bois":2}', JSON.stringify({ mode: adv ? 'adventure' : 'normal', durationMinutes: 60, staminaCost: 10, xp: 5 })); };
const wood = uid => conn().prepare("SELECT COALESCE(SUM(qty), 0) q FROM inventory_stock WHERE user_id = ? AND item = 'bois'").get(uid).q;

// ── Client : données factices ──
const RAR = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'], KINDS = ['ready', 'away', 'adv', 'back', 'found', 'train', 'fight', 'rest'];
const fake = i => ({ uuid: `u${i}`, publicId: `#${1000 + i}`, nickname: null, level: 1 + (i % 10), stamina: i % 101, staminaMax: 100, rarity: RAR[i % 5], resonance: i % 7 ? 'normal' : 'rare', hatchedAt: new Date(1e12 + i * 1000).toISOString(), k: KINDS[i % 8],
  edition: { origin: i % 2 ? 'mining' : 'cave' }, species: { names: { fr: i % 3 ? 'Mousselin' : 'Élan' }, typeId: i % 2 ? 'nature' : 'feu', diet: { id: i % 2 ? 'herbivore' : 'carnivore' } } });
const h = { name: c => c.nickname || c.species.names.fr, loc: o => o.fr, state: c => ({ k: c.k }) };
const F = o => ({ ...Cards.EMPTY, sort: 'recent', ...o });

test('filtres, recherche et tri sur toute la collection, de 0 à 500', () => {
  for (const size of [0, 1, 3, 50, 200, 500]) {
    const list = Array.from({ length: size }, (_, i) => fake(i)), all = Cards.select(list, F(), h);
    assert.strictEqual(all.items.length, size); assert.strictEqual(Object.values(all.counts).reduce((a, b) => a + b, 0), size);
    const two = Cards.select(list, F({ type: 'nature', diet: 'herbivore', rarity: 'rare', state: 'exp' }), h).items;
    assert.deepStrictEqual(two.map(c => c.uuid).sort(), list.filter((c, i) => i % 2 && i % 5 === 2 && c.k === 'away').map(c => c.uuid).sort());
  }
  const list = Array.from({ length: 500 }, (_, i) => fake(i)), ids = o => Cards.select(list, F(o), h).items.map(c => c.uuid);
  assert.strictEqual(ids({ q: 'elan' }).length, list.filter((_, i) => i % 3 === 0).length, 'sans accent ni majuscule');
  assert.deepStrictEqual(ids({ q: '#1499' }), ['u499'], 'numéro au-delà du premier lot affiché');
  assert.strictEqual(ids({})[0], 'u499', 'récents d\'abord');
  assert.strictEqual(Cards.select(list, F({ sort: 'level' }), h).items[0].level, 10); assert.strictEqual(Cards.select(list, F({ sort: 'rarity' }), h).items[0].rarity, 'legendaire'); assert.strictEqual(Cards.select(list, F({ sort: 'stamina' }), h).items[0].stamina, 100);
  assert.deepStrictEqual(ids({ sort: 'name' }), ids({ sort: 'name' }), 'ordre stable');
  const c = Cards.select(list, F({ state: 'adv' }), h); assert.ok(c.counts.exp > 0 && c.counts.adv > 0, 'compteurs : l\'activité choisie n\'efface pas les autres'); assert.strictEqual(c.items.length, c.counts.adv);
  assert.notStrictEqual(Cards.groupOf('away'), Cards.groupOf('adv')); assert.notStrictEqual(Cards.groupOf('back'), Cards.groupOf('found'));
});

test('expédition et aventure de même durée : seul le type du serveur les distingue ; le lieu d\'une aventure est tu', () => {
  C._set({ creatures: [], eggs: [] });
  const now = Date.now(), iso = ms => new Date(now + ms).toISOString(), rules = { staminaCost: 10 }, zones = [{ id: 'lisiere', names: { fr: 'Lisière des bois', en: 'Forest edge' } }];
  const at = (kind, end, zoneId = 'lisiere') => C.mineState({ uuid: 'x', exploration: { rules, stamina: 50, zones, current: { kind, zoneId, startedAt: iso(end - 1_800_000), endsAt: iso(end) } } }, now);
  const e = at('expedition', 600_000), a = at('adventure', 600_000, null);
  assert.deepStrictEqual([e.k, a.k], ['away', 'adv']); assert.notStrictEqual(e.icon, a.icon); assert.notStrictEqual(e.label, a.label);
  assert.match(e.text, /10 .*Lisière/); assert.match(a.text, /10 .*Nouveau lieu/); assert.ok(!/Lisière/.test(a.text));
  assert.strictEqual(at('adventure', 60_000, null).k, 'adv', 'courte : toujours une aventure'); assert.strictEqual(at('expedition', 7_200_000).k, 'away', 'longue : toujours une expédition');
  assert.deepStrictEqual([at('expedition', 1).k, at('expedition', 0).k, at('adventure', 1, null).k, at('adventure', 0, null).k], ['away', 'back', 'adv', 'found'], 'échéance exacte');
  C._set({ creatures: [], eggs: [], seals: { creatures: { x: { busy: 'fight' } }, list: [] } });
  assert.strictEqual(C.mineState({ uuid: 'x', exploration: { rules, stamina: 50, zones, current: null } }, now).k, 'fight');
});

test('serveur : le type de sortie et rien du lieu d\'une aventure ; vue compacte dépliée identique', () => {
  const uid = user('compact252'); for (let i = 0; i < 4; i++) hatched(uid);
  const [a, b] = conn().prepare('SELECT uuid FROM creatures WHERE owner_id = ? ORDER BY serial').all(uid).map(x => x.uuid); run(uid, a, 'expedition', 600_000); run(uid, b, 'adventure', 600_000);
  const v = JSON.parse(JSON.stringify(creatures.playerView(uid))), of = id => v.creatures.find(c => c.uuid === id);
  { assert.strictEqual(of(b).exploration.current.kind, 'adventure'); assert.notStrictEqual(of(a).exploration.current.kind, 'adventure'); assert.ok(!JSON.stringify(of(b).exploration.current).includes(`"${PLACES[place - 1].id}"`)); }
  const full = JSON.stringify(v), small = JSON.stringify(viewCache.pack(JSON.parse(full))), p = JSON.parse(small); assert.ok(small.length < full.length);
  C._set(p);
  const back = JSON.parse(JSON.stringify(p)); delete v.nowMs; delete back.nowMs; assert.deepStrictEqual(back, v);
});

test('« Tout récupérer » : chaque expédition une seule fois, aventure et sortie en cours intactes', () => {
  const uid = user('tout252'), ids = [1, 2, 3, 4].map(() => hatched(uid)); run(uid, ids[0], 'expedition', -1000); run(uid, ids[1], 'expedition', -1000); run(uid, ids[2], 'adventure', -1000); run(uid, ids[3], 'expedition', 60_000);
  const other = user('autre252'), o = hatched(other); run(other, o, 'expedition', -1000);
  const r = explore.claimAll(uid, { requestId: rid() }).result; assert.strictEqual(r.count, 2); assert.strictEqual(r.left, 0); assert.ok(r.loot.bois >= 4);
  const st = id => conn().prepare('SELECT status FROM creature_explorations WHERE creature_uuid = ?').get(id).status;
  assert.notStrictEqual(st(ids[0]), 'away'); assert.notStrictEqual(st(ids[1]), 'away'); assert.strictEqual(st(ids[2]), 'away'); assert.strictEqual(st(ids[3]), 'away'); assert.strictEqual(st(o), 'away', 'jamais celles d\'un autre compte');
  const w = wood(uid); assert.strictEqual(w, r.loot.bois); assert.throws(() => explore.claimAll(uid, { requestId: rid() }), e => e.status === 409 && e.code === 'nothing_to_claim'); assert.strictEqual(wood(uid), w, 'rien de crédité deux fois');
  assert.throws(() => explore.claimAll(uid, {}), e => e.status === 400);
});

test('séances du camp : seulement si le camp est ouvert, prix et durées des réglages', () => {
  previews.updateSettings('training', { mode: 'off', note: 'test' }, 'test'); assert.strictEqual(training.publicPrograms(), null);
  previews.updateSettings('training', { mode: 'public', go: 'GO', note: 'test' }, 'test');
  const s = training.settings(), p = training.publicPrograms().programs; assert.ok(p.length); for (const x of p) assert.deepStrictEqual([x.minutes, x.coins, x.xp], [s.programs[x.id].minutes, s.programs[x.id].coins, s.programs[x.id].xp]);
});

test('textes complets en cinq langues, écran sans mot « bêta » ni nouvel essai', () => {
  const keys = Object.keys(Cards._txt.fr); for (const l of ['en', 'nl', 'es', 'it']) assert.deepStrictEqual(Object.keys(Cards._txt[l]).sort(), [...keys].sort(), l);
  for (const k of Object.keys(C._txt.fr).filter(x => /^(sh_|tb_|x_adv$|vm_(adv|found)$)/.test(x))) for (const [l, t] of [['en', C._txt.en], ['nl', C._txt.nl], ['es', C._txt.es], ['it', C._it]]) assert.ok(t[k], `${l}.${k}`);
  const js = read('public/js/diglingCards.js'); assert.ok(!/b[êe]ta\b/i.test(js.replace(/\/\*[\s\S]*?\*\//g, ''))); assert.ok(!/DigActivityTrials|DigQuickTrial/.test(js));
  const adv = read('public/js/adventures.js'); assert.match(adv, /d\.run\.kind === 'adventure'/); assert.match(adv, /run\.kind === 'adventure'/);
});

test('branchements : scripts dans l\'ordre, une galerie pour Collection et village, aucun défilement horizontal', () => {
  const html = read('public/index.html'); assert.ok(html.indexOf('js/diglingCards.js') > 0 && html.indexOf('js/diglingCards.js') < html.indexOf('js/creatures.js')); assert.match(html, /css\/diglings\.css/);
  const js = read('public/js/creatures.js'); assert.strictEqual((js.match(/Cards\.gallery\(/g) || []).length, 1); assert.strictEqual((js.match(/\.\.\._gallery\(\)/g) || []).length, 2);
  const css = read('public/css/diglings.css'); assert.ok(!/overflow-x:\s*(auto|scroll)/.test(css)); assert.ok(!/text-overflow/.test(css)); assert.match(css, /repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(read('server/creatureRoutes.js'), /explore\/claim-all/);
});
