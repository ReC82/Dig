/**
 * Monuments à participations (#210) : dimensionnement, verrous, participation atomique, droits au centième, monument personnel, bonus de
 * récolte sur blocs manuels seulement, raccourci du village, textes et liens du client.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

// Scénario daté (#234) : `Date` part de ce jour-là pour tout le fichier, quel que soit le jour réel de l'exécution.
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-10T11:00:00Z') });
process.env.DB_FILE = path.join(makeTmpDir('dig-monuments-v2-210-'), 'unit.sqlite');
global.VillageGrid = require('../public/js/villageGrid.js');
const mon   = require('../public/js/monuments.js');
const vil   = require('../public/js/village.js')._test;

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const P         = require('../server/monumentParts');
const H         = require('../server/harvest');
const Y         = require('../server/yield');

const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const DAY = 86_400_000, T0 = Date.parse('2027-01-10T11:00:00Z');
const stock = u => monuments.stockOf('real', u);
const root = path.join(__dirname, '..');
let seq = 0;
function user(items = { pierre: 500, charbon: 500, argile: 500, gres: 500 }) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`m210_${++seq}`, 'x').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 50_000_000, coinsCents: 5_000_000_000, coinSub: 0, walletV: 2, gems: 500, relicFragments: 500 }));
  for (const [id, q] of Object.entries(items)) monuments.adjustStock('real', u, id, q, { kind: 'mined' });
  return u;
}
function settled(u) {
  for (const id of ['granite', 'minerai_fer', 'minerai_or', 'quartz', 'pierre', 'gres', 'charbon']) monuments.adjustStock('real', u, id, 5000, { kind: 'mined' });
  village.buyLand(u, { requestId: rid() }); village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  return u;
}
const cfg = (o = {}) => ({ item: 'pierre', total: 4, budget: 100, dailyMax: 1, windowDays: 30, tiers: P.DEFAULT_TIERS, ...o });
const draft = (parts, o = {}) => monuments.saveMonument(null, { slug: `essai-${++seq}`, names: { fr: 'Essai' }, startsAt: '2027-01-01T00:00:00Z', endsAt: '2027-02-01T00:00:00Z', parts: cfg(parts), ...o });
const opened = (parts, o) => P.open(draft(parts).id, { go: 'GO', ...o }, { nowMs: T0 });
const info = (m, u, nowMs = T0) => monuments.playerView(u, { nowMs }).monuments.find(x => x.id === m.id);
/** Participation du rang courant, comme le ferait le client. */
const give = (m, u, nowMs = T0, requestId = rid()) => { const n = info(m, u, nowMs).parts.next; return P.participate(u, m.id, { requestId, rank: n?.rank, version: n?.version }, { nowMs }); };
/** Blocs à la main : `valid` = compteurs validés par le serveur, `claim` = compteur déclaré par le navigateur. */
const hand = {};
function mine(u, id, n, { claim = n, manual = n } = {}) {
  const s = hand[u] ??= {}; s[id] = (s[id] ?? 0) + claim;
  const add = (k, v) => c().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value').run(u, k, v);
  add(`blocks:${id}`, n); add('manual_blocks', manual);
  return H.processSave(u, { seasonId: db.getActiveSeason().id, manualByType: { ...s } });
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init();
  for (const k of ['inventory', 'monuments', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 210' });
});

test('taille : 1, 4, 20, 100 et 1 000 joueurs, faible participation, population inconnue ; déterministe', () => {
  const z = (active, o = {}) => P.sizing({ active, days: 5, ratePct: 60, dailyMax: 1, ...o });
  assert.deepStrictEqual([1, 4, 20, 100, 1000].map(a => [z(a).total, z(a).budget, z(a).minCents]), [[3, 100, 33], [12, 100, 8], [60, 100, 1], [300, 300, 1], [3000, 3000, 1]]);
  assert.deepStrictEqual(z(20), z(20));
  assert.deepStrictEqual([z(100).needsBudgetChoice, z(20).needsBudgetChoice], [true, false]);
  const st = z(100, { strict: true }); assert.deepStrictEqual([st.sections, st.total, st.budget, st.needsBudgetChoice], [3, 100, 100, false]);
  const low = z(20, { ratePct: 10 }); assert.strictEqual(low.total, 20); assert.ok(low.scenarios.low.days >= low.scenarios.high.days);
  assert.deepStrictEqual([z(null).known, z(null).active, z(null).warnings[0]], [false, 2, 'population_unknown']);
  assert.deepStrictEqual(P.volume(P.DEFAULT_TIERS, 5, 2), { pierre: 25, charbon: 15, argile: 5 }, '3 parts + 2 parts : exact');
});

test('droits : 0,01 / 0,08 / 0,25, un seul arrondi, minimum garanti, somme jamais au-dessus du budget', () => {
  assert.deepStrictEqual([P.shareCents(100, 1, 100), P.shareCents(100, 1, 12), P.shareCents(100, 1, 4), P.shareCents(100, 3, 12)], [1, 8, 25, 25]);
  for (const [K, B] of [[7, 100], [100, 100], [301, 301], [33, 250]]) for (let seed = 1; seed < 40; seed++) {
    let left = K, sum = 0, x = seed; while (left) { x = x * 1103515245 + 12345 & 0x7fffffff; const k = Math.min(left, 1 + x % 9), s = P.shareCents(B, k, K); assert.ok(s >= 1); sum += s; left -= k; }
    assert.ok(sum <= B, `${K}/${B}`);
  }
});

test('configuration : minimum impossible, matériau rare, premier lot profond, croissance et valeurs fausses refusés', () => {
  err(() => draft({ total: 101, budget: 100 }), 'bonus_under_min'); err(() => draft({ total: 0 }), 'bad_total'); err(() => draft({ dailyMax: 9 }), 'bad_daily');
  err(() => draft({ item: 'diamant' }), 'bad_item'); err(() => draft({ tiers: [{ charbon: 5 }] }), 'first_lot'); err(() => draft({ tiers: [{ pierre: 30 }] }), 'first_lot');
  err(() => draft({ tiers: [{ pierre: 5 }, { pierre: 40 }] }), 'growth'); err(() => draft({ tiers: [{ pierre: 1.5 }] }), 'bad_qty'); err(() => draft({ tiers: [] }), 'bad_tiers');
});

test('ouverture : GO exigé, budget > +1 à accepter, puis règles figées ; monument hérité jamais converti après un don', () => {
  const m = draft({ total: 150, budget: 150 });
  err(() => P.open(m.id, { go: 'GO' }, { nowMs: T0 }), 'budget_choice'); err(() => P.open(m.id, { acceptBudget: true }, { nowMs: T0 }), 'go_required');
  assert.strictEqual(P.open(m.id, { go: 'GO', acceptBudget: true }, { nowMs: T0 }).parts.lockedAt, '2027-01-10T11:00:00.000Z');
  for (const x of [{ parts: cfg() }, { recipe: [{ item: 'pierre', qty: 1 }] }, { visibility: 'preview' }, { status: 'draft' }, { startsAt: '2027-01-02T00:00:00Z' }, { endsAt: '2027-01-12T00:00:00Z' }]) err(() => monuments.saveMonument(m.id, x), 'parts_locked');
  assert.strictEqual(monuments.saveMonument(m.id, { names: { fr: 'Renommé' }, endsAt: '2027-04-01T00:00:00Z' }).names.fr, 'Renommé'); err(() => P.open(m.id, { go: 'GO' }), 'parts_locked');
  const old = monuments.saveMonument(null, { slug: 'herite', names: { fr: 'Hérité' }, recipe: [{ item: 'pierre', qty: 50 }], startsAt: '2026-01-01T00:00:00Z', endsAt: '2030-01-01T00:00:00Z', status: 'active', visibility: 'public' });
  const u = user(); monuments.contribute(u, old.id, { item: 'pierre', qty: 50, requestId: rid() });
  assert.deepStrictEqual([info(old, u).phase, info(old, u).parts, P.rewards(u), stock(u).pierre], ['completed', undefined, [], 450]);
  err(() => monuments.saveMonument(old.id, { parts: cfg() }), 'has_real');
});

test('participation : recette du rang identique pour tous, 1 par jour (jour belge), renvoi sans second débit', () => {
  const m = opened({ total: 20 }), a = user(), b = user();
  assert.deepStrictEqual([info(m, a).parts.next.recipe, info(m, b).parts.next.recipe], [{ pierre: 5 }, { pierre: 5 }]);
  const key = rid(), n = info(m, a).parts.next;
  assert.deepStrictEqual([give(m, a, T0, key).rank, P.participate(a, m.id, { requestId: key, rank: n.rank, version: n.version }, { nowMs: T0 }).duplicate], [1, true]);
  assert.deepStrictEqual([stock(a).pierre, info(m, a).progress.done, info(m, a).parts.today, info(m, a).parts.next.wait], [495, 1, 1, true]);
  err(() => give(m, a), 'daily_done'); err(() => give(m, a, Date.parse('2027-01-10T22:59:00Z')), 'daily_done');
  assert.strictEqual(give(m, a, Date.parse('2027-01-10T23:01:00Z')).rank, 2, 'minuit à Bruxelles');
  assert.deepStrictEqual([stock(a).pierre, stock(a).charbon, info(m, b).parts.next.recipe], [490, 495, { pierre: 5 }], 'le rang de A ne change pas la recette de B');
  err(() => P.participate(b, m.id, { requestId: rid(), rank: 2, version: n.version }, { nowMs: T0 }), 'stale_rank'); err(() => P.participate(b, m.id, { requestId: 'x', rank: 1 }), 'bad_request_id');
  err(() => monuments.contribute(b, m.id, { item: 'pierre', qty: 1, requestId: rid() }), 'parts_only');
  assert.deepStrictEqual(info(m, a).brought, { pierre: 10, charbon: 5 });
});

test('refus : matériau manquant, brouillon, chantier fini : aucun débit, aucune part', () => {
  const m = opened({ total: 5, tiers: [{ pierre: 5, argile: 2 }] }), u = user({ pierre: 100, argile: 1 }), n = info(m, u).parts.next;
  assert.strictEqual(n.afford, false);
  assert.throws(() => give(m, u), e => e.code === 'insufficient_stock' && e.extra.missing[0].missing === 1);
  err(() => P.participate(u, m.id, { requestId: rid(), rank: 1, version: n.version }, { nowMs: T0 + 60 * DAY }), 'ended');
  err(() => P.participate(u, draft().id, { requestId: rid(), rank: 1, version: n.version }, { nowMs: T0 }), 'not_found');
  assert.deepStrictEqual([stock(u), info(m, u).progress.done], [{ pierre: 100, argile: 1 }, 0]);
});

test('dernière part : une seule gagne, droits figés une fois, bonus nul tant que le monument n\'est pas posé', () => {
  const m = opened({ total: 4 }), [a, b, x] = [user(), user(), user()];
  give(m, a); give(m, a, T0 + DAY); give(m, b, T0 + DAY);
  const nx = info(m, x, T0 + DAY).parts.next;
  assert.strictEqual(give(m, b, T0 + 2 * DAY).completed, true);
  err(() => P.participate(x, m.id, { requestId: rid(), rank: 1, version: nx.version }, { nowMs: T0 + DAY }), 'completed');
  assert.strictEqual(stock(x).pierre, 500);
  assert.deepStrictEqual([a, b, x].map(u => P.rewards(u).map(r => r.cents)), [[50], [50], []]); assert.deepStrictEqual(H.bonusesOf(a), {});
  assert.throws(() => c().prepare('UPDATE monument_rewards SET cents = 99').run(), /figé/); assert.throws(() => c().prepare('DELETE FROM monument_parts').run(), /ajout seul/);
});

test('monument personnel : maison requise, unique, refus sans perte, déplacement, rangement et nouvelle pose gratuits', () => {
  const m = opened({ total: 1 }), u = user(), z = user(); give(m, u);
  const put = (uid, x, y, requestId = rid()) => P.place(uid, { monumentId: m.id, x, y, requestId });
  err(() => put(u, 13, 17), 'house_required'); settled(u); settled(z); err(() => put(z, 13, 17), 'not_found');
  // Projets ouverts des essais précédents fermés (#234) : à partir du 10/01/2027, y participer serait une vraie action à signaler.
  c().prepare("UPDATE monuments SET status = 'archived' WHERE id <> ?").run(m.id);
  assert.strictEqual(village.playerView(u).monuments.todo, false, 'maison seule : aucune place, le droit attend');
  err(() => put(u, 12, 12), 'collision'); err(() => put(u, 0, 0), 'not_owned'); assert.strictEqual(P.rewards(u)[0].buildingId, null);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 4, 3, 1)").run(u);
  assert.strictEqual(village.playerView(u).monuments.todo, true, 'place libre : monument à poser');
  const wallet = db.getUserSave(u).data, before = stock(u), at = { x: 16, y: 12 }; put(u, at.x, at.y);
  assert.deepStrictEqual(H.bonusesOf(u), { pierre: [{ id: `monument:${m.id}`, cents: 100 }] }); err(() => put(u, at.x, at.y), 'already_placed');
  const b = village.playerView(u).buildings.find(v => v.kind === 'monument'); assert.deepStrictEqual([b.type, b.w, b.h], [`monument_${m.id}`, 2, 2]);
  village.move(u, { buildingId: b.id, x: at.x + 2, y: at.y + 1, requestId: rid() });
  P.remove(u, { buildingId: b.id, requestId: rid() }); assert.deepStrictEqual([H.bonusesOf(u), P.rewards(u).length], [{}, 1]);
  put(u, at.x, at.y); assert.strictEqual(P.rewards(u).length, 1); err(() => P.remove(u, { buildingId: village.playerView(u).buildings.find(v => v.kind === 'house').id, requestId: rid() }), 'not_found');
  assert.strictEqual(db.getUserSave(u).data, wallet); assert.deepStrictEqual(stock(u), before);
});

