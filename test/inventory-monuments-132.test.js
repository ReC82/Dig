/**
 * Inventaire permanent et monuments communautaires (#132), sur le cadre d'avant-premières (#131).
 *
 * Partie 1 (modules, base temporaire) : crédit unique par bloc validé (manuel/auto/mixte = blocs validés par le
 * serveur), aucun rétro-crédit, coffres/festifs exclus, OFF = rien, changement de saison sans perte, portée bac à
 * sable vs réelle séparée, dons : refus (stock, besoin restant, recette, dates, terminé), idempotence, journal en
 * ajout seul, administration (recette sous le donné réel, GO public, suppression).
 * Partie 2 (HTTP réel) : 404 pour un autre compte et quand OFF, 401 invité, injection admin, dons concurrents
 * (jamais de stock négatif ni de dépassement), même clé en parallèle = un seul débit, reset du bac à sable sans
 * toucher sauvegardes/comptes/classement, image IA sans plafond obligatoire (#154), refusée si un plafond activé est dépassé (factice),
 * validation de l'image, interface FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-monuments-132-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');

const INV = 'inventory', MON = 'monuments';
/** Les deux drapeaux au même mode (cas courant). */
const both = (input) => { previews.updateSettings(INV, input); previews.updateSettings(MON, input); };
const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);
let season, seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`mon_user_${++seq}`, 'x').lastInsertRowid;
function setAccepted(userId, depth, seasonId = season.id) {
  db.upsertDepthTracking(userId, { season_id: seasonId, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: depth, last_gap: 0, updated_ms: T0, dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
}
/** Une sauvegarde : le client déclare ses compteurs par type, le serveur valide (badges) puis crédite l'inventaire. */
const saveMined = (userId, minedByType) => { badges.processSave(userId, { stats: { minedByType } }, { nowMs: T0 }); return monuments.processSave(userId); };
const rid = () => crypto.randomBytes(8).toString('hex');
const realStock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ?').all(uid).map(r => [r.item, r.qty]));

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init();
  season = db.getActiveSeason();
  assert.ok(season);
});

test('seed : 3 Pères Noël (pierre, fer, or) en avant-première, recettes en matériaux réels, idempotent', () => {
  monuments.init(); monuments.init();
  const all = monuments.allMonuments();
  assert.deepStrictEqual(all.map(m => m.slug), ['noel-2026-pere-noel-pierre', 'noel-2026-pere-noel-fer', 'noel-2026-pere-noel-or']);
  for (const m of all) {
    assert.strictEqual(m.visibility, 'preview', 'jamais public par défaut');
    assert.strictEqual(m.status, 'active');
    for (const x of m.recipe) assert.ok(monuments.materials().has(x.item), x.item);
    for (const l of monuments.LANGS) assert.ok(m.names[l] && m.descriptions[l] && m.rewardNote[l], `${m.slug} ${l}`);
  }
  const need = m => m.recipe.reduce((a, b) => a + b.qty, 0);
  assert.ok(need(all[0]) < need(all[1]) || all[1].recipe[0].item !== all[0].recipe[0].item, 'difficulté croissante');
  assert.ok(!monuments.materials().has('coffre_bois') && !monuments.materials().has('festif_paquet_cadeau'), 'coffres et festifs exclus');
});

test('OFF : aucun crédit, aucun curseur ; routes refusées (404)', () => {
  const u = newUser();
  setAccepted(u, 50);
  assert.strictEqual(saveMined(u, { terre_meuble: 10 }), null);
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM inventory_cursors').get().n, 0);
  assert.throws(() => monuments.playerView(u), e => e.status === 404 && e.code === 'preview_off');
  assert.throws(() => monuments.contribute(u, 1, { item: 'pierre', qty: 1, requestId: rid() }), e => e.status === 404);
});

