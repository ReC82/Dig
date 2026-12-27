/**
 * #169 — Atelier d'alchimie : construction (coût, maison, retour arrière), fabrication (coût exact et proportionnel, refus
 * sans débit, atomicité, rejeu multi-appareils), utilisation (œufs ordinaire et événementiel, chaleur, soin, 10/30/60 min,
 * perte acceptée ou non, échéance, éclosion volontaire), œuf de recette exclu, changement de saison, journal en ajout seul,
 * réglages du panel, drapeau d'urgence et décision unique du propriétaire.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-alchemy-169-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const alchemy      = require('../server/alchemy');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');

const H = 3_600_000, MIN = 60_000;
const IN = Date.parse('2026-12-25T09:00:00.000Z');
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const c = () => db.getDb();
const stock = (uid, it) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const saveOf = uid => JSON.parse(db.getUserSave(uid).data);
const realNow = Date.now;
const setNow = ms => { Date.now = () => ms; };
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };

let seq = 0;
function player({ gems = 50, charbon = 1000 } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`alc169_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems, relicFragments: 10 }));
  for (const [it, q] of Object.entries({ ...RICH, charbon })) if (q) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Maison (parcelle pleine) + parcelles est (incubateur 3×3), ouest (événementiel 2×2 + atelier 2×2). */
function withVillage(u, { workshop = true } = {}) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  village.build(u, { type: 'incubateur_evenement', x: 8, y: 12, requestId: rid() });
  if (workshop) village.build(u, { type: 'alchimie', x: 10, y: 12, requestId: rid() });
  return u;
}
const craft = (u, item, qty = 1, extra = {}, opts = {}) => alchemy.craft(u, { item, qty, requestId: rid(), ...extra }, opts);
const use = (u, eggUuid, item, extra = {}) => creatures.catalyst(u, { eggUuid, item, requestId: rid(), ...extra });
const xmasEgg = u => creatures.processHoliday(u, { nowMs: IN, trigger: 'test' }).uuid;
const starterEgg = u => creatures.mintEgg({ scope: 'real', userId: u, editionId: 'premiers_pas', channel: 'starter', mintKey: `starter:${u}` }).uuid;
const incOf = uuid => c().prepare('SELECT * FROM creature_incubations WHERE egg_uuid = ? ORDER BY id DESC').get(uuid);
const eggOf = (u, uuid) => creatures.playerView(u).eggs.find(e => e.uuid === uuid);
const owned = (u, it) => alchemy.stockOf('real', u)[it] ?? 0;
const ledger = u => c().prepare("SELECT * FROM alchemy_ledger WHERE scope = 'real' AND user_id = ? ORDER BY id").all(u);
const picture = u => JSON.stringify({ gems: saveOf(u).gems, coins: saveOf(u).coinsCents, coal: stock(u, 'charbon'), own: alchemy.stockOf('real', u),
  led: ledger(u).length, ops: c().prepare('SELECT COUNT(*) n FROM village_ops WHERE user_id = ?').get(u).n,
  cops: c().prepare('SELECT COUNT(*) n FROM creature_ops WHERE user_id = ?').get(u).n,
  inc: c().prepare('SELECT progress_ms, fuel_milli, last_tick_ms FROM creature_incubations WHERE user_id = ? ORDER BY id').all(u) });
/** Aucun refus ne modifie quoi que ce soit. */
const refused = (u, fn, code) => { const b = picture(u); err(fn, code); assert.strictEqual(picture(u), b, `${code} : rien consommé ni modifié`); };
/** Œuf au chaud et soigné, avec `leftMs` restantes. */
function incubating(u, uuid, { leftMs = null, coal = 4 } = {}) {
  creatures.incubate(u, { eggUuid: uuid, requestId: rid() });
  if (coal) creatures.fuel(u, { eggUuid: uuid, qty: coal, requestId: rid() });
  if (leftMs != null) {
    const i = incOf(uuid);
    c().prepare('UPDATE creature_incubations SET progress_ms = ?, last_tick_ms = ? WHERE id = ?').run(JSON.parse(i.params).durationMs - leftMs, Date.now(), i.id);
  }
  return uuid;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); alchemy.init(); iconStudio.init(); creatures.init(); explore.init();
  c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run('lody', 'x', '2026-01-01 00:00:00');
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #169' });
  creatures.applyIncubator157(); creatures.applyStarter163(); creatures.applyHoliday168(); creatures.applyEventIncubator168();
  setNow(IN);
});
test.after(() => { Date.now = realNow; });

