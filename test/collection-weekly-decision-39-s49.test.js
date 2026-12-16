/**
 * #39 (05/12) — décision du propriétaire : publier la collection de la semaine S49 « Chemin de
 * Saint-Nicolas » pour la durée RESTANTE de la saison 49 déjà en cours, sans image, sans clic.
 * Reproduit l'état de la production : saison 49 active, S50 déjà publiée (décision du 04/12), brouillon
 * contenant les 6 objets Saint-Nicolas (drops inactifs, 2 illustrations appliquées) rattachés à la saison.
 * - les 6 objets sont conservés (textes, illustrations), un 7e est ajouté, jours de référence lun → dim ;
 * - publication ciblée : S50 strictement inchangée, autres séries du brouillon inchangées ;
 * - visibles et tirables tout de suite (saison en cours), rien après la fin de la semaine ;
 * - jamais rejouée ; ignorée après la fin de la semaine.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-weekly-39-s49-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

// Scénario joué pendant la semaine S49 (date figée au 05/12/2026) : sans dépendre de la date réelle du passage des tests
require('./helpers/frozen-clock').freezeClock('2026-12-05T12:30:00Z');
const db      = require('../server/db');
const catalog = require('../server/collectionCatalog');
const pity    = require('../server/collectionPity');
const dec     = require('../server/collectionDecisions');

db.initDb();
catalog.init();
pity.init();
const conn = () => db.getDb();

const [D50, D49] = dec.OWNER_DECISIONS;
const PACK = dec.loadPack(D49.file);
const SEASON_FILE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'server', 'content', 'seasons', '2026-w49-saint-nicolas.json'), 'utf8'));
const NOW = new Date('2026-12-05T12:30:00Z');
const IMG = { carotte_ane_nicolas: '/media/icons/36a0fa40d97b43df.webp', chaussure_cheminee: '/media/icons/e941da7fa3cab5e1.webp' };
let season49, s50Published;

test.after(() => { try { db.getDb().close(); } catch (_) { /* déjà fermée */ } fs.rmSync(dir, { recursive: true, force: true }); });

test.before(() => {
  // Base vierge : initDb a créé la saison active ; elle devient la saison 49 (30/11 → 06/12)
  conn().prepare("UPDATE seasons SET name = 'Saison 49-2026', start_at = '2026-11-30 00:00:00', end_at = '2026-12-06 23:59:59' WHERE status = 'active'").run();
  season49 = db.getActiveSeason();
  // S50 publiée la veille (décision du 04/12)
  assert.strictEqual(dec.applyOwnerDecisions([D50], { now: new Date('2026-12-04T18:00:00Z') })[0].outcome, 'applied');
  s50Published = catalog.getPublished();
  // Brouillon préparé par #48 le 23/11 : série rattachée à la saison 49, 6 objets sans drop, 2 illustrations
  const c = SEASON_FILE.collection;
  catalog.upsertDraftSeries({ id: c.series.id, names: c.series.names, icon: c.series.icon, seasonId: season49.id, active: true });
  for (const i of c.items) {
    catalog.upsertDraftItem({ id: i.id, seriesId: c.series.id, names: i.names, stories: i.stories, rarity: i.rarity, icon: i.icon,
      image: IMG[i.id] ?? null, drop: { ...dec.BASE_DROPS[i.rarity] }, dropEnabled: false, active: true });
  }
  catalog.upsertDraftSeries({ id: 'serie_en_preparation', names: { fr: 'Autre' }, seasonId: null, seasonWeek: '2026-W51', icon: '🧳' });
});