test('bac à sable : crédit unique par bloc validé, pas de rétro-crédit, exclusions, saison suivante, autre compte isolé', () => {
  const lody = newUser(), other = newUser();
  previews.updateSettings(INV, { mode: 'private', privateAccounts: [lody] });
  setAccepted(lody, 20);
  // Avant l'ouverture : 20 blocs validés (badges seuls) ; à l'ouverture, aucun rétro-crédit
  badges.processSave(lody, { stats: { minedByType: { terre_meuble: 20 } } }, { nowMs: T0 });
  const first = monuments.processSave(lody);
  assert.deepStrictEqual(first, { scope: 'sandbox', credited: {}, started: true });
  assert.deepStrictEqual(monuments.stockOf('sandbox', lody), {});
  // 5 terre + 3 pierre + 2 coffres validés : 8 matériaux, coffres exclus
  setAccepted(lody, 30);
  const r = saveMined(lody, { terre_meuble: 25, pierre: 3, vieille_caisse: 2 });
  assert.deepStrictEqual(r.credited, { terre_meuble: 5, pierre: 3 });
  // Même sauvegarde renvoyée / compteurs gonflés sans profondeur validée : rien de plus
  assert.deepStrictEqual(saveMined(lody, { terre_meuble: 25, pierre: 3, vieille_caisse: 2 }).credited, {});
  assert.deepStrictEqual(saveMined(lody, { terre_meuble: 999, pierre: 999 }).credited, {}, 'un coup ou un compteur déclaré sans bloc validé ne crédite rien');
  assert.deepStrictEqual(monuments.stockOf('sandbox', lody), { terre_meuble: 5, pierre: 3 });
  assert.deepStrictEqual(realStock(lody), {}, 'rien dans l\'inventaire réel en avant-première');
  // Saison suivante : stock conservé, crédit qui continue
  const s2 = db.createSeason(`S132-${Date.now()}`, '2026-12-14 00:00:00', '2026-12-21 00:00:00', 'scheduled');
  setAccepted(lody, 4, s2.id);
  db.getDb().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(season.id);
  db.getDb().prepare("UPDATE seasons SET status = 'active' WHERE id = ?").run(s2.id);
  const r2 = saveMined(lody, { terre_meuble: 1000, pierre: 1003 });
  assert.strictEqual(Object.values(r2.credited).reduce((a, b) => a + b, 0), 4, 'bornée par la profondeur validée de la nouvelle saison');
  assert.strictEqual(Object.values(monuments.stockOf('sandbox', lody)).reduce((a, b) => a + b, 0), 12, 'permanent entre saisons');
  db.getDb().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(s2.id);
  db.getDb().prepare("UPDATE seasons SET status = 'active' WHERE id = ?").run(season.id);
  // Autre compte : pas listé → rien
  setAccepted(other, 10);
  assert.strictEqual(saveMined(other, { pierre: 10 }), null);
  assert.throws(() => monuments.playerView(other), e => e.status === 404);
});

test('dons : explicites, atomiques, idempotents, refus précis ; progression, classement, galerie', () => {
  const a = newUser(), b = newUser();
  both({ mode: 'pilot', privateAccounts: [a], pilotAccounts: [b] });
  const pierre = monuments.allMonuments().find(m => m.slug === 'noel-2026-pere-noel-pierre');
  previews.inject(INV, a, 'pierre', 100); previews.inject(INV, b, 'pierre', 100); previews.inject(INV, a, 'charbon', 50);
  const before = JSON.stringify(monuments.stockOf('sandbox', a));
  // Rien ne part sans don explicite
  assert.strictEqual(monuments.playerView(a, { nowMs: T0 }).monuments.find(m => m.id === pierre.id).progress.done, 0);
  assert.strictEqual(JSON.stringify(monuments.stockOf('sandbox', a)), before);
  const give = (u, item, qty, requestId = rid(), nowMs = T0) => monuments.contribute(u, pierre.id, { item, qty, requestId }, { nowMs });
  const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
  err(() => give(a, 'pierre', 101), 'insufficient_stock');
  err(() => give(a, 'charbon', 31), 'over_need');
  err(() => give(a, 'minerai_or', 1), 'not_in_recipe');
  err(() => give(a, 'pierre', 0), 'bad_qty');
  err(() => give(a, 'pierre', 1.5), 'bad_qty');
  err(() => monuments.contribute(a, pierre.id, { item: 'pierre', qty: 1, requestId: 'x' }), 'bad_request_id');
  err(() => give(a, 'pierre', 1, rid(), Date.parse('2026-11-30T12:00:00Z')), 'upcoming');
  err(() => give(a, 'pierre', 1, rid(), Date.parse('2027-01-02T12:00:00Z')), 'ended');
  assert.strictEqual(JSON.stringify(monuments.stockOf('sandbox', a)), before, 'aucun refus ne touche au stock');
  const key = rid();
  const g1 = give(a, 'pierre', 60, key);
  assert.strictEqual(g1.stockLeft, 40); assert.strictEqual(g1.remaining, 80);
  const g1b = give(a, 'pierre', 60, key);
  assert.strictEqual(g1b.duplicate, true, 'renvoi : même résultat'); assert.strictEqual(monuments.stockOf('sandbox', a).pierre, 40, 'un seul débit');
  err(() => give(a, 'pierre', 5, key), 'request_reused');
  give(b, 'pierre', 80);
  err(() => give(a, 'pierre', 1), 'item_complete');
  const v = monuments.playerView(a, { nowMs: T0 }).monuments.find(m => m.id === pierre.id);
  assert.strictEqual(v.progress.items.find(x => x.item === 'pierre').remaining, 0);
  assert.deepStrictEqual(v.contributors.map(c => [c.rank, c.units, c.me]), [[1, 80, false], [2, 60, true]]);
  assert.strictEqual(v.mine.items.pierre, 60);
  give(a, 'charbon', 30);
  previews.inject(INV, b, 'gres', 120);
  assert.strictEqual(monuments.completions('sandbox').length, 0, 'pas d\'instantané avant l\'achèvement');
  const done = give(b, 'gres', 120);
  assert.strictEqual(done.completed, true);
  // Achèvement : contributeurs figés une fois (rang, unités, part, détail) pour une attribution future traçable
  const snap = monuments.completions('sandbox').find(x => x.monumentId === pierre.id);
  assert.ok(snap); assert.strictEqual(snap.need, 290);
  assert.deepStrictEqual(snap.contributors.map(c => [c.rank, c.userId, c.units]), [[1, b, 200], [2, a, 90]]);
  assert.deepStrictEqual(snap.contributors[0].items, { pierre: 80, gres: 120 });
  assert.strictEqual(monuments.completions('real').length, 0, 'jamais d\'instantané réel pour des dons de test');
  assert.throws(() => db.getDb().prepare('UPDATE monument_completions SET need = 1').run(), /figé/);
  assert.strictEqual(monuments.playerView(b, { nowMs: T0 }).monuments.find(m => m.id === pierre.id).phase, 'completed');
  err(() => give(a, 'charbon', 1), 'completed');
  const h = monuments.history(a, { monumentId: pierre.id });
  assert.strictEqual(h.mine.length, 2); assert.strictEqual(h.recent.length, 4);
  // Journal réel en ajout seul ; les dons de TEST se réinitialisent avec le bac à sable (compte puis partagé)
  assert.throws(() => db.getDb().prepare('UPDATE monument_contributions SET qty = 1').run(), /ajout seul/);
  const r = previews.resetSandbox(MON, a, { confirm: MON });
  assert.ok(r.deleted >= 2);
  assert.strictEqual(monuments.history(a).mine.length, 0);
  assert.strictEqual(monuments.playerView(b, { nowMs: T0 }).monuments.find(m => m.id === pierre.id).progress.done, 200, 'dons de b conservés');
  assert.strictEqual(monuments.completions('sandbox').length, 0, 'achèvement de test retiré avec les dons de test de a');
  assert.ok(previews.sandboxCounts(MON, 0).extra > 0);
  previews.resetSandbox(MON, 0, { confirm: MON });
  assert.strictEqual(monuments.playerView(b, { nowMs: T0 }).monuments.find(m => m.id === pierre.id).progress.done, 0);
});