/** Joueur avec un bonus de `cents` centièmes de pierre, sans passer par un village. */
function withBonus(cents) {
  const u = user({}); const m = opened({ total: 100, budget: 100 });
  c().prepare('INSERT INTO monument_rewards (monument_id, user_id, parts, total, budget, item, cents) VALUES (?, ?, 1, 100, 100, ?, ?)').run(m.id, u, 'pierre', cents);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, 0, 0, 2, 2)").run(u, P.typeOf(m.id));
  return u;
}
const rest = u => H.restOf(u).pierre ?? 0;

test('récolte : 100 × 0,01 = 1 exactement, cumul Forge + monument 1,3, matériau ciblé seulement', () => {
  const u = withBonus(1); mine(u, 'pierre', 40);   // premier passage : aucun rattrapage
  assert.deepStrictEqual([stock(u).pierre, rest(u)], [undefined, 0]);
  for (let i = 0; i < 99; i++) mine(u, 'pierre', 1);
  assert.deepStrictEqual([stock(u).pierre, rest(u)], [undefined, 99]); mine(u, 'pierre', 1); assert.deepStrictEqual([stock(u).pierre, rest(u)], [1, 0]);
  mine(u, 'gres', 50); assert.deepStrictEqual([stock(u).gres, rest(u)], [undefined, 0]);
  assert.strictEqual(Y.perBlock({}, [Y.forgeBonus(2), { id: 'monument:1', cents: 10 }]), 130);
  const row = monuments.playerView(withBonus(8)).harvest; assert.deepStrictEqual(row, { pierre: 8 });
});

