/**
 * #289 — sélection groupée des récolteurs : groupe calculé sur toute la collection, carrioles comptées une fois, choix hors filtre jamais touchés,
 * envoi par lots à la limite du serveur, lot redemandé sans second débit, butin et règles de départ inchangés.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-group-pick-289-'), 'unit.sqlite');
const A = require('../public/js/adventures'), js = fs.readFileSync(path.join(__dirname, '../public/js/adventures.js'), 'utf8');
const rows = (n, at = 0) => Array.from({ length: n }, (_, i) => ({ id: `d${at + i}` })), none = () => false;
const apply = (sel, g) => { const s = new Set(sel); if (g.add.length) g.add.forEach(x => s.add(x)); else g.on.forEach(x => s.delete(x)); return s; };

test('0, 1, 5, 20, 200, 500 : tout le groupe en un geste, au-delà de la liste affichée et de la limite par requête', () => {
  for (const n of [0, 1, 5, 20, 200, 500]) {
    const r = rows(n), g = A.plan(r, new Set(), none); assert.deepStrictEqual([g.on.length, g.add.length], [0, n]);
    const all = apply([], g); assert.strictEqual(all.size, n); assert.strictEqual(apply(all, A.plan(r, all, none)).size, 0, 'second geste : désélection');
  }
});

test('filtres successifs : le groupe s\'ajoute, le choix hors filtre reste, le retrait ne touche que les filtrés', () => {
  const fire = rows(4), water = rows(3, 10); let sel = apply([], A.plan(fire, new Set(), none)); sel = apply(sel, A.plan(water, sel, none)); assert.strictEqual(sel.size, 7);
  sel.delete('d1'); assert.deepStrictEqual(A.plan(fire, sel, none).add, ['d1'], 'groupe partiel : on complète d\'abord'); sel = apply(sel, A.plan(water, sel, none)); assert.deepStrictEqual([...sel], ['d0', 'd2', 'd3']);
});

test('récolte longue : une carriole par Digling, celles des choisis hors filtre sont déjà prises', () => {
  const own = id => ['d1', 'd4'].includes(id), g = A.plan(rows(6), new Set(), own, 2); assert.deepStrictEqual([g.add, g.left], [['d0', 'd1', 'd2', 'd4'], 2]);
  const h = A.plan(rows(6), new Set(['x9']), own, 2); assert.deepStrictEqual([h.add, h.left], [['d0', 'd1', 'd4'], 1]); assert.deepStrictEqual(A.plan(rows(6), new Set(), own, 0).add, ['d1', 'd4']);
  assert.deepStrictEqual(A.plan(rows(3), new Set(['d0', 'd1']), own, 1), { on: ['d0', 'd1'], add: [], left: 0 });
});

test('serveur : 130 Diglings en lots de 60, un lot renvoyé ne redébite rien, un indisponible n\'arrête pas les autres', () => {
  const db = require('../server/db'), previews = require('../server/previews'), creatures = require('../server/creatures'), explore = require('../server/creatureExplore'), adv = require('../server/adventures'), c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); for (const m of ['monuments', 'gemLedger', 'village', 'leather', 'training']) require(`../server/${m}`).init(); creatures.init(); explore.init(); adv.init();
  for (const k of ['creatures', 'adventures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 289' }); explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 289' });
  const u = Number(c().prepare("INSERT INTO users (username, password_hash) VALUES ('g289', 'x')").run().lastInsertRowid), ids = []; db.upsertUserSave(u, '{}');
  for (let i = 0; i < 130; i++) { const id = crypto.randomUUID(); ids.push(id); c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(id, crypto.randomUUID(), i + 1, u, u); }
  const BATCH = Number(/BATCH = (\d+)/.exec(js)[1]), send = (l, k = rid()) => explore.departMany(u, { zoneId: 'lisiere', creatureUuids: l, requestId: k }).result;
  assert.throws(() => send(ids.slice(0, BATCH + 1)), e => e.code === 'bad_creature', 'le lot de l\'écran est exactement la limite du serveur'); assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM creature_explorations').get().n, 0);
  explore.depart(u, { creatureUuid: ids[70], zoneId: 'lisiere', requestId: rid() });   // parti entre-temps depuis un autre appareil
  const energy = () => ids.map(id => explore.restOf(id, 0, Date.now()).stamina).reduce((a, x) => a + Math.floor(x), 0), full = energy(), keys = [rid(), rid(), rid()], out = keys.map((k, i) => send(ids.slice(i * BATCH, (i + 1) * BATCH), k));
  assert.deepStrictEqual(out.map(r => [r.sent.length, r.refused.map(x => x.code)]), [[60, []], [59, ['already_away']], [10, []]]);
  const cost = c().prepare('SELECT stamina_cost s FROM creature_explorations LIMIT 1').get().s, now = energy(); assert.ok(full - now >= 129 * cost - 2 && full - now <= 129 * cost + 2, `${full} → ${now}`);
  assert.deepStrictEqual(send(ids.slice(BATCH, 2 * BATCH), keys[1]).sent.map(x => x.exploration), out[1].sent.map(x => x.exploration)); assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM creature_explorations').get().n, 130);
  assert.ok(energy() >= now, 'renvoi : aucune énergie débitée');
});

test('écran : régime d\'après l\'identifiant du serveur, ressource d\'après le butin du lieu, aucun départ sans le bouton', () => {
  assert.match(js, /dietOf\(d\) === v/); const KEYS = require('../server/creatureForage').DIET_KEYS;
  for (const k of KEYS) for (const plus of ['', '+0.25', '+2.25']) assert.strictEqual(A.dietOf({ diet: `${k.includes('/') ? k : `${k}/`}${plus}` }), k, 'tout niveau, même régime'); assert.strictEqual(A.dietOf({ diet: '' }), ''); assert.match(js, /lines\(lootOf\(d, p\)\)/); assert.doesNotMatch(js, /MAX_SEND/);
  assert.strictEqual((js.match(/[^.\w]send\(\)/g) || []).length, 1, 'send() : sa déclaration seulement'); assert.match(js, /, send, 'send'\)/);
  for (const [l, t] of Object.entries(A._txt)) for (const k of ['sel_all', 'sel_f', 'sel_not', 'out', 'dropped']) assert.match(t[k], /\{n\}/, `${l}.${k}`);
});