test('drapeau fermé : atelier non constructible, ni fabrication ni utilisation, rien dans les vues', () => {
  const u = withVillage(player(), { workshop: false });
  assert.strictEqual(previews.settings('alchemy').mode, 'off', 'fermé par défaut');
  refused(u, () => village.build(u, { type: 'alchimie', x: 10, y: 12, requestId: rid() }), 'unavailable');
  refused(u, () => craft(u, 'catalyst_1'), 'preview_off');
  assert.strictEqual(village.playerView(u).alchemy, null);
  assert.strictEqual(creatures.playerView(u).catalysts, null);
});

test('décision du propriétaire : ouverture publique une seule fois, un OFF du panel est respecté', () => {
  const r = alchemy.applyOwnerDecisions();
  assert.strictEqual(r.length, 1);
  assert.strictEqual(previews.settings('alchemy').mode, 'public');
  previews.updateSettings('alchemy', { mode: 'off' });
  assert.deepStrictEqual(alchemy.applyOwnerDecisions(), [], 'jamais rejouée');
  assert.strictEqual(previews.settings('alchemy').mode, 'off');
  previews.updateSettings('alchemy', { mode: 'public', go: 'GO', note: 'test #169' });
});

test('catalogue : 2×2, une place, pièces et matériaux de surface seulement, 4 langues, visuel livré', () => {
  const t = village.catalog().find(x => x.id === 'alchimie');
  assert.deepStrictEqual([t.kind, t.w, t.h, t.maxCount, t.status], ['alchemy', 2, 2, 1, 'active']);
  assert.deepStrictEqual([t.recipe.gems, t.recipe.fragments], [0, 0]);
  assert.deepStrictEqual(Object.keys(t.recipe.materials).sort(), ['charbon', 'granite', 'pierre']);
  for (const l of ['fr', 'en', 'nl', 'es']) {
    assert.ok(t.names[l] && t.descriptions[l], l);
    for (const it of alchemy.ITEMS) assert.ok(it.names[l], `${it.id} ${l}`);
  }
  for (const it of alchemy.ITEMS) for (const f of [it.image, it.image.replace('-128', '-256')]) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', f)), f);
  assert.strictEqual(require('../public/js/villageAssets').buildingAsset({ kind: 'alchemy', level: 1 }).file, 'alchemy-1');
});