test('public (après GO) : portée réelle séparée, nouveau curseur sans rétro-crédit, dons réels non effaçables', () => {
  const u = newUser();
  both({ mode: 'private', privateAccounts: [u] });
  setAccepted(u, 10); saveMined(u, { pierre: 10 });
  setAccepted(u, 15); saveMined(u, { pierre: 15 });
  assert.strictEqual(monuments.stockOf('sandbox', u).pierre, 5);
  both({ mode: 'public', go: 'GO', note: 'test #132' });
  assert.deepStrictEqual(saveMined(u, { pierre: 15 }).started, true, 'nouvelle portée : aucun rétro-crédit');
  assert.deepStrictEqual(realStock(u), {}, 'aucun transfert du stock de test vers le réel');
  setAccepted(u, 40); saveMined(u, { pierre: 40 });
  assert.deepStrictEqual(realStock(u), { pierre: 25 });
  // Monument encore « avant-première » : invisible en public
  const fer = monuments.allMonuments().find(m => m.slug === 'noel-2026-pere-noel-pierre');
  assert.throws(() => monuments.contribute(u, fer.id, { item: 'pierre', qty: 1, requestId: rid() }, { nowMs: T0 }), e => e.status === 404);
  assert.throws(() => monuments.saveMonument(fer.id, { visibility: 'public' }), e => e.code === 'go_required');
  monuments.saveMonument(fer.id, { visibility: 'public', go: 'GO' });
  monuments.contribute(u, fer.id, { item: 'pierre', qty: 20, requestId: rid() }, { nowMs: T0 });
  assert.deepStrictEqual(realStock(u), { pierre: 5 });
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ?').get(u).n, 2);
  assert.throws(() => db.getDb().prepare("DELETE FROM monument_contributions WHERE scope = 'real'").run(), /ajout seul/);
  assert.throws(() => db.getDb().prepare('DELETE FROM inventory_ledger').run(), /ajout seul/);
  assert.throws(() => monuments.saveMonument(fer.id, { recipe: [{ item: 'pierre', qty: 10 }] }), e => e.code === 'below_given');
  assert.throws(() => monuments.deleteMonument(fer.id), e => e.code === 'has_real');
  both({ mode: 'off' });
});

