/**
 * Tests #93 — règle ferme du propriétaire du 05/12/2026 (issuecomment-7445032730) :
 *   - souvenirs du MOIS : quantité ×1, ×2, ×3 (dans l'inventaire et sur la carte, ×1 compris), bonus #81
 *     identique à ×1 et à ×3 (un par type) ;
 *   - objets de la collection de la SEMAINE : jamais de double, ni par le moteur des doubles mensuels
 *     (mintDuplicate refuse tout ce qui n'est pas un souvenir mensuel), ni par une sauvegarde envoyée via
 *     l'API (identifiant répété / quantité n > 1 ramenés à 1, journalisé, l'objet reste possédé) ;
 *   - drop serveur d'un objet hebdo déjà possédé : rien de nouveau ;
 *   - UX : légende courte des souvenirs du mois (FR/EN/NL/ES/IT), pendant de « un seul exemplaire ».
 * Base temporaire hors server/data/. Lancer : npm test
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
const dir = makeTmpDir('dig-souvenirs-93c-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const ev           = require('../server/monthlyEvents');
const drafts       = require('../server/microBonusDrafts');
const se           = require('../server/souvenirEffects');
const inv          = require('../server/souvenirInventory');
const pity         = require('../server/collectionPity');
const collectionCatalog = require('../server/collectionCatalog');

const NOV = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/events/novembre-histoire-2026.json'), 'utf8'));
const conn = () => db.getDb();
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let seq = 0;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`mw_${++seq}`, 'x').lastInsertRowid;
const qty = (u, e, i) => inv.inventory(u).items[`${e}/${i}`]?.qty ?? 0;

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  ev.init();
  drafts.init();
  se.init();
  collectionCatalog.init();
  pity.init();
  ev.createEvent(NOV);
  conn().prepare("UPDATE monthly_events SET audience = 'public' WHERE id = ?").run(NOV.id);
  se.sync();   // bonus #81 attribués à chaque souvenir publié
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('souvenirs du mois : ×1 → ×2 → ×3, bonus #81 identique (un par type)', () => {
  const u = newUser();
  const item = NOV.items[0].id;
  conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)')
    .run(u, NOV.id, item, '2026-11-10T10:00:00Z');
  const prevMode = se.mode();
  se.setMode('on');
  try {
    assert.strictEqual(qty(u, NOV.id, item), 1);
    const at1 = { bonuses: se.forPlayer(u).bonuses, totals: se.playerTotals(u) };
    assert.strictEqual(at1.totals.types, 1, 'le souvenir porte un bonus #81');
    assert.ok(at1.bonuses.length >= 1);
    const rule = { maxCopies: 3 };
    assert.strictEqual(inv.mintDuplicate(u, NOV.id, item, rule), 2);
    assert.strictEqual(inv.mintDuplicate(u, NOV.id, item, rule), 3);
    assert.strictEqual(inv.mintDuplicate(u, NOV.id, item, rule), null, 'plafond : 3 exemplaires');
    const it = inv.inventory(u).items[`${NOV.id}/${item}`];
    assert.deepStrictEqual([it.qty, it.duplicates, it.tradeable], [3, 2, 2]);
    assert.deepStrictEqual(se.forPlayer(u).bonuses, at1.bonuses, '×3 : exactement les bonus de ×1');
    assert.deepStrictEqual(se.playerTotals(u), at1.totals, '×3 : mêmes totaux serveur qu\'à ×1');
  } finally { se.setMode(prevMode); }
});

test('moteur des doubles : jamais pour un objet de la collection de la semaine ni un identifiant inconnu', () => {
  const u = newUser();
  for (const [e, i] of [['origines', 'fossile'], ['w49', 'w49_item'], [NOV.id, 'nexiste_pas']]) {
    assert.strictEqual(inv.mintDuplicate(u, e, i, { maxCopies: 10 }), null, `${e}/${i}`);
  }
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM souvenir_copies WHERE user_id = ?').get(u).n, 0);
  // Toute copie existante appartient à un souvenir mensuel
  assert.strictEqual(conn().prepare(`SELECT COUNT(*) AS n FROM souvenir_copies c
      WHERE NOT EXISTS (SELECT 1 FROM monthly_event_items i WHERE i.event_id = c.event_id AND i.id = c.item_id)`).get().n, 0);
});

test('sauvegarde via l\'API : objet de collection en double ou n > 1 ramené à UN exemplaire, journalisé, rien retiré', () => {
  const u = newUser();
  const data = { collection: ['w49_0', 'w49_1', 'w49_0', 'w49_0'],
    collectionMeta: { w49_0: { at: 1, n: 3, season: 49 }, w49_1: { at: 2, n: 1, season: 49 } } };
  pity.mergeInto(u, data, { strip: true });
  assert.deepStrictEqual(data.collection, ['w49_0', 'w49_1'], 'chaque objet reste possédé, une seule fois');
  assert.deepStrictEqual(data.collectionMeta.w49_0, { at: 1, n: 1, season: 49 });
  assert.deepStrictEqual(data.collectionMeta.w49_1, { at: 2, n: 1, season: 49 });
  const log = conn().prepare("SELECT metadata FROM user_events WHERE user_id = ? AND event_type = 'collection_unique_normalized'").all(u);
  assert.strictEqual(log.length, 1, 'correction journalisée, jamais silencieuse');
  assert.deepStrictEqual(JSON.parse(log[0].metadata), { ids: ['w49_0'], meta: ['w49_0'] });
  // Sauvegarde propre : rien n'est modifié ni journalisé ; lecture (sans strip) : aucun changement
  const clean = { collection: ['a', 'b'], collectionMeta: { a: { at: 1, n: 1 } } };
  assert.strictEqual(pity.enforceUnique(u, clean), null);
  assert.deepStrictEqual(clean, { collection: ['a', 'b'], collectionMeta: { a: { at: 1, n: 1 } } });
  const readOnly = { collection: ['x', 'x'] };
  pity.mergeInto(u, readOnly);
  assert.deepStrictEqual(readOnly.collection, ['x', 'x'], 'lecture : la sauvegarde stockée n\'est jamais réécrite');
});

test('chance croissante : un objet hebdo déjà possédé n\'est jamais retiré au sort (rien de nouveau)', () => {
  // processSave ignore les objets présents dans la sauvegarde ; un objet déjà trouvé par le serveur reste figé
  const src = read('server/collectionPity.js');
  assert.match(src, /if \(owned\.has\(it\.id\) \|\| depth < it\.drop\.minDepth\) continue;/);
  assert.match(src, /if \(row\?\.found_at\) continue;/);
  assert.match(src, /WHERE collection_pity\.found_at IS NULL/);
  // Coffres : seulement un objet manquant
  assert.match(read('server/chestShop.js'), /COLLECTION_ITEM_IDS\.filter\(id => !have\.includes\(id\)\)/);
});

test('UX : légende des souvenirs du mois (×N, doubles pour les échanges) en FR/EN/NL/ES/IT, ×1 toujours affiché', () => {
  const ctx = { console, localStorage: { getItem: () => null, setItem() {} }, document: { documentElement: {}, querySelectorAll: () => [] } };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/i18n.js').replace('return { init,', 'return { _T: T, init,')}\n;this.I18n = I18n;`, ctx);
  const T = ctx.I18n._T;
  for (const l of ['fr', 'en', 'nl', 'es']) {
    const s = T[l].collection.month_rule;
    assert.ok(typeof s === 'string' && s.includes('×1') && s.includes('×3'), l);
    assert.ok(T[l].collection.week_unique, `${l} : règle hebdo inchangée`);
  }
  assert.match(read('public/js/locales/it.js'), /"month_rule": "Quantità ×1, ×2, ×3/);
  const main = read('public/js/main.js');
  // #114 (retour du propriétaire du 06/12) : la règle des doubles n'est plus un paragraphe de la vue, seulement
  // dans le ? « Souvenirs du mois » (help.topics.monthly : ×1, ×2, ×3…, un double ne multiplie pas son bonus)
  assert.doesNotMatch(main, /t\('collection\.month_rule'\)/);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.match(T[l].help.topics.monthly.short, /×1, ×2, ×3/, `${l} : règle dans le ?`);
  assert.match(main, /×\$\{Math\.max\(1, Number\(it\.qty\) \|\| 1\)\}/, 'carte : ×1 explicite');
});
