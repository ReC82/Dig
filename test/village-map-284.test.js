'use strict';
/**
 * Carte du village sans bord fixe (#284) : parcelles au-delà de l'ancienne grille 7 × 7, coordonnées négatives comprises, sans rien déplacer.
 *   - aménager, construire, déplacer et cultiver dans les quatre directions ; mêmes prix, mêmes niveaux de maison ;
 *   - terrain possible inchangé (17 au niveau 3 … 49 au niveau 10), et au-delà de 49 par simple réglage ;
 *   - forêt toujours en avance d'au moins une rangée ; brume jamais sur une parcelle utile.
 */
process.env.NODE_ENV = 'test';
process.env.DB_FILE = `test-village-map-284-${process.pid}.sqlite`;
const test = require('node:test'), assert = require('node:assert'), path = require('path'), fs = require('fs');
const db = require('../server/db'), blockCatalog = require('../server/blockCatalog'), previews = require('../server/previews');
const monuments = require('../server/monuments'), village = require('../server/village'), Parcels = require('../server/villageParcels');
const Grid = require('../public/js/villageGrid'), Mist = require('../public/js/villageMist');
const HOUR = 3_600_000, c = () => db.getDb(), rid = () => `req-284-${String(++n).padStart(8, '0')}`;
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`), code);
const view = uid => village.playerView(uid), SIDES = { nord: [0, -1], sud: [0, 1], est: [1, 0], ouest: [-1, 0] };
const MATS = { pierre: 9000, gres: 9000, granite: 9000, argile: 900, minerai_fer: 900, charbon: 900, planche_bois: 900, lingot_fer: 900 };
let n = 0, clock = Date.parse('2026-12-31T14:00:00Z');
function player(level, parcels) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`h284_${++n}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  parcels.forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, ?)").run(id, level);
  db.upsertUserSave(id, JSON.stringify({ coins: 9e8, coinsCents: 9e10, coinSub: 0, walletV: 2, gems: 5, relicFragments: 900, stats: {} }));
  for (const [it, q] of Object.entries(MATS)) monuments.adjustStock('real', id, it, q, { kind: 'admin', ref: rid() });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); village.applyOwnerDecisions();
  require('../server/crops').init(); require('../server/smelting').init(); require('../server/foundryBuilding').init(); require('../server/bombs').init(); require('../server/chestKeys').init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'smelting', 'chest_keys', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #284' });
  village.applyParcelWorks(); village.applyHouseLevels();
});
test.after(() => { try { db.getDb().close(); } catch (_) {} for (const s of ['', '-wal', '-shm']) try { fs.unlinkSync(path.join(__dirname, '..', 'server', 'data', process.env.DB_FILE + s)); } catch (_) {} });

test('géométrie : quatre directions, coordonnées négatives, borne de sécurité', () => {
  const cfg = { parcelSize: 4, gridParcels: 7 }, line = [0, 1, 2, 3, 4].map(i => ({ px: 3, py: 3 - i, ordinal: i }));   // jusqu'à (3, -1)
  assert.ok(Grid.isAdjacent(line, 3, -2, 7) && Grid.isAdjacent(line, 2, -1, 7) && !Grid.isAdjacent(line, 1, -1, 7));
  assert.deepStrictEqual(Grid.splitByRing(line, 7, 4).locked.map(p => [p.px, p.py, p.ring]), [[3, -2, 5], [2, -1, 5], [4, -1, 5]], 'la maison garde le dernier mot');
  assert.deepStrictEqual(Grid.parcelOfTile(-1, -4, 4), { px: -1, py: -1 });
  const st = { parcels: line, buildings: [{ id: 1, x: 13, y: -4, w: 2, h: 2 }] };
  assert.ok(Grid.checkPlacement(cfg, st, { x: 12, y: -2, w: 3, h: 3 }).ok, 'à cheval sur l\'ancien bord');
  assert.strictEqual(Grid.checkPlacement(cfg, st, { x: 12, y: -4, w: 2, h: 2 }).reason, 'collision');
  assert.strictEqual(Grid.checkPlacement(cfg, st, { x: 11, y: -2, w: 2, h: 2 }).reason, 'not_owned');
  assert.ok(Grid.firstFreeSpot(cfg, { parcels: line.slice(4), buildings: [] }, { w: 4, h: 4, kind: 'x' }).y === -4);
  const far = [{ px: 3 - Grid.REACH, py: 3 }];
  assert.ok(!Grid.isAdjacent(far, 2 - Grid.REACH, 3, 7) && Grid.isAdjacent(far, 4 - Grid.REACH, 3, 7), 'borne explicite');
  assert.ok((2 * Grid.REACH + 1) ** 2 > 225 && Grid.REACH > 14, 'plus large que tout réglage du panel');
});

