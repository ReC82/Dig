/**
 * #39 (04/12) — collection de la semaine : décision écrite du propriétaire (S50 « Grottes et dés »),
 * illustration facultative (emoji), 7 objets au plus, jour de référence = inspiration seulement.
 * - contenu livré : 7 objets, 7 jours consécutifs lundi → dimanche, noms/histoires/contexte FR/EN/NL/ES,
 *   source https ;
 * - décision : publication ciblée de la seule série S50 (autres séries du brouillon inchangées), barème
 *   « chance croissante », jamais rejouée, refusée sans écriture si le brouillon est périmé, ignorée
 *   après la fin de la semaine ;
 * - entrée en vigueur : invisible jusqu'à la création de la saison de la semaine, puis visible et
 *   tirable (objets à hausse par le serveur) pendant toute la semaine, quel que soit le jour.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-weekly-39-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

// Scénario joué pendant la semaine du 04/12/2026 (date figée) : sans dépendre de la date réelle du passage des tests
require('./helpers/frozen-clock').freezeClock('2026-12-04T17:00:00Z');
const db      = require('../server/db');
const catalog = require('../server/collectionCatalog');
const pity    = require('../server/collectionPity');
const dec     = require('../server/collectionDecisions');

db.initDb();
// Le scénario se joue AVANT la semaine W50 : depuis le 07/12/2026, initDb crée la saison active de la semaine
// en cours (= W50), qui rendrait la série visible d'emblée. Saison auto déplacée en W49 (date figée, #119).
db.getDb().prepare(`UPDATE seasons SET name = 'Saison 49-2026', start_at = '2026-11-30 00:00:00', end_at = '2026-12-06 23:59:59'
  WHERE start_at >= '2026-12-07' AND start_at < '2026-12-14'`).run();
catalog.init();
pity.init();
const conn = () => db.getDb();

const D = dec.OWNER_DECISIONS[0];
const PACK = dec.loadPack(D.file);
const BEFORE_MONDAY = new Date('2026-12-04T17:00:00Z');

test.after(() => { try { db.getDb().close(); } catch (_) { /* déjà fermée */ } fs.rmSync(dir, { recursive: true, force: true }); });