test('construction : maison obligatoire, coût débité une fois, un seul atelier, déplacement gratuit, échec sans débit', () => {
  const u = player();
  village.buyLand(u, { requestId: rid() });
  refused(u, () => village.build(u, { type: 'alchimie', x: 12, y: 12, requestId: rid() }), 'house_required');
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  refused(u, () => craft(u, 'catalyst_1'), 'alchemy_required');
  refused(u, () => village.build(u, { type: 'alchimie', x: 14, y: 12, requestId: rid() }), 'collision');
  const t = village.catalog().find(x => x.id === 'alchimie').recipe, before = { c: saveOf(u).coinsCents, p: stock(u, 'pierre'), g: stock(u, 'granite'), h: stock(u, 'charbon') };
  const req = rid(), b = { type: 'alchimie', x: 16, y: 12, requestId: req };
  village.build(u, b);
  assert.strictEqual(village.build(u, b).duplicate, true);
  assert.deepStrictEqual({ c: saveOf(u).coinsCents, p: stock(u, 'pierre'), g: stock(u, 'granite'), h: stock(u, 'charbon') },
    { c: before.c - t.coins * 100, p: before.p - t.materials.pierre, g: before.g - t.materials.granite, h: before.h - t.materials.charbon });
  refused(u, () => village.build(u, { type: 'alchimie', x: 18, y: 14, requestId: rid() }), 'max_count');
  const id = c().prepare("SELECT id FROM village_buildings WHERE user_id = ? AND type = 'alchimie'").get(u).id, coins = saveOf(u).coinsCents;
  village.move(u, { buildingId: id, x: 18, y: 14, requestId: rid() });
  assert.strictEqual(saveOf(u).coinsCents, coins);
  // panne au milieu de la construction (stock déjà débité) : tout est annulé
  const v = player();
  village.buyLand(v, { requestId: rid() });
  village.build(v, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(v, { px: 4, py: 3, requestId: rid() });
  c().exec("CREATE TRIGGER t169_fail BEFORE INSERT ON village_buildings WHEN new.type = 'alchimie' BEGIN SELECT RAISE(ABORT, 'panne simulée'); END");
  const p = picture(v), granite = stock(v, 'granite');
  assert.throws(() => village.build(v, { type: 'alchimie', x: 16, y: 12, requestId: rid() }), /panne simulée/);
  c().exec('DROP TRIGGER t169_fail');
  assert.strictEqual(picture(v), p);
  assert.strictEqual(stock(v, 'granite'), granite);
});

test('fabrication : coût exact et strictement proportionnel (1 gemme + 2 charbons / 10 min), pièces intactes', () => {
  const u = withVillage(player({ gems: 50 }));
  assert.strictEqual(alchemy.isProportional(), true);
  for (const [it, min] of [['catalyst_1', 10], ['catalyst_2', 30], ['catalyst_3', 60]]) {
    const s = alchemy.settings().recipes[it];
    assert.deepStrictEqual([s.minutes, s.recipe.gems, s.recipe.materials, s.recipe.coins, s.recipe.fragments], [min, min / 10, { charbon: min / 5 }, 0, 0]);
    const b = { g: saveOf(u).gems, c: stock(u, 'charbon'), coins: saveOf(u).coinsCents, frag: saveOf(u).relicFragments };
    const r = craft(u, it, 2);
    assert.deepStrictEqual([r.result.owned, r.cost.gems, r.cost.materials.charbon, r.wallet.gems], [2, min / 5, 2 * min / 5, b.g - min / 5]);
    assert.deepStrictEqual({ g: saveOf(u).gems, c: stock(u, 'charbon'), coins: saveOf(u).coinsCents, frag: saveOf(u).relicFragments },
      { g: b.g - min / 5, c: b.c - 2 * min / 5, coins: b.coins, frag: b.frag });
    assert.strictEqual(owned(u, it), 2);
  }
  assert.deepStrictEqual(village.playerView(u).alchemy.items.map(i => i.owned), [2, 2, 2]);
});

test('refus sans aucun débit : gemmes ou charbon insuffisants, quantité, recette inconnue / en pause / changée', () => {
  const poor = withVillage(player({ gems: 5 }));
  refused(poor, () => craft(poor, 'catalyst_3'), 'missing');
  refused(poor, () => craft(poor, 'catalyst_1', 6), 'missing');
  const cold = withVillage(player({ gems: 50 }));
  monuments.adjustStock('real', cold, 'charbon', 1 - stock(cold, 'charbon'), { kind: 'admin' });
  refused(cold, () => craft(cold, 'catalyst_1'), 'missing');
  const u = withVillage(player());
  for (const q of [0, -1, 1.5, 'x', 1e9]) refused(u, () => craft(u, 'catalyst_1', q), 'bad_qty');
  refused(u, () => craft(u, 'catalyst_1', 11), 'bad_qty');
  refused(u, () => craft(u, 'potion_1'), 'bad_item');
  refused(u, () => alchemy.craft(u, { item: 'catalyst_1', qty: 1, requestId: 'x' }), 'bad_request_id');
  refused(u, () => craft(u, 'catalyst_1', 1, {}, { mayWrite: () => false }), 'not_controller');
  const seen = alchemy.settings().version;
  alchemy.updateSettings({ recipes: { catalyst_1: { enabled: false } } });
  refused(u, () => craft(u, 'catalyst_1', 1, { version: seen }), 'recipe_changed');
  refused(u, () => craft(u, 'catalyst_1'), 'recipe_off');
  alchemy.updateSettings({ recipes: { catalyst_1: { enabled: true } } });
  craft(u, 'catalyst_1', 1, { version: alchemy.settings().version });
});

test('atomicité et multi-appareils : panne du stock → débit annulé ; même clé → une seule fabrication ; révision périmée refusée', () => {
  const u = withVillage(player());
  c().exec("CREATE TRIGGER t169_led BEFORE INSERT ON alchemy_ledger BEGIN SELECT RAISE(ABORT, 'panne simulée'); END");
  const b = picture(u);
  assert.throws(() => craft(u, 'catalyst_2'), /panne simulée/);
  c().exec('DROP TRIGGER t169_led');
  assert.strictEqual(picture(u), b);
  const body = { item: 'catalyst_2', qty: 1, requestId: rid(), expectRev: village.playerView(u).rev };
  const r1 = alchemy.craft(u, body), after = picture(u), r2 = alchemy.craft(u, body);
  assert.deepStrictEqual([r1.duplicate, r2.duplicate, r2.result], [false, true, r1.result]);
  assert.strictEqual(picture(u), after, 'rejeu : aucun second débit ni second catalyseur');
  refused(u, () => alchemy.craft(u, { ...body, requestId: rid() }), 'stale');
  // la clé d'une fabrication ne sert pas à une autre action du village
  refused(u, () => village.move(u, { buildingId: 1, x: 1, y: 1, requestId: body.requestId }), 'request_reused');
});

test('utilisation : 10 / 30 / 60 min retirées une seule fois, sur œuf ordinaire et événementiel, sans charbon ni soin ajoutés', () => {
  for (const make of [starterEgg, xmasEgg]) {
    const u = withVillage(player({ gems: 50 }));
    for (const it of ['catalyst_1', 'catalyst_2', 'catalyst_3']) craft(u, it);
    const e = incubating(u, make(u));
    const care = incOf(e).last_care_ms, fuelMilli = incOf(e).fuel_milli;
    let left = JSON.parse(incOf(e).params).durationMs;
    for (const [it, min] of [['catalyst_1', 10], ['catalyst_2', 30], ['catalyst_3', 60]]) {
      const req = rid(), g = saveOf(u).gems, coal = stock(u, 'charbon');
      const r = use(u, e, it, { minutes: min, requestId: req });
      assert.deepStrictEqual([r.result.beforeMs, r.result.afterMs, r.result.lostMs, r.result.owned, r.result.ready], [left, left - min * MIN, 0, 0, false]);
      left -= min * MIN;
      const again = use(u, e, it, { minutes: min, requestId: req });
      assert.strictEqual(again.duplicate, true);
      const i = incOf(e);
      assert.strictEqual(JSON.parse(i.params).durationMs - i.progress_ms, left, 'rejeu sans second effet');
      assert.deepStrictEqual([i.last_care_ms, i.fuel_milli, saveOf(u).gems, stock(u, 'charbon'), owned(u, it)], [care, fuelMilli, g, coal, 0]);
      refused(u, () => use(u, e, it), 'no_catalyst');
    }
    // effet unique, pas un multiplicateur : la suite avance en temps réel
    setNow(IN + 5 * MIN);
    const inc = eggOf(u, e).incubation;
    assert.strictEqual(inc.durationMs - inc.progressMs, left - 5 * MIN);
    setNow(IN);
  }
});

test('œuf non placé, froid ou sans soin : refus sans consommer ; utilisable après charbon et caresse', () => {
  const u = withVillage(player());
  craft(u, 'catalyst_1', 3);
  const e = starterEgg(u);
  refused(u, () => use(u, e, 'catalyst_1'), 'bad_state');
  incubating(u, e, { coal: 0 });
  refused(u, () => use(u, e, 'catalyst_1'), 'catalyst_cold');
  creatures.fuel(u, { eggUuid: e, qty: 2, requestId: rid() });
  use(u, e, 'catalyst_1');
  // soin expiré (réserve encore chaude) puis caresse
  const i = incOf(e);
  c().prepare('UPDATE creature_incubations SET last_care_ms = ?, fuel_milli = 20000 WHERE id = ?').run(IN - 10 * 24 * H, i.id);
  refused(u, () => use(u, e, 'catalyst_1'), 'catalyst_care');
  creatures.care(u, { eggUuid: e, requestId: rid() });
  use(u, e, 'catalyst_1');
  // charbon épuisé avec le temps : pause, puis refus
  setNow(IN + 100 * H);
  creatures.care(u, { eggUuid: e, requestId: rid() });
  err(() => use(u, e, 'catalyst_1'), 'catalyst_cold');
  assert.strictEqual(owned(u, 'catalyst_1'), 1);
  setNow(IN);
});

test('plus que le temps restant : avertissement sans consommer, perte acceptée → prêt ; jamais de temps négatif', () => {
  const u = withVillage(player());
  craft(u, 'catalyst_1'); craft(u, 'catalyst_3', 2);
  const e = incubating(u, xmasEgg(u), { leftMs: 25 * MIN });
  const b = picture(u);
  assert.throws(() => use(u, e, 'catalyst_3'), x => x.code === 'catalyst_waste' && x.extra.leftMs === 25 * MIN && x.extra.lostMs === 35 * MIN);
  assert.throws(() => use(u, e, 'catalyst_3', { acceptLoss: 'oui' }), x => x.code === 'catalyst_waste');
  assert.strictEqual(picture(u), b);
  use(u, e, 'catalyst_1');   // 25 → 15 min : le plus petit passe sans perte
  const r = use(u, e, 'catalyst_3', { acceptLoss: true });
  assert.deepStrictEqual([r.result.beforeMs, r.result.afterMs, r.result.lostMs, r.result.ready], [15 * MIN, 0, 45 * MIN, true]);
  assert.strictEqual(eggOf(u, e).incubation.ready, true);
  assert.strictEqual(eggOf(u, e).status, 'incubating', 'aucune éclosion automatique');
  refused(u, () => use(u, e, 'catalyst_3', { acceptLoss: true }), 'ready');
  // éclosion volontaire, numéro public unique
  const no = creatures.hatch(u, { eggUuid: e, requestId: rid() }).result.creature.publicNo;
  const v = withVillage(player()); craft(v, 'catalyst_1');
  const f = incubating(v, xmasEgg(v), { leftMs: 10 * MIN });
  assert.deepStrictEqual([use(v, f, 'catalyst_1').result.ready, owned(v, 'catalyst_1')], [true, 0], 'exactement le temps restant : prêt, aucune perte');
  assert.notStrictEqual(creatures.hatch(v, { eggUuid: f, requestId: rid() }).result.creature.publicNo, no);
  err(() => use(v, f, 'catalyst_1', { acceptLoss: true }), 'bad_state');
});

test('sécurité : œuf d\'un autre joueur, minutes changées, panne pendant l\'utilisation', () => {
  const a = withVillage(player()), b = withVillage(player());
  craft(a, 'catalyst_1', 2); craft(b, 'catalyst_1');
  const e = incubating(a, starterEgg(a));
  refused(b, () => use(b, e, 'catalyst_1'), 'not_found');
  refused(a, () => use(a, e, 'catalyst_1', { minutes: 60 }), 'recipe_changed');
  c().exec("CREATE TRIGGER t169_inc BEFORE UPDATE ON creature_incubations BEGIN SELECT RAISE(ABORT, 'panne simulée'); END");
  const p = picture(a);
  assert.throws(() => use(a, e, 'catalyst_1'), /panne simulée/);
  c().exec('DROP TRIGGER t169_inc');
  assert.strictEqual(picture(a), p, 'catalyseur rendu avec la transaction');
});

test('œuf de recette (#157) : jamais raccourci', () => {
  const lody = c().prepare("SELECT id FROM users WHERE username = 'lody'").get().id;
  db.upsertUserSave(lody, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 20, relicFragments: 10 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', lody, it, q, { kind: 'mined' });
  withVillage(lody); craft(lody, 'catalyst_1');
  const e = incubating(lody, starterEgg(lody));
  c().prepare('UPDATE creature_eggs SET test = 1 WHERE uuid = ?').run(e);
  refused(lody, () => use(lody, e, 'catalyst_1'), 'catalyst_test');
});

test('saison suivante : atelier et catalyseurs conservés ; OFF d\'urgence : tout est refusé, stocks intacts', () => {
  const u = withVillage(player());
  craft(u, 'catalyst_2', 2);
  const e = incubating(u, starterEgg(u));
  // la remise à zéro de saison ne touche que la sauvegarde (pièces, profondeur) : stock et bâtiment sont côté serveur
  db.upsertUserSave(u, JSON.stringify({ ...saveOf(u), coins: 0, coinsCents: 0, depth: 0 }));
  assert.strictEqual(owned(u, 'catalyst_2'), 2);
  assert.ok(village.playerView(u).buildings.some(b => b.type === 'alchimie'));
  previews.updateSettings('alchemy', { mode: 'off' });
  refused(u, () => craft(u, 'catalyst_1'), 'preview_off');
  refused(u, () => use(u, e, 'catalyst_2'), 'catalyst_off');
  assert.strictEqual(owned(u, 'catalyst_2'), 2);
  previews.updateSettings('alchemy', { mode: 'public', go: 'GO', note: 'test #169' });
  use(u, e, 'catalyst_2');
  assert.strictEqual(owned(u, 'catalyst_2'), 1);
});

test('journal en ajout seul, soldes cohérents, jamais de stock négatif, aucun effet sur le classement', () => {
  for (const { user_id: u } of c().prepare("SELECT DISTINCT user_id FROM alchemy_ledger WHERE scope = 'real'").all()) {
    const sum = {};
    for (const l of ledger(u)) { sum[l.item] = (sum[l.item] ?? 0) + l.delta; assert.strictEqual(l.qty_after, sum[l.item]); }
    assert.deepStrictEqual(alchemy.stockOf('real', u), Object.fromEntries(Object.entries(sum).filter(([, n]) => n > 0)));
  }
  assert.throws(() => c().prepare('UPDATE alchemy_ledger SET delta = 5').run(), /ajout seul/);
  assert.throws(() => c().prepare("DELETE FROM alchemy_ledger WHERE scope = 'real'").run(), /ajout seul/);
  assert.throws(() => c().prepare('UPDATE alchemy_stock SET qty = -1').run(), /CHECK/);
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM season_rankings').get().n, 0);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../server/alchemy.js'), 'utf8'), /season_rankings|leagues/);
});

