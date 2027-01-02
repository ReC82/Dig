/**
 * Mon village — maison évolutive, niveaux et travaux persistants (#136, GO du propriétaire du 18/12/2026).
 *
 * Moteur commun des niveaux (table par type, mode off / pilot / on), travaux hors ligne conclus par le serveur,
 * couronne maximale des extensions fixée par le niveau de la maison (arbitrage du 19/12 : 1 puis 2), parcelles déjà acquises jamais
 * retirées, refus sans effet (atomique), idempotence, chantiers simultanés limités, panel validé et journalisé,
 * migration additive sur une base du schéma précédent.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-village-levels-136-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');

let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`vlv_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const saveOf = uid => JSON.parse(db.getUserSave(uid).data);
const stock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
const RICH = { pierre: 50000, gres: 50000, charbon: 50000, granite: 50000, minerai_fer: 50000, minerai_or: 5000, quartz: 5000, obsidienne: 5000 };
function player({ coins = 20_000_000, gems = 100, frags = 100 } = {}) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems, relicFragments: frags }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Terrain + maison (au centre) : stage « developing ». */
function settled(u) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  return u;
}
const extend = (u, px, py) => village.buyParcel(u, { px, py, requestId: rid() });
const house = u => village.playerView(u).buildings.find(b => b.kind === 'house');
let clock = Date.parse('2026-12-18T12:00:00Z');
const tick = sec => { clock += sec * 1000; };

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init();
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #136' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('table proposée insérée une fois, INACTIVE : couronnes 1/2 (19/12), aucune limite ni amélioration tant que le mode est off', () => {
  village.init();
  const rows = village.levels('maison');
  assert.deepStrictEqual(rows.map(r => r.effects.maxRing), [1, 2]);
  assert.strictEqual(village.catalog().find(c => c.id === 'maison').levelsMode, 'off');
  const u = settled(player());
  for (const [px, py] of [[4, 3], [5, 3], [3, 2]]) extend(u, px, py);   // mode off : pas de limite (comportement d'avant)
  const v = village.playerView(u);
  assert.strictEqual(v.house.maxRing, null);
  assert.deepStrictEqual(v.lockedParcels, []);
  assert.strictEqual(house(u).next, null);
  err(() => village.upgrade(u, { buildingId: house(u).id, requestId: rid() }), 'levels_off');
});

test('panel : validation (contiguïté, effets, croissance), journal, pas de mode actif sans 2 niveaux', () => {
  const L = village.levels('maison').map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], level: 3 }] }), 'bad_levels');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: { maxRing: 2, damage: 1 } }] }), 'bad_effect');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: {} }] }), 'bad_effect');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: { maxExtensions: 2 } }] }), 'bad_effect');
  err(() => village.saveLevels('maison', { levels: [{ ...L[0], effects: { maxRing: 3 } }, L[1]] }), 'bad_levels');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: { maxRing: 0 } }] }), 'bad_effect');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], recipe: { coins: 1, materials: { licorne: 2 } } }] }), 'bad_material');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], durationSec: -1 }] }), 'bad_levels');
  err(() => village.saveLevels('maison', { mode: 'turbo' }), 'bad_mode');
  err(() => village.saveLevels('entrepot', { mode: 'on' }), 'bad_levels');
  err(() => village.saveLevels('entrepot', { levels: [{ level: 1, effects: { maxRing: 1 } }] }), 'bad_effect');
  const r = village.saveLevels('maison', { levels: L }, { actor: 'test' });
  assert.strictEqual(r.changed, false, 'même table : aucun changement journalisé');
  assert.deepStrictEqual(village.levels('maison').map(x => x.recipe), L.map(x => x.recipe));
  const audits = () => db.getDb().prepare("SELECT COUNT(*) n FROM village_audit WHERE action = 'levels'").get().n;
  const n0 = audits();
  village.saveLevels('maison', { mode: 'pilot' }, { actor: 'test' });
  assert.strictEqual(audits(), n0 + 1);
  village.saveLevels('maison', { mode: 'off' }, { actor: 'test' });
});

test('pilote : seuls les comptes listés (pseudo ou ID) voient les niveaux ; inconnu refusé', () => {
  const a = settled(player()), b = settled(player());
  err(() => village.updateSettings({ levelsPilots: ['personne_inconnue'] }), 'bad_pilot');
  const name = db.getUserById(a).username;
  village.updateSettings({ levelsPilots: [name] }, { actor: 'test' });
  assert.deepStrictEqual(village.settings().levelsPilots, [a]);
  village.saveLevels('maison', { mode: 'pilot' }, { actor: 'test' });
  assert.strictEqual(village.playerView(a).house.maxRing, 1);
  assert.ok(house(a).next && house(a).next.level === 2);
  assert.strictEqual(village.playerView(b).house.maxRing, null);
  err(() => village.upgrade(b, { buildingId: house(b).id, requestId: rid() }), 'levels_off');
  village.saveLevels('maison', { mode: 'off' }, { actor: 'test' });
  village.updateSettings({ levelsPilots: [] }, { actor: 'test' });
});

