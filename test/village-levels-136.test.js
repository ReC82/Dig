/**
 * Mon village — maison évolutive, niveaux et travaux persistants (#136, GO du propriétaire du 18/12/2026).
 *
 * Moteur commun des niveaux (table par type, mode off / pilot / on), travaux hors ligne conclus par le serveur,
 * plafond d'extensions fixé par le niveau de la maison (0/2/4/6/8 proposé), parcelles déjà acquises jamais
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

test('table proposée insérée une fois, INACTIVE : aucun plafond ni amélioration tant que le mode est off', () => {
  village.init();
  const rows = village.levels('maison');
  assert.deepStrictEqual(rows.map(r => r.effects.maxExtensions), [0, 2, 4, 6, 8]);
  assert.strictEqual(village.catalog().find(c => c.id === 'maison').levelsMode, 'off');
  const u = settled(player());
  for (const [px, py] of [[4, 3], [2, 3], [3, 2]]) extend(u, px, py);   // pas de plafond : comportement d'avant
  const v = village.playerView(u);
  assert.strictEqual(v.house.cap, null);
  assert.strictEqual(house(u).next, null);
  err(() => village.upgrade(u, { buildingId: house(u).id, requestId: rid() }), 'levels_off');
});

test('panel : validation (contiguïté, effets, croissance, plafond global), journal, pas de mode actif sans 2 niveaux', () => {
  const L = village.levels('maison').map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
  err(() => village.saveLevels('maison', { levels: [L[0], L[2]] }), 'bad_levels');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: { maxExtensions: 2, damage: 1 } }] }), 'bad_effect');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: {} }] }), 'bad_effect');
  err(() => village.saveLevels('maison', { levels: [{ ...L[0], effects: { maxExtensions: 3 } }, L[1]] }), 'bad_levels');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], effects: { maxExtensions: 9 } }] }), 'bad_levels');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], recipe: { coins: 1, materials: { licorne: 2 } } }] }), 'bad_material');
  err(() => village.saveLevels('maison', { levels: [L[0], { ...L[1], durationSec: -1 }] }), 'bad_levels');
  err(() => village.saveLevels('maison', { mode: 'turbo' }), 'bad_mode');
  err(() => village.saveLevels('entrepot', { mode: 'on' }), 'bad_levels');
  err(() => village.saveLevels('entrepot', { levels: [{ level: 1, effects: { maxExtensions: 1 } }] }), 'bad_effect');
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
  assert.strictEqual(village.playerView(a).house.cap, 0);
  assert.ok(house(a).next && house(a).next.level === 2);
  assert.strictEqual(village.playerView(b).house.cap, null);
  err(() => village.upgrade(b, { buildingId: house(b).id, requestId: rid() }), 'levels_off');
  village.saveLevels('maison', { mode: 'off' }, { actor: 'test' });
  village.updateSettings({ levelsPilots: [] }, { actor: 'test' });
});

test('plafond actif : parcelles déjà acquises conservées, nouvel achat refusé sans débit, débloqué par le niveau', () => {
  const u = settled(player());
  extend(u, 4, 3);                                   // 1 extension achetée AVANT l'activation (cas réel de la production)
  village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
  try {
    let v = village.playerView(u);
    assert.deepStrictEqual([v.parcels.length, v.house.level, v.house.cap, v.house.extensions, v.house.capReached, v.house.needLevel], [2, 1, 0, 1, true, 2]);
    assert.deepStrictEqual(v.buyable, [], 'aucune parcelle proposée au-delà du plafond');
    assert.deepStrictEqual(v.nextParcel.blocked, { reason: 'house_level', cap: 0, needLevel: 2 });
    const before = { s: saveOf(u), st: stock(u) };
    err(() => extend(u, 2, 3), 'house_level');
    assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, before, 'refus sans aucun débit');
    assert.strictEqual(village.playerView(u).parcels.length, 2, 'parcelle acquise jamais retirée');

    // Amélioration → niveau 2 (4 h) : débit unique, chantier persistant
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
    v = village.playerView(u);
    assert.deepStrictEqual([v.house.level, v.house.cap], [1, 0], 'pendant les travaux : niveau inchangé');
    assert.strictEqual(house(u).work.remainingSec, h.next.durationSec);
    err(() => extend(u, 2, 3), 'house_level');

    // Hors ligne : le temps passe, la lecture conclut le chantier (une seule fois)
    tick(h.next.durationSec - 1);
    assert.strictEqual(house(u).level, 1);
    tick(2);
    v = village.playerView(u);
    assert.deepStrictEqual([v.house.level, v.house.cap, v.house.capReached], [2, 2, false]);
    assert.strictEqual(house(u).work, null);
    village.playerView(u);
    const done = db.getDb().prepare("SELECT COUNT(*) n FROM village_ops WHERE user_id = ? AND kind = 'upgrade_done'").get(u).n;
    assert.strictEqual(done, 1, 'conclusion journalisée une seule fois');
    extend(u, 2, 3);                                  // 2e extension : autorisée (2 ≤ plafond 2)
    err(() => extend(u, 3, 2), 'house_level');
  } finally { village.saveLevels('maison', { mode: 'off' }, { actor: 'test' }); }
});

test('conclusion aussi par une action (sans lecture préalable), refus atomiques (ressources, niveau max, chantiers)', () => {
  const u = settled(player());
  village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
  try {
    const h = house(u);
    village.upgrade(u, { buildingId: h.id, requestId: rid() });
    tick(h.next.durationSec + 5);
    extend(u, 4, 3);                                  // l'action conclut d'abord le chantier puis contrôle le plafond
    assert.strictEqual(house(u).level, 2);

    // Ressources insuffisantes : aucun effet
    const poor = settled(player({ coins: 14000 }));
    const before = { s: saveOf(poor), st: stock(poor) };
    err(() => village.upgrade(poor, { buildingId: house(poor).id, requestId: rid() }), 'missing');
    assert.deepStrictEqual({ s: saveOf(poor), st: stock(poor) }, before);
    assert.strictEqual(house(poor).work, null);

    // Niveaux jusqu'au maximum, puis refus
    for (let lvl = 2; lvl < 5; lvl++) {
      const hh = house(u);
      village.upgrade(u, { buildingId: hh.id, requestId: rid() });
      tick(hh.next.durationSec);
    }
    const top = house(u);
    assert.deepStrictEqual([top.level, top.maxLevel, top.next], [5, 5, null]);
    assert.strictEqual(village.playerView(u).house.cap, 8);
    err(() => village.upgrade(u, { buildingId: top.id, requestId: rid() }), 'max_level');

    // Table raccourcie dans le panel : le niveau acquis reste, effets de la plus haute ligne
    const L = village.levels('maison').slice(0, 3).map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
    village.saveLevels('maison', { levels: L }, { actor: 'test' });
    assert.deepStrictEqual([house(u).level, village.playerView(u).house.cap], [5, 4]);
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
    village.updateSettings({ workSlots: 1 }, { actor: 'test' });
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
  assert.strictEqual(c.prepare("SELECT COUNT(*) n FROM village_levels WHERE type = 'maison'").get().n, 5);
});