test('terrain possible : losange complet à chaque niveau, 49 au niveau 10, davantage par réglage seulement', () => {
  const ranks = [...Parcels.RANKS_199, ...Parcels.RANKS_258], st = { gridParcels: 7, maxParcels: 49, parcelRanks: ranks }, lv = village.HOUSE_LEVELS_258;
  assert.deepStrictEqual(lv.map(l => Parcels.capacity(st, { level: l.level, maxRing: l.effects.maxRing, top: 10 })), [17, 21, 25, 31, 37, 41, 45, 49], 'inchangé');
  // Même en ne visant qu'un côté : à chaque niveau, assez de voisines permises pour atteindre le maximum
  for (const [dx, dy] of Object.values(SIDES)) for (const l of lv) {
    const cap = Parcels.capacity(st, { level: l.level, maxRing: l.effects.maxRing, top: 10 }), own = [{ px: 3, py: 3, ordinal: 0 }];
    while (own.length < cap) { const o = Grid.splitByRing(own, 7, l.effects.maxRing).open.sort((a, b) => (b.px - a.px) * dx + (b.py - a.py) * dy); assert.ok(o.length, `bloqué à ${own.length} (maison ${l.level})`); own.push({ px: o[0].px, py: o[0].py, ordinal: own.length }); }
  }
  const more = { ...st, maxParcels: 61, parcelRanks: [...ranks, ...Array.from({ length: 12 }, () => ({ ...ranks.at(-1), houseLevel: 11 }))] };
  assert.strictEqual(Parcels.capacity(more, { level: 11, maxRing: 6, top: 11 }), 61);
  assert.strictEqual(Parcels.capacity(more, { level: 10, maxRing: 6, top: 11 }), 49);
});

test('décor : une rangée de forêt claire partout, brume seulement au-delà, dessin stable', () => {
  for (const parcels of [[], [{ px: 3, py: 3, ordinal: 0 }], [0, 1, 2, 3, 4, 5].map(i => ({ px: 3 - i, py: 3, ordinal: i }))]) {
    const cells = Grid.surroundings(parcels, 7, Mist.ROWS), near = [...cells.values()].filter(c => c.d === 0);
    for (const c of near) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) assert.ok((cells.get(`${c.px + x},${c.py + y}`)?.d ?? 9) <= 1, 'diagonales comprises');
    const m = Mist.mask(cells, Grid.bounds), at = (px, py) => { const v = []; for (let j = 0; j < m.H; j++) for (let i = 0; i < m.W; i++) if (m.x0 + Math.floor(i * m.w / m.W) === px && m.y0 + Math.floor(j * m.h / m.H) === py) v.push(m.a[j * m.W + i]); return v; };
    for (const c of near) assert.strictEqual(Math.max(...at(c.px, c.py)), 0, 'parcelle utile jamais voilée');
    for (const c of [...cells.values()].filter(k => k.d === 1)) { const v = at(c.px, c.py); assert.ok(v.reduce((s, k) => s + k, 0) / v.length < 60, 'première rangée lisible'); }
    for (let i = 0; i < m.W; i++) assert.ok(m.a[i] === 255 && m.a[(m.H - 1) * m.W + i] === 255, 'bord opaque : aucun raccord visible');
    assert.deepStrictEqual(Mist.mask(cells, Grid.bounds).a, m.a);
  }
  assert.ok(Mist.CLEAR >= 1);
});