test('récolte : blocs automatiques, fausses déclarations, renvoi, changement de saison et interrupteur', () => {
  const u = withBonus(50), id = db.getActiveSeason().id; mine(u, 'pierre', 0);
  mine(u, 'pierre', 10, { claim: 0, manual: 0 }); assert.strictEqual(rest(u), 0, 'Auto-Dig : rien');
  mine(u, 'pierre', 0, { claim: 1000 }); assert.deepStrictEqual([stock(u).pierre, rest(u)], [undefined, 0], 'déclaré sans bloc manuel validé : rien');
  const v = withBonus(50); mine(v, 'pierre', 0); mine(v, 'pierre', 4); assert.strictEqual(stock(v).pierre, 2);
  H.processSave(v, { seasonId: id, manualByType: { ...hand[v] } }); assert.strictEqual(stock(v).pierre, 2, 'même sauvegarde : une seule fois');
  assert.strictEqual(H.processSave(v, { seasonId: id + 1, manualByType: { pierre: 9999 } }), null);
  H.setEnabled(false, 'test'); mine(v, 'pierre', 10); assert.strictEqual(stock(v).pierre, 2); H.setEnabled(true, 'test'); mine(v, 'pierre', 2); assert.strictEqual(stock(v).pierre, 3, 'pause jamais rattrapée');
});