test('contenu S50 : 7 objets, un par jour du 07 au 13/12, 4 langues, sources https', () => {
  assert.strictEqual(PACK.week, '2026-W50');
  assert.strictEqual(PACK.items.length, catalog.WEEK_ITEMS_MAX);
  const monday = catalog.weekMonday(PACK.week).getTime();
  assert.deepStrictEqual(PACK.items.map(i => i.refDate),
    Array.from({ length: 7 }, (_, k) => new Date(monday + k * 864e5).toISOString().slice(0, 10)));
  for (const i of PACK.items) {
    for (const l of catalog.LANGS) {
      assert.ok(i.names[l] && i.stories[l] && i.context[l], `${i.id} ${l}`);
      assert.ok(!/[<>]/.test(i.names[l] + i.stories[l] + i.context[l]));
    }
    assert.match(i.sourceUrl, /^https:\/\//);
  }
  assert.strictEqual(new Set(PACK.items.map(i => i.id)).size, 7);
  // Barème : modèle choisi le 04/11, sources/profondeurs par défaut de la rareté
  const items = dec.packItems(PACK, 'croissant');
  const byRarity = r => items.filter(i => i.rarity === r);
  assert.ok(byRarity('commun').every(i => i.drop.chance === 0.04 && !i.drop.pityStep));
  assert.ok(byRarity('peu-commun').every(i => i.drop.chance === 0.02 && !i.drop.pityStep));
  assert.ok(byRarity('rare').every(i => i.drop.chance === 0.02 && i.drop.pityStep === 0.001));
  assert.ok(byRarity('legendaire').every(i => i.drop.chance === 0.03 && i.drop.pityStep === 0.003));
  assert.ok(items.every(i => i.dropEnabled && i.image === null && i.refDate && i.context.fr && i.sourceUrl));
});

test('champs éditoriaux validés ; illustration facultative ; 8 objets refusés pour une semaine', () => {
  const base = dec.packItems(PACK, 'croissant')[0];
  assert.throws(() => catalog.normalizeItem({ ...base, refDate: '07/12/2026' }), /AAAA-MM-JJ/);
  assert.throws(() => catalog.normalizeItem({ ...base, sourceUrl: 'http://example.org' }), /https/);
  assert.throws(() => catalog.normalizeItem({ ...base, context: { fr: '<b>x</b>' } }), /contexte/);
  const plain = catalog.normalizeItem({ ...base, refDate: '', context: null, sourceUrl: '' });
  assert.ok(!('refDate' in plain) && !('context' in plain) && !('sourceUrl' in plain), 'anciens objets : aucun champ ajouté');

  const s = { id: 'semaine_test', names: { fr: 'Test', en: 'Test', nl: 'Test', es: 'Test' }, seasonId: null, seasonWeek: PACK.week, icon: '🎲', active: true };
  const its = n => Array.from({ length: n }, (_, k) => ({ ...base, id: `obj_${k}`, seriesId: s.id }));
  const pub = { series: [], items: [] }, ids = { series: new Set(), items: new Set() };
  const r7 = catalog.seriesReadiness({ series: [s], items: its(7) }, s.id, { published: pub, ids, now: BEFORE_MONDAY });
  assert.deepStrictEqual(r7.blocking, []);
  assert.ok(r7.warnings.some(w => /Sans illustration \(l'emoji s'affiche/.test(w)));
  const r8 = catalog.seriesReadiness({ series: [s], items: its(8) }, s.id, { published: pub, ids, now: BEFORE_MONDAY });
  assert.ok(r8.blocking.some(b => /7 au plus/.test(b)));
  const r6 = catalog.seriesReadiness({ series: [s], items: its(6) }, s.id, { published: pub, ids, now: BEFORE_MONDAY });
  assert.ok(r6.warnings.some(w => /6 objet\(s\) sur 7/.test(w)));
});

test('décision : brouillon périmé → rien écrit, retentée ; puis publication ciblée de la seule S50, jamais rejouée', () => {
  // Brouillon existant avec une autre série en préparation (ne doit pas être publiée)
  catalog.upsertDraftSeries({ id: 'autre_serie', names: { fr: 'Autre' }, seasonId: null, seasonWeek: '2026-W51', icon: '🧳' });
  const other = { ...dec.packItems(PACK, null)[1], id: 'autre_objet', seriesId: 'autre_serie', dropEnabled: false, refDate: '', context: null, sourceUrl: '' };
  catalog.upsertDraftItem(other);
  // Périmé : le brouillon part d'une version plus ancienne
  const v1 = catalog.getPublished().version;
  conn().prepare('UPDATE collection_catalog_draft SET based_on = ? WHERE id = 1').run(v1 - 1);
  const err = dec.applyOwnerDecisions([D], { now: BEFORE_MONDAY });
  assert.strictEqual(err[0].outcome, 'error');
  assert.strictEqual(catalog.getPublished().version, v1);
  assert.ok(!catalog.getDraft().series.some(s => s.id === 'grottes_et_des'), 'transaction annulée');
  assert.ok(!conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(D.id));
  conn().prepare('UPDATE collection_catalog_draft SET based_on = ? WHERE id = 1').run(v1);

  const draftBefore = catalog.getDraft();
  const r = dec.applyOwnerDecisions([D], { now: BEFORE_MONDAY });
  assert.deepStrictEqual(r.map(x => x.outcome), ['applied']);
  const p = catalog.getPublished();
  assert.strictEqual(p.version, v1 + 1);
  assert.ok(!p.series.some(s => s.id === 'autre_serie'), 'autre série restée en brouillon');
  const s50 = p.series.find(s => s.id === 'grottes_et_des');
  assert.strictEqual(s50.seasonWeek, '2026-W50');
  assert.strictEqual(s50.seasonId, null);
  assert.strictEqual(p.items.filter(i => i.seriesId === 'grottes_et_des' && i.dropEnabled).length, 7);
  const draftAfter = catalog.getDraft();
  const strip = c => JSON.stringify([c.series.filter(s => s.id !== 'grottes_et_des'), c.items.filter(i => i.seriesId !== 'grottes_et_des')]);
  assert.strictEqual(strip(draftAfter), strip(draftBefore));
  assert.ok(catalog.listAudit().some(a => a.action === 'publish_series' && a.details.seriesId === 'grottes_et_des' && a.details.dropsConfirmed.length === 7));
  // Jamais rejouée
  assert.deepStrictEqual(dec.applyOwnerDecisions([D], { now: BEFORE_MONDAY }), []);
  assert.strictEqual(catalog.getPublished().version, v1 + 1);
});

test('entrée en vigueur : invisible avant la saison de la semaine, puis 7 objets visibles et tirables toute la semaine', () => {
  // Avant la création de la saison W50 : rien dans le catalogue public, aucun tirage serveur
  assert.ok(!catalog.publicCatalog().series.some(s => s.id === 'grottes_et_des'));
  assert.ok(!catalog.publicCatalog().items.some(i => i.seriesId === 'grottes_et_des'));
  const season = db.createSeason('Saison 50-2026', '2026-12-07T00:00:00Z', '2026-12-13T23:59:59Z', 'scheduled');
  const pub = catalog.publicCatalog();
  const s = pub.series.find(x => x.id === 'grottes_et_des');
  assert.strictEqual(s.seasonId, season.id);
  const items = pub.items.filter(i => i.seriesId === 'grottes_et_des');
  assert.strictEqual(items.length, 7);
  // Communs / peu communs : tirés par le jeu ; rare et légendaire : par le serveur (chance croissante)
  assert.deepStrictEqual(items.filter(i => i.serverDrop).map(i => i.rarity).sort(), ['legendaire', 'rare']);
  assert.ok(items.filter(i => !i.serverDrop).every(i => i.dropEnabled === true));
  assert.ok(items.every(i => /^2026-12-(0[7-9]|1[0-3])$/.test(i.refDate) && i.context?.fr && i.sourceUrl));
  const live = pity.liveItems({ id: s.seasonId }).map(i => i.id).sort();
  assert.deepStrictEqual(live, ['caillou_lunaire_egare', 'meche_nobel']);
});

test('décision consignée « skipped » après la fin de sa semaine (jamais de publication tardive)', () => {
  const late = [{ ...D, id: 'issue39-test-late' }];
  const r = dec.applyOwnerDecisions(late, { now: new Date('2026-12-14T00:00:01Z') });
  assert.deepStrictEqual(r.map(x => [x.outcome, x.reason]), [['skipped', 'week_over']]);
  assert.strictEqual(conn().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get('issue39-test-late').outcome, 'skipped');
});

test('assistant : préparation en brouillon seulement (aperçu sans écriture), vue de série, publication inchangée', () => {
  const v0 = catalog.getPublished().version;
  catalog.upsertDraftSeries({ id: 'semaine_w51', names: { fr: 'S51', en: 'S51', nl: 'S51', es: 'S51' }, seasonId: null, seasonWeek: '2026-W51', icon: '⛄' });
  const base = dec.packItems(PACK, null);
  for (const [k, i] of base.entries()) catalog.upsertDraftItem({ ...i, id: `w51_${k}`, seriesId: 'semaine_w51', dropEnabled: false });
  const before = JSON.stringify(catalog.getDraft());
  const dry = catalog.prepareSeriesInDraft('semaine_w51', { dryRun: true });
  assert.strictEqual(dry.changes.length, 7);
  assert.strictEqual(dry.written, false);
  assert.strictEqual(JSON.stringify(catalog.getDraft()), before, 'aperçu : rien écrit');
  const w0 = catalog.wizardView('semaine_w51', { now: BEFORE_MONDAY });
  assert.ok(w0.readiness.blocking.some(b => /Aucun drop activé/.test(b)));
  assert.strictEqual(w0.items.filter(i => JSON.stringify(i.drop) !== JSON.stringify(i.targetDrop)).length, 4);   // les 3 peu communs gardent 2 %
  const r = catalog.prepareSeriesInDraft('semaine_w51');
  assert.ok(r.written && r.changes.every(c => c.after.dropEnabled));
  assert.strictEqual(catalog.getPublished().version, v0, 'rien publié');
  const w1 = catalog.wizardView('semaine_w51', { now: BEFORE_MONDAY });
  assert.deepStrictEqual(w1.readiness.blocking, []);
  assert.strictEqual(w1.drops.length, 7);
  assert.ok(w1.items.every(i => JSON.stringify(i.drop) === JSON.stringify(i.targetDrop) && i.dropEnabled));
  assert.deepStrictEqual(catalog.prepareSeriesInDraft('semaine_w51').changes, [], 'idempotent');
  assert.ok(catalog.listAudit().some(a => a.action === 'draft_prepare_series' && a.details.seriesId === 'semaine_w51'));
  assert.throws(() => catalog.prepareSeriesInDraft('inconnue'), e => e.status === 404);
  // Série S50 déjà publiée : l'assistant la montre à jour
  assert.strictEqual(catalog.wizardView('grottes_et_des', { now: BEFORE_MONDAY }).upToDate, true);
});
