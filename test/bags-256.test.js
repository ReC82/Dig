/**
 * #256 — deux sacoches par Digling : deux emplacements, troisième et doublon refusés, base elle-même gardienne, ancienne sacoche et sorties en cours intactes, paliers
 * de l'atelier, rôle de chaque modèle, rien sans ressource obtenue, une seule fois et jamais deux bonus sur la même ressource, chance de graine inchangée, charge et
 * vitesse exactes, mêmes durées partout, monde exclusif et aventure inchangés, réglages et aperçu, essai isolé, textes et images.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-bags-256-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const Assets = require('../public/js/villageAssets');

const MIN = 60_000, ITEM = 'sacoche_recolte', PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
let offset = 0, seq = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(u).map(r => [r.item, r.qty]));
const RICH = { bois: 90, roseau: 40, pierre: 90, cuir: 20, soie: 10, planche_bois: 8, lingot_fer: 4, granite: 40, gres: 30 };
function player({ mats = RICH, coins = 50_000, workshop = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`m256_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(u, 'maison', 12, 4, 4); if (workshop) b.run(u, leather.TYPE, 16, 2, 2);
  return u;
}
function digling(u, species = 'mousselin', isTest = false) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species, u, u, isTest ? 1 : 0);
  return cu;
}
const start = (u, body = {}) => leather.start(u, { item: ITEM, requestId: rid(), ...body });
const collect = (u, body = {}) => leather.collect(u, { requestId: rid(), ...body });
const make = (u, n = 1) => { for (let i = 0; i < n; i++) { start(u); travel(21 * MIN); collect(u); } };
const wear = (u, cu, item = ITEM, body = {}) => leather.equip(u, { creatureUuid: cu, item, requestId: rid(), ...body });
const counts = u => leather.counts(u)[ITEM];
const L = leather, give = (u, item) => { const id = Number(c().prepare("INSERT INTO leather_gear (user_id, item, slot, craft_id) VALUES (?, ?, 'sacoche', ?)").run(u, item, 500_000 + ++seq).lastInsertRowid); return id; };
/** Un refus ne modifie rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([stock(u), db.getUserSave(u).data, ...['leather_gear', 'leather_crafts', 'leather_gear_log'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]), b = pic();
  err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const rest = cu => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const wearIn = (u, cu, item, slot) => L.equip(u, { creatureUuid: cu, item, slot, requestId: rid() });
const away = cu => { const e = c().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(cu); return e && { ...e, ms: e.ends_ms - e.started_ms, params: JSON.parse(e.params), loot: JSON.parse(e.loot) }; };
const go = (u, cu, zoneId, rand = () => 0) => { rest(cu); explore.depart(u, { creatureUuid: cu, zoneId, requestId: rid() }, { rand }); return away(cu); };
const back = (u, cu) => { travel(40 * MIN); return explore.claim(u, { creatureUuid: cu, requestId: rid() }).result; };
const slots = cu => L.slotOf(cu).slots;
/** Tirage reproductible : même graine, même suite. */
const dice = seed => n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); creatures.init(); explore.init();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #256' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, forage: { enabled: true }, go: 'GO', note: 'test #256' });
  // Barème de production (#170, #205) : trouvailles naturelles publiques, expéditions de 30 min
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z';
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
});
test.after(() => { Date.now = realNow; });