test('contenu S49 : 7 objets, un par jour du 30/11 au 06/12, 4 langues, sources https ; les 6 objets du 23/11 inchangés', () => {
  assert.strictEqual(PACK.week, '2026-W49');
  assert.strictEqual(PACK.series.id, SEASON_FILE.collection.series.id);
  assert.strictEqual(PACK.items.length, catalog.WEEK_ITEMS_MAX);
  const monday = catalog.weekMonday(PACK.week).getTime();
  assert.deepStrictEqual([...PACK.items.map(i => i.refDate)].sort(),
    Array.from({ length: 7 }, (_, k) => new Date(monday + k * 864e5).toISOString().slice(0, 10)));
  for (const i of PACK.items) {
    for (const l of catalog.LANGS) assert.ok(i.names[l] && i.stories[l] && i.context[l] && !/[<>]/.test(i.context[l]), `${i.id} ${l}`);
    assert.match(i.sourceUrl, /^https:\/\//);
    catalog.normalizeItem({ ...dec.packItems(PACK, 'croissant').find(x => x.id === i.id) });
  }
  const old = new Map(SEASON_FILE.collection.items.map(i => [i.id, i]));
  assert.deepStrictEqual(PACK.items.filter(i => !old.has(i.id)).map(i => i.id), ['lampe_sainte_barbe']);
  for (const i of PACK.items.filter(x => old.has(x.id))) {
    assert.deepStrictEqual([i.names, i.stories, i.rarity, i.icon], [old.get(i.id).names, old.get(i.id).stories, old.get(i.id).rarity, old.get(i.id).icon], i.id);
  }
});

test('décision S49 : publication ciblée, objets conservés + 7e, saison 49 gardée, S50 strictement inchangée', () => {
  const draftBefore = catalog.getDraft();
  const r = dec.applyOwnerDecisions(undefined, { now: NOW });
  assert.deepStrictEqual(r.map(x => [x.id, x.outcome]), [[D49.id, 'applied']], 'S50 déjà consignée : jamais rejouée');
  const p = catalog.getPublished();
  assert.strictEqual(p.version, s50Published.version + 1);
  // S50 : série et objets identiques à la version de la veille
  const s50 = c => JSON.stringify([c.series.filter(s => s.id === 'grottes_et_des'), c.items.filter(i => i.seriesId === 'grottes_et_des')]);
  assert.strictEqual(s50(p), s50(s50Published));
  const s49 = p.series.find(s => s.id === 'chemin_saint_nicolas');
  assert.strictEqual(s49.seasonId, season49.id);
  const items = p.items.filter(i => i.seriesId === 'chemin_saint_nicolas');
  assert.strictEqual(items.length, 7);
  assert.ok(items.every(i => i.active && i.dropEnabled && i.refDate && i.context?.fr && i.sourceUrl));
  for (const [id, img] of Object.entries(IMG)) assert.strictEqual(items.find(i => i.id === id).image, img, `${id} : illustration conservée`);
  assert.strictEqual(items.find(i => i.id === 'lampe_sainte_barbe').image, null);
  const draftItem = id => draftBefore.items.find(i => i.id === id);
  for (const i of items.filter(x => draftItem(x.id))) assert.deepStrictEqual(i.stories, draftItem(i.id).stories, `${i.id} : histoire conservée`);
  // Barème « chance croissante »
  const by = id => items.find(i => i.id === id).drop;
  assert.strictEqual(by('carotte_ane_nicolas').chance, 0.04);
  assert.deepStrictEqual([by('mitre_trop_grande').chance, by('mitre_trop_grande').pityStep], [0.02, 0.001]);
  assert.deepStrictEqual([by('crosse_saint_nicolas').chance, by('crosse_saint_nicolas').pityStep], [0.03, 0.003]);
  // Autre série du brouillon toujours en brouillon
  assert.ok(!p.series.some(s => s.id === 'serie_en_preparation'));
  assert.ok(catalog.getDraft().series.some(s => s.id === 'serie_en_preparation'));
  assert.deepStrictEqual(dec.applyOwnerDecisions(undefined, { now: NOW }), [], 'jamais rejouée');
});

test('en jeu tout de suite : 7 objets dans le catalogue public de la saison en cours, rare et légendaire tirés par le serveur', () => {
  const pub = catalog.publicCatalog();
  const s = pub.series.find(x => x.id === 'chemin_saint_nicolas');
  assert.strictEqual(s.seasonId, season49.id);
  const items = pub.items.filter(i => i.seriesId === 'chemin_saint_nicolas');
  assert.strictEqual(items.length, 7);
  assert.ok(items.filter(i => !i.serverDrop).every(i => i.dropEnabled === true));
  assert.deepStrictEqual(pity.liveItems(db.getActiveSeason()).map(i => i.id).sort(), ['crosse_saint_nicolas', 'mitre_trop_grande']);
  // Saison suivante : plus aucun tirage S49 (S50 seulement)
  assert.ok(!pity.liveItems({ id: season49.id + 99 }).some(i => i.seriesId === 'chemin_saint_nicolas'));
});

test('décision S49 consignée « skipped » si appliquée après dimanche 06/12 (jamais de publication tardive)', () => {
  const r = dec.applyOwnerDecisions([{ ...D49, id: 'issue39-s49-test-late' }], { now: new Date('2026-12-07T00:00:01Z') });
  assert.deepStrictEqual(r.map(x => [x.outcome, x.reason]), [['skipped', 'week_over']]);
});