test('la récolte n\'écrit que le stock : classement, badges, sauvegardes, œufs identiques', () => {
  const u = withBonus(50); mine(u, 'pierre', 0);
  const names = c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);
  const print = () => Object.fromEntries(names.map(n => [n, JSON.stringify(c().prepare(`SELECT * FROM "${n}"`).all())]));
  const before = print(); mine(u, 'pierre', 10); const after = print();
  assert.deepStrictEqual(names.filter(n => before[n] !== after[n]).sort(), ['badge_player_stats', 'harvest_cursors', 'inventory_fractions', 'inventory_ledger', 'inventory_stock'], 'badge_player_stats : écrit par le test');
});

test('raccourci : « ! » seulement si une action est possible maintenant', () => {
  c().prepare("UPDATE monuments SET status = 'archived'").run();
  const u = user(), poor = user({}), todo = (x, t = T0) => P.summary(x, { nowMs: t }).todo;
  assert.strictEqual(todo(u), false); const m = opened({ total: 5 });
  assert.deepStrictEqual([todo(u), todo(poor)], [true, false]); give(m, u); assert.deepStrictEqual([todo(u), todo(u, T0 + DAY)], [false, true]);
});

test('premier projet : brouillon invisible, inséré une seule fois, jamais ouvert seul', () => {
  P.seedFirst(); P.seedFirst();
  const l = c().prepare("SELECT id, status, visibility, recipe FROM monuments WHERE slug = 'premier-mineur'").all();
  assert.deepStrictEqual(l.map(x => [x.status, x.visibility, x.recipe]), [['draft', 'preview', '[]']]);
  const m = monuments.getMonument(l[0].id); assert.ok(m.parts.total >= 1 && m.parts.budget <= 100 && !m.parts.lockedAt); assert.strictEqual(info(m, user()), undefined);
  assert.ok(m.stages.every(s => monuments.stageImage(s.image)), 'cinq illustrations livrées'); assert.ok(monuments.stageImage('asset:premier-mineur-sprite'));
  monuments.deleteMonument(m.id); P.seedFirst(); assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM monuments WHERE slug = 'premier-mineur'").get().n, 0, 'supprimé par l\'admin : jamais recréé');
});