test('jouer au-delà de l\'ancien bord : aménager, construire, déplacer, cultiver, dans les quatre directions', () => {
  for (const [name, [dx, dy]] of Object.entries(SIDES)) {
    const u = player(6, [0, 1, 2, 3].map(i => [3 + dx * i, 3 + dy * i])), at = { px: 3 + dx * 4, py: 3 + dy * 4 }, first = view(u), spots = v => JSON.stringify(v.buildings.map(b => [b.id, b.type, b.x, b.y, b.w, b.h, b.level])), house = spots(first), old = JSON.stringify(first.parcels);
    assert.ok(first.buyable.some(p => p.px === at.px && p.py === at.py), `${name} : proposée`);
    const body = { ...at, version: first.nextParcel.version, requestId: rid(), expectRev: first.rev };
    village.buyParcel(u, body); village.buyParcel(u, body);                                                                  // même envoi, deux fois
    err(() => village.buyParcel(u, { ...body, requestId: rid() }), 'stale');                                                 // deuxième appareil resté sur l'ancienne vue
    err(() => village.buyParcel(u, { ...at, requestId: rid() }), 'parcel_busy');
    assert.strictEqual(view(u).parcelWorks.length, 1);
    clock += first.nextParcel.durationSec * 1000 - 1; assert.strictEqual(view(u).parcels.length, 4, '1 ms avant');
    clock += 1; let v = view(u);
    assert.deepStrictEqual([v.parcels.length, v.parcelWorks.length, v.parcels.at(-1).px, v.parcels.at(-1).py, v.parcels.at(-1).ordinal], [5, 0, at.px, at.py, 4]);
    assert.strictEqual(JSON.stringify(v.parcels.slice(0, 4)), old, 'parcelles existantes intactes'); assert.strictEqual(spots(v), house, 'maison immobile');
    err(() => village.buyParcel(u, { px: 3 + dx * 5, py: 3 + dy * 5, requestId: rid() }), 'house_level');                     // distance 5 : maison 8, comme avant
    const x = at.px * 4, y = at.py * 4, id = village.build(u, { type: 'artisanat', x, y, requestId: rid() }).building?.id ?? view(u).buildings.find(b => b.type === 'artisanat').id;
    village.move(u, { buildingId: id, x: x + 2, y: y + 2, requestId: rid() });
    v = view(u); const b = v.buildings.find(k => k.id === id); assert.deepStrictEqual([b.x, b.y], [x + 2, y + 2]);
    assert.ok(village.visitView(u).parcels.some(p => p.px === at.px && p.py === at.py), 'visible par un ami');
    village.move(u, { buildingId: id, x: 3 * 4 + dx * 4, y: 3 * 4 + dy * 4, requestId: rid() });
    c().prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms)
      VALUES ('real', ?, ?, ?, 'ble', 'graine_ble', 'ble', 1, ?, 1, ?, ?)`).run(u, at.px, at.py, HOUR, clock, clock);
    err(() => village.move(u, { buildingId: id, x, y, requestId: rid() }), 'crop');
    assert.ok(view(u).crops.plots.some(p => p.px === at.px && p.py === at.py), `${name} : culture à sa place`);
  }
});

test('ancienne partie : rien n\'est réécrit au démarrage ; au-delà de 49 par réglage, sans toucher au plafond en place', () => {
  const near = []; for (let y = -3; y <= 9; y++) for (let x = -3; x <= 9; x++) near.push([x, y]);
  near.sort((a, b) => Grid.ringOf({ px: 3, py: 3 }, ...a) - Grid.ringOf({ px: 3, py: 3 }, ...b));
  const u = player(10, near.slice(0, 49)), rows = () => JSON.stringify([c().prepare('SELECT * FROM village_parcels ORDER BY rowid').all(), c().prepare('SELECT * FROM village_buildings ORDER BY id').all()]);
  village.init(); const before = rows();   // graines des parcelles tirées une fois (#136)
  village.init(); assert.strictEqual(rows(), before);
  const s = village.settings(); assert.deepStrictEqual([s.maxParcels, s.gridParcels, view(u).nextParcel], [49, 7, null]);
  village.updateSettings({ maxParcels: 61, parcelRanks: [...s.parcelRanks, ...Array.from({ length: 12 }, () => ({ ...s.parcelRanks.at(-1) }))] });
  const v = view(u), p = v.buyable[0]; assert.ok(p && v.nextParcel && v.house.lands.max === 61);
  village.buyParcel(u, { px: p.px, py: p.py, version: v.nextParcel.version, requestId: rid() });
  village.updateSettings({ maxParcels: 49, parcelRanks: s.parcelRanks }); clock += 48 * HOUR;
  assert.strictEqual(view(u).parcels.length, 50, 'chantier payé conservé');
  assert.throws(() => village.updateSettings({ maxParcels: 226 }), e => e.code === 'bad_setting');
});