test('migration : ancienne base, sacoche portée gardée en 1, emplacement 2 libre, garde-fous de la base', () => {
  const a = digling(player()), u = c().prepare('SELECT owner_id FROM creatures WHERE uuid = ?').get(a).owner_id, id = give(u, ITEM);
  L.applyOwnerDecisions();
  // Base d'avant #256 : garde-fou qui interdit de changer d'emplacement, pas d'index par modèle
  c().exec(`DROP TRIGGER trg_leather_gear_identity; DROP TRIGGER trg_leather_gear_slot; DROP INDEX idx_leather_gear_model;
    CREATE TRIGGER trg_leather_gear_identity BEFORE UPDATE OF user_id, item, slot, craft_id ON leather_gear BEGIN SELECT RAISE(ABORT, 'ancien'); END`);
  c().prepare('UPDATE leather_gear SET creature_uuid = ? WHERE id = ?').run(a, id);
  const before = c().prepare('SELECT * FROM leather_gear').all();
  L.init(); L.init();
  assert.deepStrictEqual(c().prepare('SELECT * FROM leather_gear').all(), before, 'aucune ligne modifiée');
  assert.deepStrictEqual(slots(a), [ITEM, null]);
  // Un retour à l'ancien code relance ses CREATE … IF NOT EXISTS : rien n'échoue, rien n'est recréé
  c().exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_leather_gear_worn ON leather_gear (creature_uuid, slot) WHERE creature_uuid IS NOT NULL;
    CREATE TRIGGER IF NOT EXISTS trg_leather_gear_identity BEFORE UPDATE OF user_id, item, slot, craft_id ON leather_gear BEGIN SELECT RAISE(ABORT, 'ancien'); END`);
  give(u, 'filet_insectes'); wear(u, a, 'filet_insectes'); assert.deepStrictEqual(slots(a), [ITEM, 'filet_insectes']);
  const other = give(u, ITEM), set = (sql, ...x) => () => c().prepare(sql).run(...x);
  assert.throws(set("UPDATE leather_gear SET creature_uuid = ?, slot = 'sacoche_3' WHERE id = ?", a, other), /Emplacement inconnu/);
  assert.throws(set("UPDATE leather_gear SET creature_uuid = ? WHERE id = ?", a, other), /UNIQUE/);
  assert.throws(set("UPDATE leather_gear SET item = 'grande_besace' WHERE id = ?", other), /nature/);
});

test('deux emplacements : troisième et doublon refusés, échange, retrait, rejeu ; une sacoche n\'est jamais sur deux Diglings', () => {
  const u = player(), a = digling(u), b = digling(u, 'givrelutin'); for (const i of [ITEM, ITEM, 'filet_insectes', 'grande_besace']) give(u, i);
  const k = rid(); wear(u, a, ITEM, { requestId: k }); assert.strictEqual(wear(u, a, ITEM, { requestId: k }).duplicate, true);
  refused(u, () => wear(u, a), 'gear_same'); refused(u, () => wearIn(u, a, ITEM, 2), 'gear_same');
  assert.deepStrictEqual(wear(u, a, 'filet_insectes').result, { item: 'filet_insectes', slot: 2, removed: null });
  refused(u, () => wear(u, a, 'grande_besace'), 'gear_full');
  refused(u, () => wear(u, b, 'filet_insectes'), 'gear_none');   // portée par un autre : jamais prise
  for (const slot of [0, 3, '1', null]) refused(u, () => wearIn(u, a, 'grande_besace', slot), 'bad_slot');
  assert.deepStrictEqual(wearIn(u, a, 'grande_besace', 1).result, { item: 'grande_besace', slot: 1, removed: ITEM }); assert.deepStrictEqual(slots(a), ['grande_besace', 'filet_insectes']);
  wear(u, b); assert.deepStrictEqual(slots(b), [ITEM, null], 'un Digling d\'événement porte aussi deux sacoches');
  wearIn(u, a, null, 1); assert.deepStrictEqual(slots(a), [null, 'filet_insectes']); refused(u, () => wearIn(u, a, null, 1), 'gear_none');
  wear(u, a, 'grande_besace'); assert.deepStrictEqual(slots(a), ['grande_besace', 'filet_insectes'], 'premier emplacement libre');
  wear(u, a, null); wear(u, a, null); assert.deepStrictEqual(slots(a), [null, null]); refused(u, () => wear(u, a, null), 'gear_none');
  assert.ok(c().prepare('SELECT slot FROM leather_gear WHERE user_id = ? AND creature_uuid IS NULL').all(u).every(r => r.slot === 'sacoche'));
  wear(u, a, 'grande_besace'); wear(u, a, 'filet_insectes'); go(u, a, 'lisiere');
  for (const f of [() => wearIn(u, a, null, 2), () => wearIn(u, a, ITEM, 1)]) refused(u, f, 'gear_away');
  explore.retireForCreature(a); assert.deepStrictEqual([L.counts(u).grande_besace, L.counts(u).filet_insectes], [{ owned: 1, free: 1 }, { owned: 1, free: 1 }], 'les deux reviennent');
});

test('atelier : trois paliers, recettes du barème, modèle fermé refusé sans débit ; la première recette n\'a pas changé', () => {
  const u = player(), lvl = n => c().prepare('UPDATE village_buildings SET level = ? WHERE user_id = ? AND type = ?').run(n, u, L.TYPE), view = () => village.playerView(u).leather;
  assert.deepStrictEqual(L.settings().recipes[ITEM], { enabled: true, minutes: 20, materials: { bois: 6, roseau: 3 }, qty: 1, chance: 100, load: 2, tier: 1 });
  assert.deepStrictEqual(village.levels(L.TYPE).map(r => [r.level, r.effects.tier]), [[1, 1], [2, 2], [3, 3]]);
  const open = () => view().items.filter(i => !i.locked).length; assert.strictEqual(open(), 4);
  refused(u, () => start(u, { item: 'poche_graines' }), 'leather_locked'); assert.strictEqual(view().items.find(i => i.id === 'poche_graines').needLevel, 2);
  for (const i of view().items.filter(x => x.tier === 1)) assert.ok(!('cuir' in i.materials) && !('soie' in i.materials), 'débutant : bois et roseaux seulement');
  for (const [level, item, n] of [[2, 'poche_graines', 8], [3, 'grande_besace', 12]]) {
    lvl(level); assert.strictEqual(open(), n); const before = stock(u), r = L.settings().recipes[item]; start(u, { item });
    for (const [m, q] of Object.entries(r.materials)) assert.strictEqual(before[m] - (stock(u)[m] ?? 0), q, m);
    travel(r.minutes * MIN - 900); refused(u, () => collect(u), 'leather_wait'); travel(900); collect(u); assert.strictEqual(L.counts(u)[item].free, 1);
  }
  for (const x of Object.values(L.DEFAULTS.recipes)) assert.ok(x.minutes >= 15 && x.minutes <= 45);
  // Amélioration réelle du bâtiment par le moteur commun du village
  const w = player(), b = village.playerView(w).buildings.find(x => x.type === L.TYPE); assert.strictEqual(b.maxLevel, 3);
  village.upgrade(w, { buildingId: b.id, requestId: rid() }); travel(31 * MIN); village._setNow && village._setNow(() => Date.now()); assert.strictEqual(village.playerView(w).buildings.find(x => x.type === L.TYPE).level, 2);
});

test('rôle de chaque modèle : +n sur une seule ressource visée, réellement obtenue ; rien d\'obtenu = rien ajouté', () => {
  for (const it of L.ITEMS) {
    const [src] = L.sourceOf(it.id, 1), r = L.settings().recipes[it.id], all = Object.fromEntries(it.items.map(i => [i, 1]));
    const out = explore.applyYield(all, L.resolve([src], all, () => 0)); assert.strictEqual(Object.values(out).reduce((a, q) => a + q, 0) - it.items.length, r.qty, it.id);
    assert.ok(Object.keys(out).every(i => it.items.includes(i)), `${it.id} : aucune ressource nouvelle`);
    const none = { croc: 1, corne: 1, graine_lampiole: 1, graine_airelle: 1, graine_racine_doree: 1, cristal_givre: 1 }; assert.deepStrictEqual(explore.applyYield(none, L.resolve([src], none, () => 0)), none, `${it.id} : rien de visé, rien ajouté`);
  }
  const F = require('../server/creatureForage'); assert.ok(L.ITEMS.every(i => i.items.every(x => !F.RARE_SEEDS.has(x) && !['croc', 'corne'].includes(x) && (x === 'bois' || F.isNatural(x) || explore.BUILD_ITEMS.has(x)))));
});

test('jamais deux bonus sur la même ressource : la meilleure compte ; deux trouvailles différentes servent les deux', () => {
  const flat = (bags, loot, rand = () => 0) => Object.fromEntries(L.resolve(bags.flatMap((b, i) => L.sourceOf(b, i + 1)), loot, rand).map(x => [x.id, x.flat ?? null]));
  assert.deepStrictEqual(flat([ITEM, 'grande_besace'], { bois: 3 }), { [ITEM]: null, grande_besace: { bois: 2 } });
  assert.deepStrictEqual(flat(['sac_trappeur', 'grand_trappeur'], { cuir: 1 }), { sac_trappeur: null, grand_trappeur: { cuir: 2 } });
  assert.deepStrictEqual(flat(['sac_trappeur', 'grand_trappeur'], { cuir: 1, viande: 1 }), { sac_trappeur: { viande: 1 }, grand_trappeur: { cuir: 2 } });
  for (const r of [0, 1]) assert.deepStrictEqual(flat(['filet_insectes', 'grand_recolte'], { insectes: 1, herbes: 1 }, () => r), { filet_insectes: { insectes: 1 }, grand_recolte: { herbes: 2 } }, 'la grande laisse à la petite ce qu\'elle seule vise');
  const u = player(), a = digling(u), bare = go(u, a, 'lisiere').loot; back(u, a); give(u, ITEM); give(u, 'grande_besace'); wear(u, a); wear(u, a, 'grande_besace');
  const e = go(u, a, 'lisiere'); assert.deepStrictEqual(e.loot, { ...bare, bois: bare.bois + 2 });
  assert.deepStrictEqual(back(u, a).gear, [{ item: ITEM, bonus: {} }, { item: 'grande_besace', bonus: { bois: 2 } }]);
});

test('tirage inchangé : même suite aléatoire, même butin de base ; graines : même découverte, +1 dans un quart des cas', () => {
  const u = player(), a = digling(u); let seen = 0;
  give(u, 'sacoche_cueilleur'); give(u, 'poche_graines');
  const bags = ['sacoche_cueilleur', 'poche_graines'].flatMap((b, i) => L.sourceOf(b, i + 1)), N = 1200; let bare = 0, found = 0, extra = 0;
  for (let i = 0; i < N; i++) {
    const x = explore.trialTrip('mousselin', [], dice(i), 'lisiere', 90), y = explore.trialTrip('mousselin', bags, dice(i), 'lisiere', 90), seed = o => Object.entries(o).filter(([k]) => /^graine_/.test(k)).reduce((n, [, q]) => n + q, 0);
    assert.deepStrictEqual(Object.keys(y.loot).sort(), Object.keys(x.loot).sort(), 'aucune ressource nouvelle, aucun jet de plus');
    for (const [k, q] of Object.entries(x.loot)) assert.ok(y.loot[k] - q === 0 || y.loot[k] - q === 1);
    if (seed(x.loot)) { bare++; if (seed(y.loot)) found++; extra += seed(y.loot) - seed(x.loot); } else assert.strictEqual(seed(y.loot), 0);
    if (Object.keys(x.loot).some(k => ['baies', 'herbes'].includes(k))) seen++;
  }
  assert.ok(bare > 900 && found === bare && seen > 0); assert.ok(Math.abs(extra / bare - 0.25) < 0.05, `${extra}/${bare}`);
  wear(u, a, 'poche_graines'); const with_ = explore.creatureState({ uuid: a }, u).zones.map(z => z.forage.seedChancePct); wear(u, a, null);
  assert.deepStrictEqual(explore.creatureState({ uuid: a }, u).zones.map(z => z.forage.seedChancePct), with_);
});

test('charge et vitesse : exemples du ticket, plafond 12 %, plancher 25 min ; mêmes durées au départ, sur la fiche et dans les destinations', () => {
  const T = require('../server/diglingStats').tripMs, B = 30 * MIN, s = ms => ms / 1000;
  assert.deepStrictEqual([0, 2, 6, 12].map(l => s(T(B, 0, l))), [1800, 1836, 1908, 2016]); assert.strictEqual(T(B, 100, 12), 25 * MIN); assert.strictEqual(s(T(B, 5, 6)), Math.round(1800 * 1.06 / 1.05));
  const u = player(), a = digling(u), sp = creatures.speciesView('mousselin', false), v = require('../server/diglingStats').speedAt(sp, 1), D = l => T(B, v, l), facts = () => explore.tripFacts(a), same = ms => { const st = explore.creatureState({ uuid: a }, u); assert.deepStrictEqual([st.rules.durationMs, st.rules.byLoad[st.next?.load ?? 0], facts().ms], [ms, ms, ms]); const e = go(u, a, 'rives_lac'); assert.strictEqual(e.ms, ms); return e; };
  let e = same(D(0)); assert.ok(!('load' in e.params), 'sans sacoche : sortie identique à avant'); back(u, a);
  for (const i of [ITEM, 'filet_insectes', 'sacoche_peche', 'grande_besace', 'grand_recolte', 'grand_trappeur']) give(u, i);
  wear(u, a); e = same(D(2)); assert.strictEqual(e.params.load, 2); back(u, a);
  wearIn(u, a, 'filet_insectes', 1); wear(u, a, 'sacoche_peche'); same(D(6)); back(u, a);
  wearIn(u, a, 'grande_besace', 1); wearIn(u, a, 'grand_recolte', 2); e = same(D(12)); assert.deepStrictEqual(facts().gear.bags.map(b => [b.item, b.qty]), [['grande_besace', 2], ['grand_recolte', 2]]); assert.deepStrictEqual(facts().bonus, { bois: 2 });
  // En route : réglages changés, rien ne bouge ; la trouvaille reste cachée jusqu'au retour, le bois garanti est dit
  L.updateSettings({ maxLoad: 5, recipes: { grande_besace: { qty: 5, load: 1 } } }); const st = explore.creatureState({ uuid: a }, u).current;
  assert.deepStrictEqual([st.durationMs, st.load, st.gear, st.loot], [D(12), 12, [{ item: 'grande_besace', bonus: { bois: 2 } }, { item: 'grand_recolte', bonus: {}, wait: true }], undefined]);
  const r = back(u, a); assert.strictEqual(r.gear[0].bonus.bois, 2); assert.deepStrictEqual(Object.keys(r.gear[1]), ['item', 'bonus']);
  assert.strictEqual(explore.tripFacts(a).ms, D(5)); L.updateSettings({ maxLoad: 12, recipes: { grande_besace: { qty: 2, load: 6 } } });
  assert.strictEqual(c().prepare('SELECT stamina_cost FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC').get(a).stamina_cost, 10, 'énergie inchangée');
});

test('sortie partie avant #256 : butin, durée et ligne de sacoche inchangés', () => {
  const u = player(), a = digling(u), b = digling(u), { id, ms, params, loot: _, ...e } = go(u, b, 'lisiere'), p = { ...params, yield: [{ id: ITEM, pct: 0, flat: { bois: 1 }, gear: 7 }] };
  const row = { ...e, uuid: crypto.randomUUID(), creature_uuid: a, params: JSON.stringify(p), loot: JSON.stringify(_) }, k = Object.keys(row); c().prepare(`INSERT INTO creature_explorations (${k}) VALUES (${k.map(x => `@${x}`)})`).run(row);
  assert.deepStrictEqual(explore.creatureState({ uuid: a }, u).current.gear, [{ item: ITEM, bonus: { bois: 1 } }]); const loot = away(a).loot; const r = back(u, a);
  assert.deepStrictEqual([r.loot, r.gear], [loot, [{ item: ITEM, bonus: { bois: 1 } }]]);
});

test('monde exclusif et aventure : ni bonus, ni charge', () => {
  const u = player(), n = digling(u, 'givrelutin'); give(u, 'grande_besace'); give(u, 'grand_recolte'); wear(u, n, 'grande_besace'); wear(u, n, 'grand_recolte');
  const w = explore.creatureState({ uuid: n }, u).world; assert.ok(w, 'monde de l\'événement ouvert');
  const e = go(u, n, w.zones[0].id); assert.strictEqual(e.ms, w.rules.durationMinutes * MIN); assert.ok(!('load' in e.params) && !e.params.yield.some(x => x.gear)); assert.strictEqual(back(u, n).gear, undefined);
  const src = fs.readFileSync(path.join(__dirname, '..', 'server/adventures.js'), 'utf8'); assert.ok(/_adventureMs = \(s, foundCount\)/.test(src), 'durée d\'aventure sans charge');
});

test('réglages : aperçu sans écriture, bornes, retour arrière ; sans effet au panel = ni bonus ni charge, objets gardés', () => {
  const row = () => c().prepare('SELECT data, version FROM leather_settings').get() ?? null, before = row(), d = L.updateSettings({ recipes: { grand_carrier: { load: 10 } }, dryRun: true });
  assert.deepStrictEqual([row(), d.dryRun, Object.keys(d.changes), d.preview.items.grand_carrier], [before, true, ['grand_carrier'], 33 * MIN]);
  for (const x of [{ maxLoad: 13 }, { maxLoad: -1 }, { recipes: { poche_graines: { qty: 2 } } }, { recipes: { [ITEM]: { load: 1.5 } } }]) err(() => L.updateSettings(x), 'bad_setting');
  const u = player(), a = digling(u), bare = explore.tripFacts(a).ms; give(u, 'grande_besace'); wear(u, a, 'grande_besace'); L.updateSettings({ recipes: { grande_besace: { qty: 0 } } });
  assert.deepStrictEqual([explore.tripFacts(a).ms, explore.tripFacts(a).gear, explore.tripFacts(a).bonus, L.counts(u).grande_besace.owned], [bare, undefined, {}, 1]); L.updateSettings({ recipes: { grande_besace: { qty: 2 } } });
  const v = L.adminView(); assert.deepStrictEqual([v.items.length, v.preview.base, v.preview.max, v.levels.length], [12, 30 * MIN, 2016_000, 3]);
  assert.ok(c().prepare("SELECT COUNT(*) n FROM village_audit WHERE action = 'leather_settings'").get().n > 0);
});

test('essai rapide : fabrication, deux sacoches, départ ; moins de 3 min, chaque sacoche utile sert, base entière intacte (standard et lody)', () => {
  const B = require('../server/bagsTrial'); let t = Date.now(); B.trial._setNow(() => t);
  assert.ok(B.applyOpening()); assert.ok(!B.applyOpening()); assert.strictEqual(previews.settings('bags_trial').mode, 'test'); assert.throws(() => previews.updateSettings('bags_trial', { mode: 'public', go: 'GO', note: 'x' }));
  const u = player({ workshop: false }), lody = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES ('lody', 'x', '2026-01-01')").run().lastInsertRowid);
  const print = () => crypto.createHash('sha256').update(JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'bags_trial'" : ''}`).all()]))).digest('hex');
  const before = print();
  for (const id of [u, lody]) {
    const t0 = t, act = (k, b = {}) => B.trial.run(k, id, { requestId: rid(), ...b }), v = () => B.view(id), wait = () => { t = v().job.endsAt; };
    err(() => act('depart', { place: 'lisiere' }), 'stale'); act('craft'); err(() => act('collect'), 'wait'); wait(); act('collect'); err(() => act('craft'), 'stale');
    for (const [pet, bags, place] of [['mousselin', ['sacoche_cueilleur', 'poche_graines'], 'lisiere'], ['mousselin', [ITEM, 'grande_besace'], 'lisiere'], ['sleeto', ['filet_insectes', 'sac_trappeur'], 'lisiere'], ['sleeto', ['sacoche_peche', 'grand_carrier'], 'rives_lac']]) {
      act('pet', { pet }); act('equip', { slot: 1, item: null }); act('equip', { slot: 2, item: null }); bags.forEach((item, i) => act('equip', { slot: i + 1, item })); err(() => act('equip', { slot: 1, item: bags[1] }), 'gear_same');
      act('depart', { place }); assert.deepStrictEqual(Object.keys(v().job), ['kind', 'startedAt', 'endsAt']); assert.strictEqual(v().away.realMs, v().byLoad[Math.min(12, bags.reduce((n, b) => n + L.settings().recipes[b].load, 0))]); wait(); act('claim');
      const trip = v().trips[0], used = trip.gear.filter(g => Object.keys(g.bonus).length); assert.strictEqual(used.length, bags.includes('grande_besace') ? 1 : 2, JSON.stringify(trip));
      for (const g of used) for (const [k, q] of Object.entries(g.bonus)) assert.ok(trip.loot[k] > q, 'bonus en plus de ce qui a été trouvé');
    }
    err(() => act('equip', { slot: 3, item: ITEM }), 'bad_item'); err(() => act('depart', { place: 'nulle_part' }), 'bad_zone'); assert.ok(t - t0 < 60_000, `${t - t0} ms d'attente`); act('reset'); assert.strictEqual(v().step, 'start');
  }
  assert.strictEqual(print(), before); B.trial._setNow();
});