test('panel : recettes, minutes et quantité réglables et journalisées ; valeurs invalides ou gratuites refusées ; proportion signalée', () => {
  const before = alchemy.settings();
  for (const bad of [{ maxCraft: 0 }, { maxCraft: 100 }, { recipes: { catalyst_1: { minutes: 0 } } }, { recipes: { catalyst_1: { enabled: 1 } } }]) err(() => alchemy.updateSettings(bad), 'bad_setting');
  err(() => alchemy.updateSettings({ recipes: { nope: {} } }), 'bad_item');
  err(() => alchemy.updateSettings({ recipes: { catalyst_1: { recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } } } }), 'bad_recipe');
  assert.throws(() => alchemy.updateSettings({ recipes: { catalyst_1: { recipe: { gems: 1, materials: { inconnu: 2 } } } } }));
  assert.strictEqual(alchemy.settings().version, before.version);
  const r = alchemy.updateSettings({ recipes: { catalyst_3: { recipe: { coins: 0, gems: 5, fragments: 0, materials: { charbon: 12 } } } } }, { actor: 'admin-test' });
  assert.deepStrictEqual([r.changed, r.proportional], [true, false]);
  const v = alchemy.adminView();
  assert.deepStrictEqual([v.audit[0].action, v.audit[0].actor, v.proportional], ['settings', 'admin-test', false]);
  assert.ok(v.recent.length && v.stats.moves.some(m => m.kind === 'use'));
  const back = alchemy.updateSettings({ recipes: { catalyst_3: { recipe: alchemy.DEFAULTS.recipes.catalyst_3.recipe } } });
  assert.strictEqual(back.proportional, true);
});

