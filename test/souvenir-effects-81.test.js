/**
 * #81 — décision ferme du propriétaire du 04/12/2026 : micro-bonus EN JEU des souvenirs d'événements.
 *
 * Vérifie :
 *   1. le modèle partagé (public/js/microBonus.js) : effet « % de pièces », cumul plafonné par effet,
 *      dégâts plafonnés par SOUVENIR_CAPS, textes FR/EN/NL/ES ;
 *   2. le barème v1 : chaque effet valide, distinct dans sa rareté, jamais au-dessus du plafond seul ;
 *   3. l'attribution figée (sync) : événements PUBLICS seulement, un effet par souvenir, stable quand
 *      un objet est ajouté, idempotente ;
 *   4. forPlayer : un bonus par TYPE possédé (doubles #93 sans effet), rien pour un objet non possédé,
 *      un invité ou en mode OFF ; décision du propriétaire appliquée une fois (mode ON) ; arrêt journalisé ;
 *   5. la simulation : écart de blocs détruits à la main ≤ 2 % pour tous les profils et ensembles ;
 *   6. le jeu : bonus reçus seulement par setEventBonuses (plafonds bornés), pièces fractionnaires
 *      reportées (jamais d'arrondi gonflé), aucun bonus pour un « ? ».
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-se-81-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const ev           = require('../server/monthlyEvents');
const drafts       = require('../server/microBonusDrafts');
const se           = require('../server/souvenirEffects');
const MicroBonus   = require('../public/js/microBonus');

const NOV = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/events/novembre-histoire-2026.json'), 'utf8'));
const THU = Date.parse('2026-12-10T11:00:00Z');   // jeudi, 12:00 à Bruxelles
const FRI = Date.parse('2026-12-11T11:00:00Z');
const conn = () => db.getDb();

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  ev.init();
  drafts.init();
  se.init();
  ev.createEvent(NOV);
  ev.createEvent({ ...NOV, id: 'essai_test_81', audience: 'test', items: NOV.items.slice(0, 3) });
  conn().prepare("UPDATE monthly_events SET audience = 'public' WHERE id = ?").run(NOV.id);
  conn().prepare("UPDATE monthly_events SET audience = 'test' WHERE id = 'essai_test_81'").run();
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('modèle : « % de pièces » validé, cumul SANS plafond de collection (05/12), bornes techniques seulement', () => {
  // Décision du propriétaire du 05/12/2026 : plus de plafond de cumul des souvenirs (null = aucun)
  assert.deepStrictEqual(MicroBonus.SOUVENIR_CAPS, { damage: null, coinsPct: null, chargeSavePct: null });
  assert.deepStrictEqual(MicroBonus.SAFETY_BOUNDS, { damage: 10000, coinsPct: 1000000, chargeSavePct: 100 });
  const c = MicroBonus.normalize({ kind: 'coins_pct', value: 0.3, target: { type: 'category', id: 'pierre' } });
  assert.deepStrictEqual(c, { kind: 'coins_pct', value: 0.3, target: { type: 'category', id: 'pierre' }, schedule: {} });
  assert.throws(() => MicroBonus.normalize({ kind: 'coins_pct', value: 6 }), /0.05 à 5 % de pièces/);
  assert.throws(() => MicroBonus.normalize({ kind: 'gems_pct', value: 1 }), /Type d'effet inconnu/);
  const list = [
    { kind: 'damage_flat', value: 0.02, target: { type: 'all' }, schedule: {} },
    { kind: 'damage_flat', value: 0.01, target: { type: 'all' }, schedule: { weekdays: [4] } },
    { kind: 'coins_pct', value: 1.5, target: { type: 'all' }, schedule: {} },
    { kind: 'coins_pct', value: 1, target: { type: 'category', id: 'pierre' }, schedule: {} },
  ];
  const pierre = { id: 'pierre', category: 'pierre' }, terre = { id: 'argile', category: 'terre' };
  // les dégâts ne comptent jamais les % de pièces (et inversement)
  assert.strictEqual(MicroBonus.total(list, { block: pierre, nowMs: FRI }), 0.02);
  assert.strictEqual(MicroBonus.clickDamage(1, list, { block: pierre, nowMs: THU, cap: 0.02 }), 1.02);
  assert.strictEqual(MicroBonus.clickDamage(1, list, { block: pierre, nowMs: THU }), 1.03);   // sans plafond souvenir : 1 au plus
  assert.strictEqual(MicroBonus.coinsPct(list, { block: pierre, nowMs: FRI, cap: 2 }), 2);
  assert.strictEqual(MicroBonus.coinsPct(list, { block: terre, nowMs: FRI, cap: 2 }), 1.5);
  assert.strictEqual(MicroBonus.coinsPct(list, { block: pierre, nowMs: FRI }), 2.5);
  // Bornes techniques des souvenirs : la somme entière passe, sans écrêtage à 2 % ni à 5 %
  const S = MicroBonus.SAFETY_BOUNDS;
  assert.strictEqual(MicroBonus.clickDamage(1, list, { block: pierre, nowMs: THU, cap: S.damage }), 1.03);
  const many = Array.from({ length: 40 }, () => ({ kind: 'coins_pct', value: 0.5, target: { type: 'all' }, schedule: {} }));
  assert.strictEqual(MicroBonus.coinsPct(many, { block: pierre, nowMs: FRI, cap: S.coinsPct }), 20);
  assert.strictEqual(MicroBonus.coinsPct(many, { block: pierre, nowMs: FRI, cap: 1e12 }), 20, 'borne > SAFETY_BOUNDS ramenée à SAFETY_BOUNDS');
  // Textes 4 langues
  const d = { kind: 'coins_pct', value: 0.4, target: { type: 'all' }, schedule: { weekdays: [6, 7] } };
  assert.strictEqual(MicroBonus.describe(d, 'fr'), '+0,4 % de pièces sur tous les blocs — les samedis et dimanches');
  assert.strictEqual(MicroBonus.describe(d, 'en'), '+0.4% coins on every block — on Saturdays and Sundays');
  assert.strictEqual(MicroBonus.describe(d, 'nl'), '+0,4% munten op alle blokken — op zaterdagen en zondagen');
  assert.strictEqual(MicroBonus.describe(d, 'es'), '+0,4 % de monedas en todos los bloques — los sábados y domingos');
  assert.strictEqual(MicroBonus.describe({ ...list[1] }, 'es'), '+0,01 de daño por golpe en todos los bloques — los jueves');
  // brouillons admin : dégâts seulement (jamais transmis au jeu)
  assert.throws(() => drafts.normalizeInput({ label: 'x', effect: { kind: 'coins_pct', value: 1 } }), /seul l'effet « dégâts par coup »/);
});

test('barème v1 : effets valides, distincts par rareté, dans les bornes d\'un effet, rareté croissante', () => {
  const strength = e => (e.kind === 'damage_flat' ? e.value / 0.02 : e.value / 2)   // échelles de référence (anciens plafonds)
    * (e.schedule.weekdays ? e.schedule.weekdays.length / 7 : 1) * (e.target.type === 'all' ? 1 : 0.4);
  const avg = []; const seen = new Set();
  for (const r of ['commun', 'peu-commun', 'rare', 'epique', 'legendaire']) {
    const list = se.BAREME[r].map(e => MicroBonus.normalize(e));
    for (const e of list) {
      assert.ok(e.value <= MicroBonus.BOUNDS[e.kind][1], `${r} : borne d'un effet`);
      const k = JSON.stringify(e);
      assert.ok(!seen.has(k), `${r} : effet en double ${k}`);
      seen.add(k);
    }
    assert.ok(list.length >= 3, r);
    avg.push(list.reduce((s, e) => s + strength(e), 0) / list.length);
  }
  for (let i = 1; i < avg.length; i++) assert.ok(avg[i] > avg[i - 1], `force moyenne croissante avec la rareté : ${avg.map(v => v.toFixed(3))}`);
});

test('attribution : événements publics seulement, un effet par souvenir, figé et idempotent', () => {
  const v2 = NOV.items.filter(i => se.BAREME_V2_EXTRAS[i.rarity]).length;   // second effet v2 (05/12) des rares et plus
  assert.strictEqual(se.sync(), NOV.items.length + v2);
  assert.strictEqual(se.sync(), 0, 'idempotent');
  const map = se.effectMap();
  assert.strictEqual(map.size, NOV.items.length);
  assert.ok(![...map.keys()].some(k => k.startsWith('essai_test_81/')), 'aucun effet pour un événement test');
  const before = JSON.stringify([...map.entries()]);
  // Ajout d'un objet (même rareté que le 1er) : les effets déjà attribués ne bougent pas
  const first = NOV.items[0];
  conn().prepare(`INSERT INTO monthly_event_items (event_id, id, sort, icon, names, descs, rarity, chance_pct) VALUES (?, 'aaa_nouveau', -1, '🆕', '{"fr":"Nouveau"}', '{"fr":"x"}', ?, 0.1)`)
    .run(NOV.id, first.rarity);
  assert.strictEqual(se.sync(), 1 + (se.BAREME_V2_EXTRAS[first.rarity] ? 1 : 0));
  const after = se.effectMap();
  for (const [k, v] of JSON.parse(before)) assert.deepStrictEqual(after.get(k), v, k);
  assert.ok(after.has(`${NOV.id}/aaa_nouveau`));
  const n = se.BAREME[first.rarity].length;
  const sameRarity = NOV.items.filter(i => i.rarity === first.rarity).length;
  assert.deepStrictEqual(after.get(`${NOV.id}/aaa_nouveau`).value, MicroBonus.normalize(se.BAREME[first.rarity][sameRarity % n]).value);
});

test('joueur : un bonus par TYPE possédé, doubles sans effet, rien sans souvenir, invité ou mode OFF', () => {
  // Décision du propriétaire appliquée une fois au démarrage : mode ON, journalisé
  assert.strictEqual(se.mode(), 'on');
  const dec = conn().prepare("SELECT outcome, old_value, new_value FROM admin_config_decisions WHERE id = 'issue81-souvenir-bonus-on-2026-12-04'").get();
  assert.deepStrictEqual(dec, { outcome: 'applied', old_value: 'off', new_value: 'on' });
  const uid = 4242, other = 4343;
  const [a, b] = NOV.items;
  conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)').run(uid, NOV.id, a.id, '2026-11-05T10:00:00Z');
  const mine = se.forPlayer(uid);
  assert.strictEqual(mine.enabled, true);
  assert.deepStrictEqual(mine.caps, MicroBonus.SAFETY_BOUNDS);
  assert.strictEqual(mine.stacking, 'uncapped');
  assert.deepStrictEqual([...new Set(mine.bonuses.map(x => x.source.itemId))], [a.id]);
  const perType = mine.bonuses.length;   // 1, ou 2 avec le second effet v2 (rares et plus)
  // 3 exemplaires de plus du même type (#93) : toujours UN bonus
  const ins = conn().prepare(`INSERT INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since)
    VALUES (?, ?, ?, 'duplicate', ?, ?, '2026-11-06T10:00:00Z', '2026-11-06T10:00:00Z')`);
  for (let k = 0; k < 3; k++) ins.run(NOV.id, a.id, uid, `t81-${k}`, uid);
  assert.strictEqual(se.forPlayer(uid).bonuses.length, perType);
  // Exemplaire reçu d'un AUTRE type (échange #93) : son bonus s'ajoute
  ins.run(NOV.id, b.id, uid, 't81-b', other);
  assert.deepStrictEqual([...new Set(se.forPlayer(uid).bonuses.map(x => x.source.itemId))].sort(), [a.id, b.id].sort());
  // #108 : noms et icônes des SEULS types possédés (fiche « Ta pioche ») ; aucun souvenir inconnu révélé
  const labels = se.labelsFor(se.forPlayer(uid).bonuses);
  assert.deepStrictEqual(Object.keys(labels).sort(), [`${NOV.id}/${a.id}`, `${NOV.id}/${b.id}`].sort());
  assert.strictEqual(labels[`${NOV.id}/${a.id}`].names.fr, a.names.fr);
  assert.ok(labels[`${NOV.id}/${a.id}`].eventNames.fr && labels[`${NOV.id}/${a.id}`].icon);
  // #133 : mois civil de l'événement à Bruxelles (début 01/11 00:00 → « 2026-11 », jamais le mois UTC 10)
  assert.strictEqual(labels[`${NOV.id}/${a.id}`].month, '2026-11');
  // #133 : image PUBLIÉE seulement (table #65), chemin validé ; sinon null (l'emoji est affiché)
  conn().prepare('DELETE FROM monthly_event_item_images WHERE event_id = ?').run(NOV.id);
  assert.strictEqual(se.labelsFor(se.forPlayer(uid).bonuses)[`${NOV.id}/${a.id}`].image, null);
  const img = `/api/collections/images/${'a'.repeat(64)}.png`;
  conn().prepare('INSERT INTO monthly_event_item_images (event_id, item_id, image) VALUES (?, ?, ?)').run(NOV.id, a.id, img);
  conn().prepare('INSERT INTO monthly_event_item_images (event_id, item_id, image) VALUES (?, ?, ?)').run(NOV.id, b.id, 'javascript:alert(1)');
  const l2 = se.labelsFor(se.forPlayer(uid).bonuses);
  assert.strictEqual(l2[`${NOV.id}/${a.id}`].image, img);
  assert.strictEqual(l2[`${NOV.id}/${b.id}`].image, null, 'chemin invalide jamais transmis');
  conn().prepare('DELETE FROM monthly_event_item_images WHERE event_id = ?').run(NOV.id);
  assert.deepStrictEqual(se.labelsFor([]), {});
  assert.deepStrictEqual(se.labelsFor(se.forPlayer(null).bonuses), {});
  // Aucun souvenir, invité, événement test possédé : rien
  assert.deepStrictEqual(se.forPlayer(other).bonuses, []);
  assert.deepStrictEqual(se.forPlayer(null).bonuses, []);
  conn().prepare("INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, 'essai_test_81', ?, '2026-11-05T10:00:00Z')").run(other, NOV.items[0].id);
  assert.deepStrictEqual(se.forPlayer(other).bonuses, []);
  // Arrêt d'urgence : plus aucun bonus, journalisé ; réactivation
  se.setMode('off', { actor: 'test' });
  assert.deepStrictEqual(se.forPlayer(uid), { enabled: false, version: se.VERSION, caps: se.CAPS, stacking: 'uncapped', bonuses: [] });
  assert.strictEqual(se.effectForItem(NOV.id, a.id), null);
  se.setMode('on', { actor: 'test' });
  assert.ok(se.effectForItem(NOV.id, a.id));
  assert.deepStrictEqual(conn().prepare("SELECT details FROM souvenir_effect_log WHERE action = 'mode' ORDER BY id").all().map(r => JSON.parse(r.details).to), ['off', 'on']);
  assert.throws(() => se.setMode('maybe'), /on.*off/);
});

test('simulation (lecture seule) : sans plafond, croissante avec le nombre de souvenirs, projection au-delà des existants', () => {
  const s = se.simulate({ counts: [1, 5, 10, 30, 61, 100] });
  assert.ok(s.total >= NOV.items.length);
  const fort = s.table.filter(r => r.order === 'fort');
  for (let i = 1; i < fort.length; i++) {
    for (const k of ['damage', 'coinsPct', 'chargeSavePct']) assert.ok(fort[i].raw[k] >= fort[i - 1].raw[k] - 1e-9, `${k} croissant`);
    for (const p of Object.keys(fort[i].profiles)) assert.ok(fort[i].profiles[p].blocksAvg >= fort[i - 1].profiles[p].blocksAvg - 1e-9, `${p} croissant`);
  }
  assert.ok(s.table.filter(r => r.count > s.total).every(r => r.projected));
  assert.ok(s.table.filter(r => r.count <= s.total).every(r => !r.projected));
  assert.ok(Number.isFinite(s.worstBlocksPct));
  // Un seul effet à la fois (catalogue) : gain réel chiffré pour chaque souvenir
  const cat = se.catalog();
  const items = cat.find(e => e.id === NOV.id).items;
  assert.ok(items.every(i => i.effect && i.texts.fr && i.texts.en && i.texts.nl && i.texts.es && i.gain.length === 3));
  assert.ok(!cat.some(e => e.id === 'essai_test_81'));
});

test('serveur : borne anti-bot, route joueur, résumé /api/events ; jeu : entrée unique et pièces reportées', () => {
  const antibot = require('../server/antibot');
  assert.strictEqual(antibot.MAX_CLICK_DAMAGE, 25);   // + somme réelle des souvenirs du joueur (maxClickDamageFor)
  const idx = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf8');
  assert.match(idx, /app\.get\('\/api\/me\/souvenir-bonuses'/);
  assert.match(idx, /const b = it\.found && byKey\.get/, 'bonus montré seulement pour un souvenir possédé');
  // GameState.setEventBonuses : effets validés, bornes jamais au-dessus de SAFETY_BOUNDS (aucun plafond de collection)
  const ctx = { MicroBonus, Date, Math, Number, Array, JSON };
  vm.createContext(ctx);
  vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'public/js/gameState.js'), 'utf8')}\nthis.GS = GameState;`, ctx);
  ctx.GS.setEventBonuses([{ kind: 'damage_flat', value: 0.02, source: { eventId: 'a_b', itemId: 'c_d' } }, { kind: 'bad' }], { damage: 5, coinsPct: 50 });
  assert.strictEqual(ctx.GS.eventBonuses.length, 1);
  assert.deepStrictEqual({ ...ctx.GS.eventBonusCaps }, { damage: 5, coinsPct: 50, chargeSavePct: 100 });
  ctx.GS.setEventBonuses([{ kind: 'damage_flat', value: 0.02, source: { eventId: 'a_b', itemId: 'c_d' } }], { damage: 1e12, coinsPct: null, chargeSavePct: 500 });
  assert.deepStrictEqual({ ...ctx.GS.eventBonusCaps }, MicroBonus.SAFETY_BOUNDS);
  ctx.GS.setEventBonuses([], null);
  assert.deepStrictEqual({ ...ctx.GS.eventBonusCaps }, { damage: 0, coinsPct: 0, chargeSavePct: 0 });
  // Pièces : report des fractions (fonction réelle du jeu, extraite de main.js)
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const fn = main.slice(main.indexOf('async function _loadSouvenirBonuses'), main.indexOf('async function _loadPendingDiscoveries'));
  // #113 : portefeuille réel (centimes + fraction < 0,01), plus de réserve de pièces entières
  const GS = ctx.GS;
  GS.eventBonuses = [{ kind: 'coins_pct', value: 0.5, target: { type: 'all' }, schedule: {} }];
  GS.eventBonusCaps = { damage: 0, coinsPct: 2, chargeSavePct: 0 };
  GS.coinsCents = 0; GS.coinSub = 0;
  const c2 = { MicroBonus, Math, Number, GameState: GS, Upgrades: { getRewardMultiplier: () => 1 }, document: { hidden: true } };
  vm.createContext(c2);
  // #133 : le calcul vit dans BlockTrace.coinsNow (partagé avec la fiche « Détail du bloc »), appelé par _blockCoins
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js/blockTrace.js'), 'utf8'), c2);
  vm.runInContext(`${fn.replace(/^if \(typeof setInterval.*$/m, '')}\nthis.f = _blockCoins;`, c2);
  let extra = 0;
  for (let k = 0; k < 1000; k++) extra += c2.f(5, { id: 'pierre', category: 'pierre' }).cents;
  assert.strictEqual(extra, 2500, '+0,5 % de 5 000 pièces = 25,00, jamais arrondi vers le haut à chaque bloc');
  assert.strictEqual(GS.coinsCents, 2500);
  assert.strictEqual(GS.coinSub, 0);
  assert.strictEqual(c2.f(0, { category: 'coffre' }).cents, 0);
  // #68 (06/12) : le bonus du jour des missions s'ajoute à la même chaîne (facteur distinct, commentaire possible)
  // #133 : gain principal ET part % viennent du même calcul (BlockTrace.coins : ⌈base × Sac·relique·réglage × boost × jour⌉)
  assert.match(main, /const sc = _blockCoins\(baseReward, type\);\n\s+const reward = sc\.main;/);
  const bt = fs.readFileSync(path.join(ROOT, 'public/js/blockTrace.js'), 'utf8');
  assert.match(bt, /const raw = base \* rewardMult \* boostMult \* dayMult;/);
  assert.match(bt, /const main = Math\.ceil\(raw\);/);
});