test('admin : ajout, validations, suppression d\'un brouillon', () => {
  const bad = (input, code) => assert.throws(() => monuments.saveMonument(null, input), e => e.code === code, code);
  const ok = { slug: 'test-sapin', names: { fr: 'Sapin' }, recipe: [{ item: 'pierre', qty: 10 }], startsAt: '2026-12-10T00:00:00Z', endsAt: '2026-12-20T00:00:00Z' };
  bad({ ...ok, slug: 'X' }, 'bad_slug');
  bad({ ...ok, names: { en: 'Tree' } }, 'bad_text');
  bad({ ...ok, recipe: [{ item: 'coffre_bois', qty: 1 }] }, 'bad_item');
  bad({ ...ok, recipe: [{ item: 'pierre', qty: 1 }, { item: 'pierre', qty: 2 }] }, 'bad_recipe');
  bad({ ...ok, endsAt: '2026-12-01T00:00:00Z' }, 'bad_dates');
  bad({ ...ok, startsAt: 'demain' }, 'bad_date');
  const m = monuments.saveMonument(null, ok);
  assert.strictEqual(m.status, 'draft'); assert.strictEqual(m.visibility, 'preview');
  assert.throws(() => monuments.saveMonument(null, ok), e => e.code === 'slug_taken');
  assert.throws(() => monuments.saveMonument(m.id, { slug: 'autre' }), e => e.code === 'slug_locked');
  monuments.saveMonument(m.id, { status: 'active', names: { fr: 'Sapin', en: 'Tree' } });
  assert.deepStrictEqual(monuments.deleteMonument(m.id), { deleted: true });
  const acts = db.getDb().prepare('SELECT action FROM monument_audit WHERE monument_id = ? ORDER BY id').all(m.id).map(r => r.action);
  assert.deepStrictEqual(acts, ['create', 'update', 'delete']);
});

test('drapeaux séparés (16/12) : inventaire seul, monuments seuls, monuments en avant-première sur inventaire réel', () => {
  const u = newUser(), lody = newUser();
  previews.updateSettings(INV, { mode: 'public', go: 'GO', note: 'test séparation' });
  previews.updateSettings(MON, { mode: 'off' });
  // Inventaire public seul : collecte réelle, vue sans monuments, dons et journal refusés (404)
  setAccepted(u, 5); saveMined(u, { pierre: 5 });
  setAccepted(u, 9); assert.deepStrictEqual(saveMined(u, { pierre: 9 }).credited, { pierre: 4 });
  const v = monuments.playerView(u, { nowMs: T0 });
  assert.deepStrictEqual([v.scope, v.monumentsEnabled, v.monuments.length], ['real', false, 0]);
  assert.deepStrictEqual(monuments.accessInfo(u), { inventory: true, monuments: false, sandbox: false });
  const pid = monuments.allMonuments()[0].id;
  assert.throws(() => monuments.contribute(u, pid, { item: 'pierre', qty: 1, requestId: rid() }, { nowMs: T0 }), e => e.status === 404);
  assert.throws(() => monuments.history(u), e => e.status === 404);
  // Monuments en avant-première pour lody, inventaire public : dons de TEST depuis le stock de test « monuments »,
  // jamais depuis le vrai inventaire (aucun transfert dans un sens ou dans l'autre)
  previews.updateSettings(MON, { mode: 'private', privateAccounts: [lody] });
  setAccepted(lody, 6); saveMined(lody, { pierre: 6 });
  setAccepted(lody, 10); saveMined(lody, { pierre: 10 });
  assert.deepStrictEqual(realStock(lody), { pierre: 4 });
  const lv = monuments.playerView(lody, { nowMs: T0 });
  assert.deepStrictEqual([lv.scope, lv.monumentsEnabled, lv.monumentsSandbox], ['real', true, true]);
  assert.deepStrictEqual(lv.monumentStock, {}, 'le stock réel ne sert pas aux dons de test');
  assert.throws(() => monuments.contribute(lody, pid, { item: 'pierre', qty: 1, requestId: rid() }, { nowMs: T0 }), e => e.code === 'insufficient_stock');
  previews.inject(MON, lody, 'pierre', 3);
  monuments.contribute(lody, pid, { item: 'pierre', qty: 3, requestId: rid() }, { nowMs: T0 });
  assert.deepStrictEqual(realStock(lody), { pierre: 4 }, 'vrai inventaire intact');
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM monument_contributions WHERE scope = 'real' AND user_id = ?").get(lody).n, 0);
  assert.throws(() => monuments.playerView(u, { nowMs: T0 }).monuments.length ? null : monuments.contribute(u, pid, { item: 'pierre', qty: 1, requestId: rid() }), e => e.status === 404, 'un autre compte ne voit pas les monuments privés');
  previews.resetSandbox(MON, lody, { confirm: MON });
  // Monuments publics mais inventaire fermé : rien (les monuments exigent l'inventaire)
  previews.updateSettings(INV, { mode: 'off' });
  previews.updateSettings(MON, { mode: 'public', go: 'GO', note: 'test' });
  assert.strictEqual(saveMined(u, { pierre: 9 }), null);
  assert.throws(() => monuments.playerView(u), e => e.status === 404);
  assert.deepStrictEqual(monuments.accessInfo(u), { inventory: false, monuments: false, sandbox: false });
  assert.deepStrictEqual(realStock(u), { pierre: 4 }, 'stock réel conservé quand on ferme (aucune remise à zéro)');
  // Publique + propre entrée de jeu : pas de bouton « 🧪 Aperçu » pour tout le monde
  previews.updateSettings(INV, { mode: 'public', go: 'GO', note: 'test' });
  assert.deepStrictEqual(previews.listFor(u), []);
  both({ mode: 'off' });
});

