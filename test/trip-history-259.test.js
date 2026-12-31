/**
 * #259 — historique des sorties et fiche de retour : provenance exacte de chaque ressource (base, sacoches, niveau, graine garantie), quantités versées = inventaire,
 * anciennes sorties sans détail, aventures, sorties exclusives, essais exclus, fiche lue indépendante du crédit, deux appareils, pages et filtres jusqu'à 500 Diglings.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-trips-259-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const training = require('../server/training');
const adventures = require('../server/adventures');
const trips = require('../server/tripHistory');

const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), MIN = 60_000;
const real = Date.now; let clock = Date.parse('2026-12-31T10:00:00Z'), seq = 0;
const stock = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const player = () => Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`t259_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
function digling(u, { species = 'mousselin', level = 1, isTest = 0 } = {}) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?, ?, ?)`).run(cu, crypto.randomUUID(), species, u, u, isTest, level, level > 1 ? 20 * (level - 1) + 5 * (level - 1) * (level - 2) : 0);
  return cu;
}
let craft = 0;
const wear = (u, cu, item, slot = 'sacoche') => c().prepare('INSERT INTO leather_gear (user_id, item, slot, craft_id, creature_uuid) VALUES (?, ?, ?, ?, ?)').run(u, item, slot, ++craft, cu);
const depart = (u, cu, zoneId = 'lisiere', rand = () => 0) => explore.depart(u, { creatureUuid: cu, zoneId, requestId: rid() }, { rand }).result;
const claim = (u, cu, requestId = rid()) => explore.claim(u, { creatureUuid: cu, requestId }).result;
const trip = (u, cu, zone, rand) => { c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu); depart(u, cu, zone, rand); clock += 40 * MIN; return claim(u, cu); };
const row = (u, cu) => trips.history(u, { creature: cu }).trips[0];
const line = (t, item) => t.loot.find(l => l.item === item);
/** Ligne passée, telle qu'une ancienne version l'a laissée. */
function past(u, cu, { params, loot, kind = 'expedition', zone = 'lisiere', at = clock, isTest = 0, status = 'claimed' }) {
  const id = Number(c().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, status, started_ms, ends_ms, stamina_cost, loot, params, claimed_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 10, ?, ?, ?)`)
    .run(crypto.randomUUID(), u, cu, isTest, kind, zone, status, at - 31 * MIN, at - MIN, JSON.stringify(loot), JSON.stringify(params), at).lastInsertRowid);
  if (status === 'claimed') for (const [i, q] of Object.entries(loot)) c().prepare('INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (?, ?, ?, ?, ?, ?)').run(u, id, i, q, isTest, isTest ? 0 : 1);
  return id;
}

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); creatures.init(); explore.init(); adventures.init();
  for (const k of ['inventory', 'village', 'creatures', 'leather', 'training', 'adventures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #259' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170')); explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, forage: { enabled: true }, go: 'GO', note: 'test #259' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data); Object.assign(d.forage.public, { enabled: true, openedAt: '2026-12-26T14:40:31.667Z' }); c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205'));
});
test.after(() => { Date.now = real; });

test('bois de base, sacoche, niveau : chaque +1 est versé une fois et nommé', () => {
  const u = player(), plain = digling(u), bag = digling(u), lvl = digling(u, { level: 4 }), both = digling(u, { level: 4 });
  wear(u, bag, 'sacoche_recolte'); wear(u, both, 'sacoche_recolte');
  let before = 0;
  const go = cu => { const r = trip(u, cu), t = row(u, cu), w = line(t, 'bois'); assert.strictEqual(stock(u, 'bois') - before, w.qty, 'inventaire = historique'); assert.strictEqual(r.loot.bois, w.qty); before = stock(u, 'bois'); assert.strictEqual(w.base + w.parts.reduce((a, p) => a + p.qty, 0), w.qty); return [t, w]; };
  let [t, w] = go(plain); assert.deepStrictEqual([w.qty, w.base, w.parts, t.detail, t.level], [2, 2, [], true, 1]);
  assert.ok(t.loot.length > 1, 'pierre ou granite et trouvailles, de base'); assert.strictEqual(t.xp, 5); assert.ok(t.durationMs > 25 * MIN && t.durationMs <= 30 * MIN, 'durée réelle, vitesse du Digling comprise');
  [t, w] = go(bag); assert.deepStrictEqual([w.qty, w.base, w.parts], [3, 2, [{ k: 'bag', id: 'sacoche_recolte', qty: 1 }]]); assert.deepStrictEqual(t.bags, ['sacoche_recolte']);
  [t, w] = go(lvl); assert.deepStrictEqual([w.qty, w.base, w.parts], [3, 2, [{ k: 'level', level: 4, qty: 1 }]]);
  [t, w] = go(both); assert.deepStrictEqual([w.qty, w.base, w.parts.map(p => p.k).sort()], [4, 2, ['bag', 'level']]);
  // Équipement retiré ensuite : le passé ne change pas
  c().prepare('UPDATE leather_gear SET creature_uuid = NULL WHERE creature_uuid = ?').run(both); assert.strictEqual(line(row(u, both), 'bois').parts.length, 2);
  assert.strictEqual(trips.history(u, { item: 'bois' }).totals[0].qty, stock(u, 'bois'), 'total du filtre = stock reçu');
});

test('deux sacoches : une trouvaille améliorée, une sacoche sans effet dite comme telle', () => {
  const P = { mode: 'normal', rev: 3, level: 2, load: 5, yield: [{ id: 'sacoche_recolte', pct: 0, gear: 1, items: ['bois'], qty: 1, load: 2, flat: { bois: 1 } }, { id: 'poche_graines', pct: 0, gear: 2, items: ['graine_ble'], qty: 1, chance: 25, load: 3 }] };
  const u = player(), d = digling(u); past(u, d, { params: P, loot: { bois: 5, pierre: 2 } }); let t = row(u, d);
  assert.deepStrictEqual([t.idle, line(t, 'pierre').base, line(t, 'pierre').parts, t.load], [['poche_graines'], 2, [], 5]);
  P.yield[1].flat = { graine_ble: 1 }; clock += MIN; past(u, d, { params: P, loot: { bois: 3, graine_ble: 2 } }); t = row(u, d);
  assert.deepStrictEqual([t.idle, line(t, 'graine_ble')], [[], { item: 'graine_ble', qty: 2, base: 1, parts: [{ k: 'bag', id: 'poche_graines', qty: 1 }] }]);
  assert.strictEqual(trips.history(u, { item: 'seeds' }).count, 1); assert.deepStrictEqual(trips.history(u, { item: 'seeds' }).totals, [{ item: 'graine_ble', qty: 2 }]);
});

test('graine garantie : nommée, jamais attribuée à une sacoche', () => {
  const b = trips.breakdown([{ item: 'bois', qty: 2 }, { item: 'graine_roncier', qty: 1 }], { yield: [] }, 'graine_roncier');
  assert.deepStrictEqual(b.lines[1], { item: 'graine_roncier', qty: 1, base: 0, parts: [{ k: 'sure', qty: 1 }] });
});

test('ancien rapport ou chiffres incohérents : total montré, détail indisponible, jamais recomposé', () => {
  const u = player(), d = digling(u); wear(u, d, 'sacoche_recolte');
  past(u, d, { params: { mode: 'normal' }, loot: { bois: 3 } }); const t = row(u, d);
  assert.strictEqual(t.detail, false); assert.deepStrictEqual(t.loot, [{ item: 'bois', qty: 3 }]); assert.ok(!t.level && !t.bags, 'ni niveau ni sacoche supposés');
  assert.strictEqual(trips.breakdown([{ item: 'bois', qty: 1 }], { yield: [{ id: 'x', pct: 0, gear: 1, flat: { bois: 2 } }] }).detail, false);
  assert.strictEqual(trips.breakdown([{ item: 'bois', qty: 3 }], { yield: [{ id: 'x', pct: 10 }] }).detail, false, 'pourcentage : non décomposable');
});

test('exclus : essais, sorties en cours ou annulées, autres joueurs ; aucune lecture ne crédite', () => {
  const u = player(), d = digling(u), o = player(), od = digling(o), p = { mode: 'normal', yield: [] };
  past(u, d, { params: { mode: 'test' }, loot: { bois: 9 }, isTest: 1 }); past(u, d, { params: p, loot: { bois: 9 }, status: 'cancelled' }); past(o, od, { params: p, loot: { bois: 9 } });
  depart(u, d); const n = c().prepare('SELECT COUNT(*) n FROM inventory_ledger').get().n, h = trips.history(u);
  assert.deepStrictEqual([h.count, h.trips, h.totals, h.since, h.filters.items], [0, [], [], null, []]);
  assert.strictEqual(trips.history(u, { creature: od }), null, 'Digling d\'un autre : introuvable'); assert.strictEqual(trips.history(o, { creature: d }), null);
  for (let i = 0; i < 5; i++) { trips.history(u); trips.recap(u); trips.audit(); } assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM inventory_ledger').get().n, n);
});

test('sortie exclusive et aventure : distinguées, aucun butin fictif', () => {
  const u = player(), d = digling(u, { species: 'givrelutin' }), w = require('../server/creatureWorlds').WORLDS[0], res = w.resources[0].id;
  past(u, d, { params: { mode: w.id, yield: [] }, loot: { [res]: 1, bois: 2 }, zone: w.zones[0].id }); let t = row(u, d);
  assert.strictEqual(t.kind, 'special'); assert.deepStrictEqual([line(t, res).only, line(t, 'bois').only, t.world], [true, undefined, w.names]);
  const a = digling(u); adventures.depart(u, { creatureUuid: a, requestId: rid() }, { rand: () => 0 });
  const e = c().prepare("SELECT ends_ms FROM creature_explorations WHERE creature_uuid = ?").get(a); clock = e.ends_ms - 1; assert.strictEqual(trips.recap(u).readyCount, 0); clock++;
  let r = trips.recap(u); assert.strictEqual(r.readyCount, 1); assert.deepStrictEqual([r.ready[0].kind, r.ready[0].place], ['adventure', undefined], 'lieu inconnu tant qu\'il n\'est pas découvert');
  assert.strictEqual(trips.collect(u, { requestId: rid() }).claimed, 1); r = trips.recap(u); t = r.trips[0];
  assert.deepStrictEqual([t.kind, t.loot, t.xp, !!t.place.names.fr], ['adventure', undefined, undefined, true]);
  trips.seen(u, { trips: [t.uuid] }); assert.ok(adventures.playerView(u).places.every(p => !p.isNew), 'lu dans la fiche = lu dans Exploration');
});

test('fiche de retour : prêt sans rien dévoiler, récolte unique sur deux appareils, lecture à part du crédit', () => {
  const u = player(), l = [digling(u), digling(u), digling(u)]; l.forEach(d => depart(u, d));
  let r = trips.recap(u); assert.deepStrictEqual([r.readyCount, r.trips.length], [0, 0]); assert.ok(r.nextMs > 0 && r.nextMs <= 30 * MIN);
  clock += 30 * MIN; r = trips.recap(u); assert.deepStrictEqual([r.readyCount, r.trips.length, r.nextMs], [3, 0, null]); assert.ok(!JSON.stringify(r.ready).includes('loot') && !Object.keys(r.items).length, 'butin caché avant la récolte');
  assert.strictEqual(stock(u, 'bois'), 0, 'rien versé avant'); const key = rid();
  assert.strictEqual(trips.collect(u, { requestId: key }).claimed, 3); const got = stock(u, 'bois'); assert.strictEqual(got, 6);
  assert.strictEqual(trips.collect(u, { requestId: key }).claimed, 0); assert.strictEqual(trips.collect(u, { requestId: rid() }).claimed, 0); assert.strictEqual(stock(u, 'bois'), got, 'aucun double versement');
  r = trips.recap(u); assert.strictEqual(r.trips.length, 3, 'une seule fiche groupée, encore là après un rechargement');
  assert.throws(() => trips.collect(u, { requestId: '!' }), e => e.code === 'bad_request_id');
  const ids = r.trips.map(t => t.uuid); assert.strictEqual(trips.seen(player(), { trips: ids }).seen, 0, 'un autre joueur ne lit rien'); assert.strictEqual(trips.recap(u).trips.length, 3);
  assert.strictEqual(trips.seen(u, { trips: ids }).seen, 3); assert.strictEqual(trips.seen(u, { trips: ids }).seen, 0); assert.strictEqual(trips.recap(u).trips.length, 0); assert.strictEqual(trips.history(u).count, 3); assert.strictEqual(stock(u, 'bois'), got);
  const old = player(); past(old, digling(old), { params: { mode: 'normal', yield: [] }, loot: { bois: 2 } }); assert.strictEqual(trips.recap(old).trips.length, 0, 'une sortie d\'avant cette version n\'ouvre aucune fiche');
});

test('échec pendant le crédit : ni butin, ni fiche', () => {
  const u = player(), d = digling(u); depart(u, d); clock += 31 * MIN; const adj = monuments.adjustStock; monuments.adjustStock = () => { throw new Error('panne'); };
  try { assert.throws(() => claim(u, d), /panne/); } finally { monuments.adjustStock = adj; }
  assert.deepStrictEqual([trips.recap(u).readyCount, trips.recap(u).trips.length], [1, 0]); claim(u, d); assert.strictEqual(trips.recap(u).trips.length, 1);
});

test('50, 200 et 500 Diglings : pages sans trou ni doublon, filtres, requêtes bornées', () => {
  for (const n of [50, 200, 500]) {
    const u = player(), base = clock, p = { mode: 'normal', rev: 3, level: 1, yield: [] };
    db.runTransaction(() => { for (let i = 0; i < n; i++) past(u, digling(u), { params: p, loot: i % 10 ? { bois: 2 } : { bois: 2, graine_ble: 1 }, zone: i % 2 ? 'lisiere' : 'rives_lac', at: base - Math.floor(i / 3) * 3_600_000 }); });
    const seen = new Set(); let before, pages = 0; do { const h = trips.history(u, { before }); assert.ok(h.trips.length <= trips.PAGE); h.trips.forEach(t => { assert.ok(!seen.has(t.uuid)); seen.add(t.uuid); }); before = h.next; pages++; } while (before);
    assert.deepStrictEqual([seen.size, pages], [n, Math.ceil(n / trips.PAGE)]);
    const h = trips.history(u); assert.strictEqual(h.filters.creatures.length, n); assert.strictEqual(Object.keys(h.diglings).length, n); assert.strictEqual(h.totals.find(x => x.item === 'bois').qty, 2 * n);
    assert.strictEqual(trips.history(u, { zone: 'lisiere' }).count, n / 2); assert.strictEqual(trips.history(u, { item: 'graine_ble' }).count, n / 10); assert.strictEqual(trips.history(u, { days: 1 }, base).count, Math.min(n, 75));
  }
  const plan = c().prepare("EXPLAIN QUERY PLAN SELECT e.* FROM creature_explorations e WHERE e.test = 0 AND e.status = 'claimed' AND e.user_id = ? ORDER BY e.claimed_ms DESC, e.id DESC LIMIT 13").all(1).map(r => r.detail).join(' ');
  assert.match(plan, /idx_creature_expl_claimed/); assert.doesNotMatch(plan, /TEMP B-TREE/);
});

test('diagnostic : accord butin / inventaire, écart signalé sans correction', () => {
  const before = trips.audit(), u = player(), d = digling(u); wear(u, d, 'sacoche_recolte'); trip(u, d); let a = trips.audit();
  assert.strictEqual(a.oddCount, before.oddCount, 'un vrai retour concorde'); assert.strictEqual(a.bonus.bag.n, before.bonus.bag.n + 1);
  past(u, d, { params: { mode: 'normal', yield: [] }, loot: { bois: 4 } }); a = trips.audit(); assert.strictEqual(a.oddCount, before.oddCount + 1); assert.match(a.odd[0].why, /aucun mouvement/); assert.ok(!JSON.stringify(a).includes('t259_'));
});

test('schéma rejouable, textes complets dans les cinq langues, fichiers chargés', () => {
  trips.init(); trips.init();
  const T = require('../public/js/trips')._txt, k = Object.keys(T.fr).sort(), v = s => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), k, l); for (const x of k) assert.strictEqual(v(T[l][x]), v(T.fr[x]), `${l}.${x}`); }
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8'); assert.ok(html.includes('js/trips.js') && html.includes('css/trips.css'));
});
