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
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-se-81-'));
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

test('modèle : « % de pièces » validé, cumul plafonné par effet, dégâts bornés par SOUVENIR_CAPS', () => {
  assert.deepStrictEqual(MicroBonus.SOUVENIR_CAPS, { damage: 0.02, coinsPct: 2, chargeSavePct: 3 });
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

test('barème v1 : effets valides, distincts par rareté, jamais au-dessus du plafond seul, rareté croissante', () => {
  const strength = e => (e.kind === 'damage_flat' ? e.value / MicroBonus.SOUVENIR_CAPS.damage : e.value / MicroBonus.SOUVENIR_CAPS.coinsPct)
    * (e.schedule.weekdays ? e.schedule.weekdays.length / 7 : 1) * (e.target.type === 'all' ? 1 : 0.4);
  const avg = []; const seen = new Set();
  for (const r of ['commun', 'peu-commun', 'rare', 'epique', 'legendaire']) {
    const list = se.BAREME[r].map(e => MicroBonus.normalize(e));
    for (const e of list) {
      assert.ok(e.kind === 'damage_flat' ? e.value <= MicroBonus.SOUVENIR_CAPS.damage : e.value <= MicroBonus.SOUVENIR_CAPS.coinsPct, `${r} : plafond`);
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
  assert.deepStrictEqual(mine.caps, MicroBonus.SOUVENIR_CAPS);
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
  // Aucun souvenir, invité, événement test possédé : rien
  assert.deepStrictEqual(se.forPlayer(other).bonuses, []);
  assert.deepStrictEqual(se.forPlayer(null).bonuses, []);
  conn().prepare("INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, 'essai_test_81', ?, '2026-11-05T10:00:00Z')").run(other, NOV.items[0].id);
  assert.deepStrictEqual(se.forPlayer(other).bonuses, []);
  // Arrêt d'urgence : plus aucun bonus, journalisé ; réactivation
  se.setMode('off', { actor: 'test' });
  assert.deepStrictEqual(se.forPlayer(uid), { enabled: false, version: se.VERSION, caps: se.CAPS, bonuses: [] });
  assert.strictEqual(se.effectForItem(NOV.id, a.id), null);
  se.setMode('on', { actor: 'test' });
  assert.ok(se.effectForItem(NOV.id, a.id));
  assert.deepStrictEqual(conn().prepare("SELECT details FROM souvenir_effect_log WHERE action = 'mode' ORDER BY id").all().map(r => JSON.parse(r.details).to), ['off', 'on']);
  assert.throws(() => se.setMode('maybe'), /on.*off/);
});

test('simulation : écart de blocs manuels ≤ 2 % pour tous les profils et ensembles ; pièces ≤ 2 %', () => {
  const s = se.simulate({ counts: [1, 5, 10, 30, 61] });
  assert.ok(s.total >= NOV.items.length);
  assert.ok(s.worstBlocksPct <= 2, `pire écart ${s.worstBlocksPct} %`);
  for (const r of s.table) {
    for (const p of Object.values(r.profiles)) {
      assert.ok(p.capped.blocksMax <= 2 && p.capped.coinsMax <= 2.0001, JSON.stringify(r));
      assert.ok(p.uncapped.blocksAvg >= p.capped.blocksAvg - 1e-9);
    }
  }
  // Un seul effet à la fois (catalogue) : gain réel chiffré pour chaque souvenir
  const cat = se.catalog();
  const items = cat.find(e => e.id === NOV.id).items;
  assert.ok(items.every(i => i.effect && i.texts.fr && i.texts.en && i.texts.nl && i.texts.es && i.gain.length === 3));
  assert.ok(!cat.some(e => e.id === 'essai_test_81'));
});

test('serveur : borne anti-bot, route joueur, résumé /api/events ; jeu : entrée unique et pièces reportées', () => {
  const antibot = require('../server/antibot');
  assert.strictEqual(antibot.MAX_CLICK_DAMAGE, 25.02);
  const idx = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf8');
  assert.match(idx, /app\.get\('\/api\/me\/souvenir-bonuses'/);
  assert.match(idx, /const b = it\.found && byKey\.get/, 'bonus montré seulement pour un souvenir possédé');
  // GameState.setEventBonuses : effets validés, plafonds jamais au-dessus de SOUVENIR_CAPS
  const ctx = { MicroBonus, Date, Math, Number, Array, JSON };
  vm.createContext(ctx);
  vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'public/js/gameState.js'), 'utf8')}\nthis.GS = GameState;`, ctx);
  ctx.GS.setEventBonuses([{ kind: 'damage_flat', value: 0.02, source: { eventId: 'a_b', itemId: 'c_d' } }, { kind: 'bad' }], { damage: 5, coinsPct: 50 });
  assert.strictEqual(ctx.GS.eventBonuses.length, 1);
  assert.deepStrictEqual({ ...ctx.GS.eventBonusCaps }, { damage: 0.02, coinsPct: 2, chargeSavePct: 0 });
  ctx.GS.setEventBonuses([], null);
  assert.deepStrictEqual({ ...ctx.GS.eventBonusCaps }, { damage: 0, coinsPct: 0, chargeSavePct: 0 });
  // Pièces : report des fractions (fonction réelle du jeu, extraite de main.js)
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const fn = main.slice(main.indexOf('async function _loadSouvenirBonuses'), main.indexOf('async function _loadPendingDiscoveries'));
  const c2 = { MicroBonus, Math, Number, GameState: { eventBonuses: [{ kind: 'coins_pct', value: 0.5, target: { type: 'all' }, schedule: {} }], eventBonusCaps: { coinsPct: 2 }, getCoinBoostMultiplier: () => 1, microCarry: { coins: 0 } },
    Upgrades: { getRewardMultiplier: () => 1 }, document: { hidden: true } };
  vm.createContext(c2);
  vm.runInContext(`${fn.replace(/^if \(typeof setInterval.*$/m, '')}\nthis.f = _souvenirCoins;`, c2);
  let extra = 0;
  for (let k = 0; k < 1000; k++) extra += c2.f(5, { id: 'pierre', category: 'pierre' }).whole;
  assert.strictEqual(extra, 25, '+0,5 % de 5 000 pièces = 25, jamais +1 par bloc');
  assert.strictEqual(c2.f(0, { category: 'coffre' }).whole, 0);
  assert.match(main, /const sc = _souvenirCoins\(baseReward, type\);\n\s+const reward = Math\.ceil\(baseReward \* Upgrades\.getRewardMultiplier\(\) \* GameState\.getCoinBoostMultiplier\(\)\) \+ sc\.whole;/);
});