test('tri par défaut : rareté décroissante, puis quantité ; même sauvegarde sur deux appareils = un seul crédit', () => {
  const u = newUser();
  previews.updateSettings(INV, { mode: 'public', go: 'GO', note: 'test tri' });
  setAccepted(u, 1); saveMined(u, {});
  setAccepted(u, 60);
  saveMined(u, { terre_meuble: 30, pierre: 20, minerai_fer: 6, rubis: 4 });
  // Deuxième appareil : il renvoie les mêmes compteurs (ou des compteurs plus anciens) → rien de plus
  saveMined(u, { terre_meuble: 30, pierre: 20, minerai_fer: 6, rubis: 4 });
  saveMined(u, { terre_meuble: 10, pierre: 5 });
  const v = monuments.playerView(u, { nowMs: T0 });
  assert.strictEqual(v.totalUnits, 60);
  const rank = { commun: 0, 'peu-commun': 1, rare: 2, epique: 3, legendaire: 4 };
  for (let i = 1; i < v.stock.length; i++) {
    const a = v.stock[i - 1], b = v.stock[i];
    assert.ok(rank[a.rarity] > rank[b.rarity] || (rank[a.rarity] === rank[b.rarity] && a.qty >= b.qty), `${a.item} avant ${b.item}`);
  }
  assert.strictEqual(v.stock[0].item, 'rubis');
  const M = require('../public/js/monuments.js');
  M._setSort('qty');
  assert.deepStrictEqual(M._sorted(v.stock).map(x => x.item)[0], 'terre_meuble');
  M._setSort('name');
  const names = M._sorted(v.stock).map(x => x.item);
  assert.deepStrictEqual(names, names.slice().sort());
  M._setSort('rarity');
  assert.deepStrictEqual(M._sorted(v.stock).map(x => x.item), v.stock.map(x => x.item));
  previews.updateSettings(INV, { mode: 'off' });
});

test('décision du propriétaire (16/12) : publication unique des deux drapeaux et des 3 monuments, choix du panel respecté', () => {
  const c = db.getDb();
  const PUB = monuments.OWNER_DECISIONS.slice(0, 1);
  const id = PUB[0].id;
  // Les tests précédents ont touché aux drapeaux (panel) : la décision ne les écrase pas
  let r = monuments.applyOwnerDecisions(PUB);
  assert.strictEqual(r.length, 1);
  assert.match(r[0].done.features.inventory, /inchangé/);
  assert.strictEqual(previews.settings(INV).mode, 'off');
  assert.deepStrictEqual(monuments.applyOwnerDecisions(PUB), [], 'jamais rejouée');
  // Base neuve (flags jamais touchés, monuments du seed) : tout devient public, une fois
  c.prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(id);
  c.prepare("DELETE FROM preview_features WHERE feature_key IN ('inventory', 'monuments')").run();
  c.prepare("UPDATE monuments SET visibility = 'preview', updated_by = 'seed #132' WHERE slug LIKE 'noel-2026-%'").run();
  // Annonce 🔜 Bientôt « Inventaire et monuments » (#121) publiée comme en production
  const news = require('../server/news');
  news.init();
  const soon = news.applySoonDecisions(news.SOON_DECISIONS.slice(0, 1))[0];
  assert.strictEqual(soon.outcome, 'applied');
  r = monuments.applyOwnerDecisions(PUB);
  assert.match(r[0].done.soon, /archivée/);
  assert.strictEqual(c.prepare('SELECT status FROM news_items WHERE id = ?').get(soon.newsId).status, 'archived');
  assert.deepStrictEqual(r[0].done.features, { inventory: 'public', monuments: 'public' });
  assert.deepStrictEqual(Object.values(r[0].done.monuments), ['public', 'public', 'public']);
  assert.strictEqual(previews.settings(INV).mode, 'public');
  assert.strictEqual(previews.settings(MON).mode, 'public');
  assert.match(previews.settings(INV).note, /GO public du propriétaire/);
  for (const m of monuments.allMonuments().filter(x => x.slug.startsWith('noel-2026-'))) assert.strictEqual(m.visibility, 'public');
  const u = newUser();
  assert.deepStrictEqual(monuments.accessInfo(u), { inventory: true, monuments: true, sandbox: false });
  // Premier passage après publication : curseur posé, AUCUN rétro-crédit des blocs déjà validés
  setAccepted(u, 30);
  badges.processSave(u, { stats: { minedByType: { pierre: 30 } } }, { nowMs: T0 });
  assert.deepStrictEqual(monuments.processSave(u), { scope: 'real', credited: {}, started: true });
  assert.deepStrictEqual(realStock(u), {});
  assert.deepStrictEqual(monuments.applyOwnerDecisions(PUB), []);
  assert.strictEqual(c.prepare("SELECT COUNT(*) n FROM preview_audit WHERE action = 'settings' AND actor LIKE 'décision issue132%'").get().n, 2);
  both({ mode: 'off' });
});