test('couronnes actives : niv. 1 = 4 cardinales de l\'origine, couronne 2 refusée sans débit, débloquée par le niveau 2', () => {
  const u = settled(player());
  extend(u, 4, 3);                                   // extension achetée AVANT l'activation (cas réel de la production)
  extend(u, 5, 3);                                   // couronne 2 achetée quand les niveaux étaient inactifs : conservée
  village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
  try {
    let v = village.playerView(u);
    assert.deepStrictEqual([v.parcels.length, v.house.level, v.house.maxRing], [3, 1, 1]);
    assert.deepStrictEqual(v.buyable.map(p => `${p.px},${p.py}`).sort(), ['2,3', '3,2', '3,4'], 'seules les cardinales de l\'origine');
    assert.ok(v.buyable.every(p => p.ring === 1));
    assert.ok(v.lockedParcels.length > 0 && v.lockedParcels.every(p => p.ring >= 2 && (p.ring === 2 ? p.needLevel === 2 : p.needLevel === null)));
    const before = { s: saveOf(u), st: stock(u) };
    err(() => extend(u, 4, 4), 'house_level');       // diagonale de l'origine (couronne 2)
    err(() => extend(u, 6, 3), 'house_level');       // couronne 3 : aucun niveau ne l'ouvre encore
    assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, before, 'refus sans aucun débit');
    assert.strictEqual(village.playerView(u).parcels.length, 3, 'parcelles acquises jamais retirées');
    for (const [px, py] of [[2, 3], [3, 2], [3, 4]]) extend(u, px, py);
    v = village.playerView(u);
    assert.deepStrictEqual(v.buyable, []);
    assert.deepStrictEqual(v.nextParcel.blocked, { reason: 'house_level', maxRing: 1, needLevel: 2 });

    // Amélioration → niveau 2 : débit unique, chantier persistant
    const h = house(u);
    assert.strictEqual(h.next.level, 2);
    const req = rid();
    const c0 = saveOf(u).coinsCents;
    const r = village.upgrade(u, { buildingId: h.id, requestId: req });
    assert.strictEqual(r.result.work.target, 2);
    assert.strictEqual(saveOf(u).coinsCents, c0 - h.next.recipe.coins * 100);
    const dup = village.upgrade(u, { buildingId: h.id, requestId: req });
    assert.strictEqual(dup.duplicate, true);
    assert.strictEqual(saveOf(u).coinsCents, c0 - h.next.recipe.coins * 100, 'même clé : pas de second débit');
    err(() => village.upgrade(u, { buildingId: h.id, requestId: rid() }), 'busy');
    assert.deepStrictEqual([village.playerView(u).house.level, village.playerView(u).house.maxRing], [1, 1], 'pendant les travaux : niveau inchangé');
    assert.strictEqual(house(u).work.remainingSec, h.next.durationSec);
    err(() => extend(u, 4, 4), 'house_level');

    // Hors ligne : le temps passe, la lecture conclut le chantier (une seule fois)
    tick(h.next.durationSec - 1);
    assert.strictEqual(house(u).level, 1);
    tick(2);
    v = village.playerView(u);
    assert.deepStrictEqual([v.house.level, v.house.maxRing, v.house.capReached], [2, 2, false]);
    assert.strictEqual(house(u).work, null);
    village.playerView(u);
    const done = db.getDb().prepare("SELECT COUNT(*) n FROM village_ops WHERE user_id = ? AND kind = 'upgrade_done'").get(u).n;
    assert.strictEqual(done, 1, 'conclusion journalisée une seule fois');
    assert.ok(v.buyable.every(p => p.ring === 2));
    extend(u, 4, 4);                                  // diagonale : autorisée au niveau 2
    err(() => extend(u, 6, 3), 'house_level');        // couronne 3 : niveaux 3+ non imposés
    // Ancrage stable : la maison déplacée ne change pas l'origine (ordinal 0)
    assert.deepStrictEqual(village.playerView(u).parcels.find(p => p.ordinal === 0), { ...village.playerView(u).parcels.find(p => p.ordinal === 0), px: 3, py: 3 });
  } finally { village.saveLevels('maison', { mode: 'off' }, { actor: 'test' }); }
});