test('écran : cinq langues complètes, images présentes et légères, entrée dans Paramètres → Bêta seulement', () => {
  const { DigBags, DigBagsTrial } = require('../public/js/bags.js');
  for (const T of [DigBags._txt, DigBagsTrial._txt]) { assert.deepStrictEqual(Object.keys(T), ['fr', 'en', 'nl', 'es', 'it']); for (const l of Object.keys(T)) { assert.deepStrictEqual(Object.keys(T[l]).sort(), Object.keys(T.fr).sort(), l); for (const [k, x] of Object.entries(T[l])) assert.deepStrictEqual(x.match(/\{\w+\}/g), T.fr[k].match(/\{\w+\}/g), `${l}.${k}`); } }
  assert.ok(!/\b(BÊTA|BETA|TEST|pilote)\b/.test(JSON.stringify([DigBags._txt, DigBagsTrial._txt])));
  assert.strictEqual(L.ITEMS.length, 12); assert.strictEqual(new Set(L.ITEMS.map(i => i.names.fr)).size, 12);
  for (const i of L.ITEMS) { assert.deepStrictEqual(Object.keys(i.names), ['fr', 'en', 'nl', 'es', 'it']); assert.deepStrictEqual(Object.keys(L.itemView(i.id).effect), ['fr', 'en', 'nl', 'es', 'it']); for (const px of [256, 128]) assert.ok(fs.statSync(path.join(PUB, i.image.replace('-256', `-${px}`))).size < 40_000, i.id); }
  const uses = fs.readdirSync(path.join(PUB, 'js')).filter(f => f.endsWith('.js') && /DigBagsTrial\.open/.test(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'))); assert.deepStrictEqual(uses, ['trialHub.js']);
});