test('recalibrage (16/12 16:53) : recettes v2 ≥ 7 jours, appliquées une fois, jamais sur un choix du panel ni sous le donné', () => {
  const c = db.getDb();
  const dec = monuments.OWNER_DECISIONS.find(d => d.id === 'issue132-monument-recipes-v2-2026-12-16');
  assert.ok(dec, 'décision de recalibrage présente');
  const bySlug = slug => monuments.allMonuments().find(m => m.slug === slug);
  // Les recettes du seed sont déjà les v2 sur une base neuve ; on remet celles d'origine (état de la production)
  for (const [slug, r] of Object.entries(monuments.NOEL_2026_RECIPES_V1)) c.prepare('UPDATE monuments SET recipe = ? WHERE slug = ?').run(JSON.stringify(r), slug);
  // Le panel a modifié l'or entre-temps : son choix est conservé
  const or = bySlug('noel-2026-pere-noel-or');
  monuments.saveMonument(or.id, { recipe: [{ item: 'minerai_or', qty: 95 }, { item: 'rubis', qty: 10 }, { item: 'pierre', qty: 60 }] });
  c.prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(dec.id);
  const r = monuments.applyOwnerDecisions([dec]);
  assert.strictEqual(r.length, 1, JSON.stringify(r));
  assert.strictEqual(r[0].done.recipes['noel-2026-pere-noel-pierre'], '140 pierre + 120 gres + 30 charbon');
  assert.strictEqual(r[0].done.recipes['noel-2026-pere-noel-fer'], '70 minerai_fer + 90 granite + 40 charbon');
  assert.match(r[0].done.recipes['noel-2026-pere-noel-or'], /inchangée/);
  assert.deepStrictEqual(bySlug('noel-2026-pere-noel-or').recipe.map(x => x.qty), [95, 10, 60]);
  for (const m of monuments.NOEL_2026.slice(0, 2)) assert.deepStrictEqual(bySlug(m.slug).recipe, m.recipe);
  assert.deepStrictEqual(monuments.applyOwnerDecisions([dec]), [], 'jamais rejouée');
  assert.strictEqual(c.prepare('SELECT config_key FROM admin_config_decisions WHERE id = ?').get(dec.id).config_key, 'monuments_recipes');
  assert.ok(c.prepare("SELECT COUNT(*) n FROM monument_audit WHERE actor = ?").get(`décision ${dec.id}`).n >= 2, 'tracé dans le journal');
  // Simulation : au scénario central chaque monument dure au moins 7 jours, et encore ≥ 7 j avec 80 % des matériaux donnés
  const sim = require('../tools/balance/monument-sim');
  const recipes = Object.fromEntries(monuments.NOEL_2026.map(m => [m.slug, m.recipe]));
  assert.deepStrictEqual(recipes, sim.RECIPES_V2, 'simulateur et seed alignés');
  const mix = { pierre: 0.28, gres: 0.2, granite: 0.116, charbon: 0.103, minerai_fer: 0.0725, minerai_or: 0.0524, rubis: 0.0254, autres: 0.15 };
  for (const delta of [0.6, 0.8]) {
    const days = sim.simulate(recipes, Object.fromEntries(Object.entries(mix).map(([k, p]) => [k, 125 * p * delta])));
    for (const [slug, d] of Object.entries(days)) assert.ok(d != null && d >= 7, `${slug} : ${d} j (δ ${delta})`);
  }
  const central = sim.simulate(recipes, Object.fromEntries(Object.entries(mix).map(([k, p]) => [k, 125 * p * 0.6])));
  assert.ok(Object.values(central).every(d => d <= 15), `terminables avant le 31/12 au scénario central : ${JSON.stringify(central)}`);
  // Recalibrage refusé sous le déjà-donné réel : la garde de saveMonument s'applique toujours
  monuments.saveMonument(or.id, { recipe: monuments.NOEL_2026_RECIPES_V1['noel-2026-pere-noel-or'] });
});