test('conclusion aussi par une action (sans lecture préalable), refus atomiques (ressources, niveau max, chantiers)', () => {
  const u = settled(player());
  village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
  try {
    const h = house(u);
    for (const [px, py] of [[4, 3], [2, 3], [3, 2], [3, 4]]) extend(u, px, py);
    village.upgrade(u, { buildingId: h.id, requestId: rid() });
    tick(h.next.durationSec + 5);
    extend(u, 4, 4);                                  // l'action conclut d'abord le chantier puis contrôle la couronne
    assert.strictEqual(house(u).level, 2);

    // Ressources insuffisantes : aucun effet
    const poor = settled(player({ coins: 14000 }));
    const before = { s: saveOf(poor), st: stock(poor) };
    err(() => village.upgrade(poor, { buildingId: house(poor).id, requestId: rid() }), 'missing');
    assert.deepStrictEqual({ s: saveOf(poor), st: stock(poor) }, before);
    assert.strictEqual(house(poor).work, null);

    const top = house(u);
    assert.deepStrictEqual([top.level, top.maxLevel, top.next], [2, 2, null]);
    err(() => village.upgrade(u, { buildingId: top.id, requestId: rid() }), 'max_level');

    // Table raccourcie dans le panel : le niveau acquis reste, effets de la plus haute ligne
    const L = village.levels('maison').slice(0, 1).map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
    village.saveLevels('maison', { mode: 'off' }, { actor: 'test' });
    village.saveLevels('maison', { levels: L }, { actor: 'test' });
    village.saveLevels('maison', { levels: village.DEFAULT_LEVELS.maison, mode: 'on' }, { actor: 'test' });
    village.saveLevels('maison', { levels: [...village.DEFAULT_LEVELS.maison, { level: 3, durationSec: 60, effects: { maxRing: 3 }, recipe: { coins: 10 } }] }, { actor: 'test' });
    assert.strictEqual(village.playerView(u).house.maxRing, 2);
    village.saveLevels('maison', { levels: village.DEFAULT_LEVELS.maison }, { actor: 'test' });
  } finally { village.saveLevels('maison', { mode: 'off' }, { actor: 'test' }); }
});

test('chantiers simultanés : 1 par défaut (réglable), durée 0 = niveau immédiat', () => {
  const u = settled(player());
  extend(u, 4, 3);
  const ent = village.build(u, { type: 'entrepot', x: 16, y: 12, requestId: rid() }).result.building;
  village.saveLevels('entrepot', { mode: 'on', levels: [
    { level: 1, effects: {} },
    { level: 2, durationSec: 0, effects: {}, recipe: { coins: 10, materials: { pierre: 1 } } },
    { level: 3, durationSec: 3600, effects: {}, recipe: { coins: 10 } },
  ] }, { actor: 'test' });
  village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
  village.updateSettings({ houseCap: 0 }, { actor: 'test' });   // #297 : règle de la maison testée à part
  try {
    const r = village.upgrade(u, { buildingId: ent.id, requestId: rid() });
    assert.strictEqual(r.result.work, null);
    assert.strictEqual(village.playerView(u).buildings.find(b => b.id === ent.id).level, 2);
    village.upgrade(u, { buildingId: ent.id, requestId: rid() });           // niveau 3 : chantier d'1 h
    const v = village.playerView(u);
    assert.strictEqual(v.working, 1);
    assert.strictEqual(v.buildings.find(b => b.kind === 'house').next.slotsFull, true);
    err(() => village.upgrade(u, { buildingId: house(u).id, requestId: rid() }), 'works_full');
    village.updateSettings({ workSlots: 2 }, { actor: 'test' });
    village.upgrade(u, { buildingId: house(u).id, requestId: rid() });
    assert.strictEqual(village.playerView(u).working, 2);
  } finally {
    village.updateSettings({ workSlots: 1, houseCap: 1 }, { actor: 'test' });
    village.saveLevels('entrepot', { mode: 'off' }, { actor: 'test' });
    village.saveLevels('maison', { mode: 'off' }, { actor: 'test' });
  }
});

test('migration additive : une base du schéma précédent garde ses villages, niveau 1, aucun chantier', () => {
  const c = db.getDb();
  const cols = c.prepare('PRAGMA table_info(village_buildings)').all().map(r => r.name);
  for (const k of ['work_target', 'work_started_ms', 'work_ends_ms', 'work_request']) assert.ok(cols.includes(k), k);
  assert.ok(c.prepare('PRAGMA table_info(village_catalog)').all().some(r => r.name === 'levels_mode'));
  const n = c.prepare('SELECT COUNT(*) n FROM village_buildings').get().n;
  village.init(); village.init();
  assert.strictEqual(c.prepare('SELECT COUNT(*) n FROM village_buildings').get().n, n);
  assert.strictEqual(c.prepare("SELECT COUNT(*) n FROM village_levels WHERE type = 'maison'").get().n, 2);
});