test('client : textes en 4 langues, liens, bulle au centre, anciens chemins et repli', () => {
  for (const T of [mon._txt, vil.TXT]) for (const k of Object.keys(T.fr).filter(k => /^(p_|my_|vt_|mon_)/.test(k))) for (const l of ['en', 'nl', 'es']) assert.ok(T[l][k], `${l}.${k}`);
  const main = fs.readFileSync(path.join(root, 'public/js/main.js'), 'utf8'), disc = fs.readFileSync(path.join(root, 'public/js/discover.js'), 'utf8'), v = fs.readFileSync(path.join(root, 'public/js/village.js'), 'utf8');
  assert.match(main, /link === 'monuments' && typeof DigVillage !== 'undefined' && DigVillage\.openMonuments\('mon'\)/); assert.match(main, /monuments: 'mon'/);
  assert.match(disc, /monuments: \{ path: \['nav:village', 'vil:mon'\]/);
  assert.ok(v.indexOf("'vil-bub-mine'") < v.indexOf('dock.append(..._midBubbles())') && v.indexOf('dock.append(..._midBubbles())') < v.indexOf("'vil-crops-open'"));
});

test('client : compteur par matériau dans la destruction à la main, jamais dans la bombe', () => {
  const main = fs.readFileSync(path.join(root, 'public/js/main.js'), 'utf8'), at = main.indexOf('seasonStats.manualByType || (');
  const owner = main.slice(0, at).match(/^(?:async )?function (\w+)\(/gm).pop();
  assert.match(owner, /handleBlockDestroyed/); assert.strictEqual(main.split('seasonStats.manualByType || (').length, 2);
  assert.match(main.slice(main.lastIndexOf('if (', at - 1), at), /isManual && minedId && !type\.isChest && !festiveId && !Blocks\.current\.runeId && shown === type/);
});