test('télémétrie de participation : réel uniquement', () => {
  const t = monuments.telemetry({ nowMs: Date.now() });
  assert.ok(t.inventory.collectors >= 1);
  assert.ok(t.monuments.contributors >= 1, 'le don réel du test « public » est compté');
  assert.ok(Array.isArray(t.monuments.byMonument));
  const sandboxOnly = db.getDb().prepare("SELECT COUNT(DISTINCT user_id) n FROM monument_contributions WHERE scope = 'real'").get().n;
  assert.strictEqual(t.monuments.contributors, sandboxOnly);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_MONUMENTS || '3244';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(20).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}
function fingerprint(file) {
  const Database = require('better-sqlite3');
  const d = new Database(file, { readonly: true });
  try {
    const h = sql => crypto.createHash('sha256').update(JSON.stringify(d.prepare(sql).all())).digest('hex');
    return { users: h('SELECT * FROM users ORDER BY id'), saves: h('SELECT * FROM user_saves ORDER BY user_id'), rankings: h('SELECT * FROM season_rankings ORDER BY rowid') };
  } finally { d.close(); }
}

test('HTTP : accès par compte, dons concurrents, idempotence, reset isolé, image IA (plafond facultatif #154), FR/EN/NL/ES', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-monuments-132-http-');
  const dbFile = path.join(hdir, 'http.sqlite');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbFile,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } }
    assert.ok(up, log);
    // Projets de Noël ouverts autour de l'heure réelle du serveur (#234) : leur fin au 31/12 est vérifiée plus haut, horloge fournie.
    const seeded = new (require('better-sqlite3'))(dbFile);
    const around = h => new Date(Date.now() + h * 3_600_000).toISOString();
    assert.strictEqual(seeded.prepare('UPDATE monuments SET starts_at = ?, ends_at = ?').run(around(-1), around(24)).changes, 3);
    seeded.close();
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const lody = client(), other = client(), guest = client();
    for (const [cl, name] of [[lody, 'lody'], [other, 'mon_other']]) {
      assert.strictEqual((await cl('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' })).status, 200);
    }
    // OFF : 404 pour tous, 401 invité, admin protégé
    assert.strictEqual((await lody('GET', '/api/monuments')).status, 404);
    assert.strictEqual((await guest('GET', '/api/monuments')).status, 401);
    assert.strictEqual((await guest('GET', '/api/admin/monuments')).status, 401);
    assert.deepStrictEqual((await lody('GET', '/api/monuments/access')).body, { inventory: false, monuments: false, sandbox: false, creatures: false });
    assert.deepStrictEqual((await guest('GET', '/api/monuments/access')).body, { inventory: false, monuments: false, sandbox: false, creatures: false });
    let r;
    for (const k of [INV, MON]) {
      r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'private', privateAccounts: ['lody'] });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    assert.deepStrictEqual((await lody('GET', '/api/monuments/access')).body, { inventory: true, monuments: true, sandbox: true, creatures: false });
    assert.deepStrictEqual((await other('GET', '/api/monuments/access')).body, { inventory: false, monuments: false, sandbox: false, creatures: false });
    const view = await lody('GET', '/api/monuments');
    assert.strictEqual(view.status, 200);
    assert.strictEqual(view.body.sandbox, true);
    assert.strictEqual(view.body.monuments.length, 3);
    const o = await other('GET', '/api/monuments');
    assert.strictEqual(o.status, 404); assert.strictEqual(o.body.code, 'preview_off', 'même réponse que « fermé »');
    const pid = view.body.monuments[0].id;
    assert.strictEqual((await other('POST', `/api/monuments/${pid}/contribute`, { item: 'pierre', qty: 1, requestId: rid() })).status, 404);

    const before = fingerprint(dbFile);
    const lodyId = (await admin('GET', '/api/admin/previews')).body.features[0].settings.privateIds[0];
    r = await admin('POST', `/api/admin/previews/${INV}/sandbox/${lodyId}/inject`, { item: 'pierre', qty: 100, note: 'test' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    // 25 dons de 7 en parallèle (175 demandés) pour 100 en stock et 140 de besoin : jamais négatif, jamais au-delà
    const res = await Promise.all(Array.from({ length: 25 }, () => lody('POST', `/api/monuments/${pid}/contribute`, { item: 'pierre', qty: 7, requestId: rid() })));
    const okN = res.filter(x => x.status === 200).length;
    assert.strictEqual(okN, 14, res.map(x => x.status).join(','));
    assert.ok(res.filter(x => x.status !== 200).every(x => x.status === 409 && x.body.code === 'insufficient_stock'));
    let v = (await lody('GET', '/api/monuments')).body;
    assert.strictEqual(v.stock.find(s => s.item === 'pierre').qty, 2);
    assert.strictEqual(v.monuments[0].progress.items.find(x => x.item === 'pierre').given, 98);
    // Même clé envoyée 5 fois en parallèle : un seul débit
    const same = rid();
    const dup = await Promise.all(Array.from({ length: 5 }, () => lody('POST', `/api/monuments/${pid}/contribute`, { item: 'pierre', qty: 1, requestId: same })));
    assert.ok(dup.every(x => x.status === 200));
    assert.strictEqual(dup.filter(x => x.body.duplicate === false).length, 1);
    v = (await lody('GET', '/api/monuments')).body;
    assert.strictEqual(v.stock.find(s => s.item === 'pierre').qty, 1);
    const hist = await lody('GET', `/api/monuments/history?monument=${pid}`);
    assert.strictEqual(hist.body.mine.length, 15);
    // Reset du bac à sable de lody : dons et stock de test effacés, rien d'autre
    for (const k of [INV, MON]) {
      r = await admin('POST', `/api/admin/previews/${k}/sandbox/${lodyId}/reset`, { confirm: k });
      assert.strictEqual(r.status, 200);
    }
    v = (await lody('GET', '/api/monuments')).body;
    assert.deepStrictEqual([v.stock.length, v.monuments[0].progress.done], [0, 0]);
    assert.deepStrictEqual(fingerprint(dbFile), before, 'comptes, sauvegardes et classement intacts');

    // Admin : ajout ; plafond ACTIVÉ et trop bas → refus « cap_reached » ; sans plafond (#154, 24/12) → une image, une à la fois
    r = await admin('POST', '/api/admin/monuments', { slug: 'http-test', names: { fr: 'Test' }, recipe: [{ item: 'pierre', qty: 5 }],
      startsAt: '2026-12-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const mid = r.body.monument.id;
    const Database = require('better-sqlite3');
    let d = new Database(dbFile);
    d.prepare("INSERT OR REPLACE INTO icon_studio_settings (key, value) VALUES ('spend_cap_usd', '0.001'), ('spend_cap_enabled', '1')").run();
    d.close();
    r = await admin('POST', `/api/admin/monuments/${mid}/image`, {});
    assert.strictEqual(r.status, 402, JSON.stringify(r.body)); assert.strictEqual(r.body.code, 'cap_reached');
    d = new Database(dbFile);
    d.prepare("INSERT OR REPLACE INTO icon_studio_settings (key, value) VALUES ('spend_cap_enabled', '0')").run();
    d.close();
    r = await admin('POST', `/api/admin/monuments/${mid}/image`, {});
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.notStrictEqual(r.body.code, 'cap_required');
    let m = null;
    for (let i = 0; i < 50; i++) {
      m = (await admin('GET', '/api/admin/monuments')).body.monuments.find(x => x.id === mid);
      if (m.imageState?.status !== 'pending') break;
      await sleep(100);
    }
    assert.strictEqual(m.imageState.status, 'ok', JSON.stringify(m.imageState));
    assert.match(m.imageCandidate, /^\/media\/blocks\/[a-f0-9]{16}\.webp$/);
    assert.match(m.imagePrompt, /low-poly statue of Santa Claus/);
    r = await admin('POST', `/api/admin/monuments/${mid}/image/validate`, {});
    m = r.body.monuments.find(x => x.id === mid);
    assert.ok(m.image && !m.imageCandidate);
    assert.strictEqual((await fetch(BASE + m.image)).status, 200);
    r = await admin('DELETE', `/api/admin/monuments/${mid}`);
    assert.strictEqual(r.status, 200);
    assert.ok(!/Error|TypeError/.test(log.replace(/\[POST \/api\/me\/save\].*/g, '')), log.slice(-2000));
  } finally {
    await new Promise(res => { server.once('exit', res); server.kill(); });
  }
});

test('interface joueur : textes FR/EN/NL/ES complets, boutons 1/5/10/Tout, aucun envoi automatique', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/js/monuments.js'), 'utf8');
  const M = require('../public/js/monuments.js');
  const keys = Object.keys(M._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(M._txt[l]).sort(), keys.slice().sort(), l);
  assert.match(src, /\[1, 5, 10\]/);
  assert.match(src, /requestId/);
  assert.ok(!/setInterval\([^)]*contribute/.test(src));
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /js\/monuments\.js/);
});
