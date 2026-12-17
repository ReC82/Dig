/**
 * Tests #93 — tranche du 04/12/2026 (décision du propriétaire issuecomment-7415763334) :
 *   - décision écrite appliquée UNE fois (doubles ON, facteur 0,05, 3 exemplaires), jamais rejouée
 *     après un arrêt d'urgence, ignorée si le panel a changé le barème ;
 *   - barème PAR DÉFAUT : s'applique aux événements sans règle propre ; une règle « non autorisée »
 *     l'emporte (exclusion) ; hausse du barème = confirmation explicite ;
 *   - plafond par type (3 exemplaires), plafond par sauvegarde, rien de rétroactif ;
 *   - F5 / multisession : une sauvegarde rejouée ou deux onglets ne créent rien de plus ;
 *   - premières découvertes : mêmes chances (le double ne remplace jamais une découverte) ;
 *   - provenance et quantité dans la vue joueur, jamais à ×1 ;
 *   - vue admin : barème, compteurs par événement, simulation 1 semaine / 1 mois.
 * Base temporaire hors server/data/. Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-souvenirs-93b-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const news         = require('../server/news');
const ev           = require('../server/monthlyEvents');
const inv          = require('../server/souvenirInventory');

const HOUR = 3_600_000;
const DAY = 86_400_000;
let season;
let seq = 0;

function newUser(name = `sd_user_${++seq}`) {
  const created = new Date(Date.now() - 30 * DAY).toISOString().replace('T', ' ').slice(0, 19);
  return db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', created).lastInsertRowid;
}
const nameOf = id => db.getDb().prepare('SELECT username FROM users WHERE id = ?').get(id).username;
function setAccepted(userId, depth) {
  db.upsertDepthTracking(userId, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: depth, last_gap: 0, updated_ms: Date.now(), dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
}
const mined = new Map();
function mine(userId, n, depth = 30) {
  const total = (mined.get(userId) ?? 0) + n;
  mined.set(userId, total);
  setAccepted(userId, Math.max(depth, total));
  badges.processSave(userId, { stats: { minedByType: { pierre: total } } });
}
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });
const item = (id, extra = {}) => ({ id, icon: '🎁', rarity: 'commun', chancePct: 50, minDepth: 0, dropFrom: [], names: tx(`Objet ${id}`), descs: tx(`Desc ${id}`), ...extra });
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
function scheduled(id, testers, items) {
  ev.createEvent({ id, icon: '🧪', audience: 'test', testers, names: tx(`Test ${id}`), taglines: tx('t'), startsAt: iso(Date.now() - HOUR), endsAt: iso(Date.now() + HOUR), items });
  return ev.scheduleEvent(id, { confirmElapsed: true });
}
const ALWAYS = () => 0;
const NEVER = () => 0.999999;
const qty = (u, e, i) => inv.inventory(u).items[`${e}/${i}`]?.qty ?? 0;
const DUP_DECISION = inv.OWNER_DECISIONS.filter(d => d.id === 'issue93-duplicates-on-2026-12-04');
const resetDecision = () => db.getDb().prepare("DELETE FROM admin_config_decisions WHERE id LIKE 'issue93-%'").run();

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  news.init();
  ev.init();
  season = db.getActiveSeason();
  assert.ok(season);
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('décision du 04/12 : appliquée une fois, journalisée, jamais rejouée après un arrêt d\'urgence', () => {
  assert.strictEqual(inv.settings().duplicates_enabled, 0, 'base neuve : OFF');
  assert.strictEqual(inv.dupPlanFor('x'), null);
  assert.deepStrictEqual(inv.applyOwnerDecisions(DUP_DECISION), [{ id: 'issue93-duplicates-on-2026-12-04', outcome: 'applied' }]);
  const s = inv.settings();
  assert.strictEqual(s.duplicates_enabled, 1);
  assert.strictEqual(s.dup_default_factor_pm, 50);
  assert.strictEqual(s.dup_default_max_copies, 3);
  assert.strictEqual(s.trades_enabled, 0, 'les échanges restent fermés');
  assert.deepStrictEqual(inv.defaultRule(), { eventId: '*', itemId: '*', allowed: true, factor: 0.05, maxCopies: 3, isDefault: true });
  const row = db.getDb().prepare("SELECT outcome FROM admin_config_decisions WHERE id = 'issue93-duplicates-on-2026-12-04'").get();
  assert.strictEqual(row.outcome, 'applied');
  // Arrêt d'urgence depuis le panel, puis redémarrage : la décision n'est pas rejouée
  inv.updateSettings({ duplicates_enabled: 0 });
  assert.deepStrictEqual(inv.applyOwnerDecisions(DUP_DECISION), []);
  assert.strictEqual(inv.settings().duplicates_enabled, 0);
  // Base où le panel a déjà changé le barème : décision ignorée (skipped), rien n'est forcé
  resetDecision();
  inv.updateSettings({ dup_default_factor_pm: 20 });
  assert.deepStrictEqual(inv.applyOwnerDecisions(DUP_DECISION), [{ id: 'issue93-duplicates-on-2026-12-04', outcome: 'skipped' }]);
  assert.strictEqual(inv.settings().duplicates_enabled, 0);
  assert.strictEqual(inv.settings().dup_default_factor_pm, 20);
  // Hausse du barème : confirmation explicite exigée ; baisse : toujours permise
  assert.throws(() => inv.updateSettings({ dup_default_factor_pm: 60 }), e => e.code === 'confirm_required');
  assert.throws(() => inv.updateSettings({ dup_default_max_copies: 4 }), e => e.code === 'confirm_required');
  assert.throws(() => inv.updateSettings({ dup_default_factor_pm: 1001 }), /entre/);
  inv.updateSettings({ duplicates_enabled: 1, dup_default_factor_pm: 50, dup_default_max_copies: 3 }, { confirm: true });
  assert.strictEqual(inv.settings().duplicates_enabled, 1);
});

test('barème par défaut : double sur un objet possédé, plafond de 3 exemplaires, premières découvertes inchangées', () => {
  const u = newUser();
  scheduled('sd_def', [nameOf(u)], [item('sd_a', { chancePct: 100 }), item('sd_b', { chancePct: 100, minDepth: 500 })]);
  mine(u, 0); ev.processSave(u, { rand: ALWAYS });
  mine(u, 10);
  const first = ev.processSave(u, { rand: ALWAYS });
  assert.deepStrictEqual(first.map(d => [d.itemId, !!d.duplicate]), [['sd_a', false]], 'première découverte : jamais un double');
  assert.strictEqual(qty(u, 'sd_def', 'sd_a'), 1);
  // Malchance : aucun double
  mine(u, 10);
  assert.deepStrictEqual(ev.processSave(u, { rand: NEVER }), []);
  // Chance : un double par sauvegarde (un seul objet possédé), jusqu'au plafond de 3 exemplaires
  for (let i = 0; i < 5; i++) { mine(u, 10); ev.processSave(u, { rand: ALWAYS }); }
  assert.strictEqual(qty(u, 'sd_def', 'sd_a'), 3, 'plafond : 3 exemplaires (2 doubles)');
  assert.strictEqual(qty(u, 'sd_def', 'sd_b'), 0, 'objet hors profondeur : ni découverte ni double');
  const it = inv.inventory(u).items['sd_def/sd_a'];
  assert.strictEqual(it.duplicates, 2);
  assert.strictEqual(it.tradeable, 2);
  assert.deepStrictEqual(it.copies.map(c => c.origin), ['mined', 'mined']);
  // Probabilité d'un double = chance × facteur (0,05) par bloc : seuil de rand() vérifié
  const v = newUser();
  scheduled('sd_p', [nameOf(v)], [item('sp_a', { chancePct: 10 })]);
  mine(v, 0); ev.processSave(v, { rand: ALWAYS });
  mine(v, 1); ev.processSave(v, { rand: ALWAYS });
  assert.strictEqual(qty(v, 'sd_p', 'sp_a'), 1);
  mine(v, 1);
  assert.deepStrictEqual(ev.processSave(v, { rand: () => 0.0051 }), [], '1 bloc : p = 0,1 × 0,05 = 0,005');
  mine(v, 1);
  assert.strictEqual(ev.processSave(v, { rand: () => 0.0049 })[0].duplicate, true);
});

test('règle propre à l\'événement : exclusion et barème prioritaires sur le défaut', () => {
  const u = newUser();
  scheduled('sd_ex', [nameOf(u)], [item('se_a', { chancePct: 100 }), item('se_b', { chancePct: 100 })]);
  inv.setRule('sd_ex', 'se_a', { allowed: false });
  mine(u, 0); ev.processSave(u, { rand: ALWAYS });
  mine(u, 5); ev.processSave(u, { rand: ALWAYS });
  for (let i = 0; i < 4; i++) { mine(u, 5); ev.processSave(u, { rand: ALWAYS }); }
  assert.strictEqual(qty(u, 'sd_ex', 'se_a'), 1, 'objet exclu : aucun double');
  assert.strictEqual(qty(u, 'sd_ex', 'se_b'), 3, 'autre objet : barème par défaut');
  // Événement entier exclu : plus aucun double, même pour l'objet qui en avait
  inv.setRule('sd_ex', '*', { allowed: false });
  db.getDb().prepare('DELETE FROM souvenir_dup_rules WHERE event_id = ? AND item_id = ?').run('sd_ex', 'se_a');
  const before = qty(u, 'sd_ex', 'se_a');
  mine(u, 5);
  assert.deepStrictEqual(ev.processSave(u, { rand: ALWAYS }), []);
  assert.strictEqual(qty(u, 'sd_ex', 'se_a'), before);
});

test('rien de rétroactif ; F5 / sauvegarde rejouée / deux onglets : aucun exemplaire de plus', () => {
  inv.updateSettings({ duplicates_enabled: 0 });
  const u = newUser();
  scheduled('sd_f5', [nameOf(u)], [item('sf_a', { chancePct: 100 })]);
  mine(u, 0); ev.processSave(u, { rand: ALWAYS });
  mine(u, 10); ev.processSave(u, { rand: ALWAYS });
  mine(u, 500); ev.processSave(u, { rand: ALWAYS });   // blocs minés pendant que les doubles sont OFF
  inv.updateSettings({ duplicates_enabled: 1 }, { confirm: true });
  assert.deepStrictEqual(ev.processSave(u, { rand: ALWAYS }), [], 'activation : les blocs déjà comptés ne donnent rien');
  assert.strictEqual(qty(u, 'sd_f5', 'sf_a'), 1);
  mine(u, 3);
  assert.strictEqual(ev.processSave(u, { rand: ALWAYS }).length, 1);
  // Même sauvegarde rejouée (F5, second onglet, requête répétée) : plus aucun bloc nouveau → rien
  for (let i = 0; i < 5; i++) assert.deepStrictEqual(ev.processSave(u, { rand: ALWAYS }), []);
  // Deux « onglets » qui renvoient le même cumul de blocs : badges.processSave ne crédite pas deux fois
  badges.processSave(u, { stats: { minedByType: { pierre: mined.get(u) } } });
  assert.deepStrictEqual(ev.processSave(u, { rand: ALWAYS }), []);
  assert.strictEqual(qty(u, 'sd_f5', 'sf_a'), 2);
  // Clé d'origine unique : une création rejouée ne peut pas dupliquer un exemplaire
  const keys = db.getDb().prepare('SELECT origin_key FROM souvenir_copies WHERE user_id = ?').all(u).map(r => r.origin_key);
  assert.strictEqual(new Set(keys).size, keys.length);
  assert.deepStrictEqual(inv.audit(), { orphanReservations: [], pendingWithoutReservation: [], overMinted: [] });
});

test('plafond par sauvegarde : au plus 3 doubles d\'un coup', () => {
  const u = newUser();
  const items = ['mb_1', 'mb_2', 'mb_3', 'mb_4', 'mb_5'].map(id => item(id, { chancePct: 100 }));
  scheduled('sd_burst', [nameOf(u)], items);
  mine(u, 0); ev.processSave(u, { rand: ALWAYS });
  mine(u, 5); assert.strictEqual(ev.processSave(u, { rand: ALWAYS }).length, 5);
  mine(u, 5);
  const dups = ev.processSave(u, { rand: ALWAYS });
  assert.strictEqual(dups.length, 3);
  assert.ok(dups.every(d => d.duplicate && d.qty === 2));
});

test('vue joueur : ×N, doubles disponibles et provenance seulement au-delà de 1 ; inconnus masqués', () => {
  const u = newUser();
  scheduled('sd_view', [nameOf(u)], [item('sv_a', { chancePct: 100 }), item('sv_b', { chancePct: 100, minDepth: 900 })]);
  mine(u, 0); ev.processSave(u, { rand: ALWAYS });
  mine(u, 5); ev.processSave(u, { rand: ALWAYS });
  let view = ev.publicView(u).active.find(e => e.id === 'sd_view');
  let a = view.items.find(i => i.id === 'sv_a');
  assert.strictEqual(a.qty, undefined, '×1 : aucune quantité transmise');
  mine(u, 5); ev.processSave(u, { rand: ALWAYS });
  view = ev.publicView(u).active.find(e => e.id === 'sd_view');
  a = view.items.find(i => i.id === 'sv_a');
  assert.strictEqual(a.qty, 2);
  assert.strictEqual(a.tradeable, 1);
  assert.strictEqual(a.discovered, true);
  assert.strictEqual(a.copies.length, 1);
  assert.strictEqual(a.copies[0].origin, 'mined');
  const b = view.items.find(i => i.id === 'sv_b');
  assert.deepStrictEqual(Object.keys(b).sort(), ['found', 'id', 'rarity'], 'objet inconnu : rien de plus');
});

test('vue admin : barème, compteurs par événement, simulation 1 semaine / 1 mois', () => {
  const v = inv.adminView();
  assert.strictEqual(v.defaultRule.factor, 0.05);
  assert.strictEqual(v.maxDupsPerSave, 3);
  assert.ok(v.perEvent.some(e => e.event_id === 'sd_def' && e.minted === 2 && e.holders === 1));
  assert.ok(Array.isArray(v.simulations));
  const evd = ev.getEvent('sd_def');
  const week = inv.simulateDuplicates(evd, { players: 400, factor: 0.05, maxCopies: 3, days: 7 });
  const month = inv.simulateDuplicates(evd, { players: 400, factor: 0.05, maxCopies: 3, days: 31 });
  assert.strictEqual(week.days, 7);
  for (const p of month.profiles) assert.ok(p.maxCopiesSeen <= 3, 'jamais plus de 3 exemplaires');
  const sum = r => r.profiles.reduce((n, p) => n + p.avgDuplicates, 0);
  assert.ok(sum(month) >= sum(week), 'accumulation croissante avec la durée');
});