test('affichage : minutes gardées au-delà d\'un jour, gain réel du serveur chiffré (48 h / 72 h, frontière 24 h, 4 langues)', () => {
  const C = require('../public/js/creatures.js');
  const D = 24 * H;
  assert.strictEqual(C.dur(D + 4 * H + 27 * MIN, true), '1 j 4 h 27 min');
  assert.strictEqual(C.dur(D + 27 * MIN, true), '1 j 27 min');
  assert.strictEqual(C.dur(D, true), '1 j');
  assert.strictEqual(C.dur(D - MIN, true), '23 h 59 min');
  assert.strictEqual(C.dur(3 * D - 10 * MIN, true), '2 j 23 h 50 min');
  assert.strictEqual(C.dur(D + 4 * H + 27 * MIN), '1 j 4 h', 'forme courte inchangée ailleurs');

  // Valeurs réellement renvoyées par le serveur, puis affichées
  const u = withVillage(player({ gems: 60 })), uuid = starterEgg(u);
  for (const it of ['catalyst_1', 'catalyst_2', 'catalyst_3']) craft(u, it, 5);
  incubating(u, uuid);
  const total = JSON.parse(incOf(uuid).params).durationMs;
  const show = (left, it, extra) => {
    c().prepare('UPDATE creature_incubations SET progress_ms = ?, last_tick_ms = ? WHERE egg_uuid = ?').run(total - left, Date.now(), uuid);
    const r = use(u, uuid, it, extra).result;
    return C._catMsg(r.beforeMs - r.afterMs, r.ready ? 0 : r.afterMs);
  };
  const t0 = realNow(); setNow(t0);
  try {
    c().prepare("UPDATE creature_incubations SET last_care_ms = ? WHERE egg_uuid = ?").run(t0, uuid);
    for (const [left, it, want] of [
      [2 * D, 'catalyst_1', '−10 min d\'incubation · reste 1 j 23 h 50 min'],
      [2 * D, 'catalyst_2', '−30 min d\'incubation · reste 1 j 23 h 30 min'],
      [2 * D, 'catalyst_3', '−60 min d\'incubation · reste 1 j 23 h'],
      [D + 4 * H + 37 * MIN, 'catalyst_1', '−10 min d\'incubation · reste 1 j 4 h 27 min'],
      [D + 5 * MIN, 'catalyst_1', '−10 min d\'incubation · reste 23 h 55 min'],
      [D + 10 * MIN, 'catalyst_1', '−10 min d\'incubation · reste 1 j'],
      [8 * MIN, 'catalyst_2', '−8 min d\'incubation · ton œuf est prêt à éclore ! ✨'],
    ]) assert.strictEqual(show(left, it, left < 30 * MIN ? { acceptLoss: true } : {}), want);
  } finally { Date.now = realNow; }
  for (const l of ['fr', 'en', 'nl', 'es']) {
    assert.ok(C._txt[l].cat_done.includes('{g}') && C._txt[l].cat_done.includes('{t}'), l);
    assert.ok(C._txt[l].cat_done_ready.includes('{g}'), l);
  }
});
