/**
 * #48-G (audit du propriétaire du 04/12/2026) — calendrier de préparation des collections de la semaine.
 *
 * Base temporaire hors server/data/, horloge simulée, un pack de test rattaché à la semaine suivante :
 *   - la série d'un pack entre au BROUILLON avec la chance croissante (#39) déjà appliquée, sans être
 *     trouvable ni publiée (version publiée inchangée) ;
 *   - le calendrier admin signale chaque semaine non prête : J-7 (avertissement), J-1 et semaine en
 *     cours (urgent), « Pas de collection » pour une semaine sans série, sans rien inventer ;
 *   - 7/7 objets publiés et trouvables → « prête », plus d'alerte ;
 *   - aucun appel IA ni réseau, aucune écriture par la lecture du calendrier.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-48g-test-');
const packs = path.join(dir, 'packs');
fs.mkdirSync(packs);
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_SEASON_PACKS = packs;
process.env.DIG_WEEKLY_AUTO = '0';   // #48-H : packs hebdomadaires automatiques testés à part (weekly-collections-auto-48h)

// Pack de test : copie du pack Saint-Nicolas (6 objets), identifiants et noms propres, semaine 2026-W50
const src = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'server', 'content', 'seasons', '2026-w49-saint-nicolas.json'), 'utf8'));
const pack = JSON.parse(JSON.stringify(src));
pack.pack = 'test_48g_v1';
pack.preferredWeek = '2026-W50';
for (const l of Object.keys(pack.names)) pack.names[l] = `Zz Test 48g ${l}`;
pack.collection.pack = 'test_48g_v1';
pack.collection.series.id = 'serie_test_48g';
pack.collection.items = pack.collection.items.map((i, k) => ({ ...i, id: `obj_48g_${k}`, seriesId: 'serie_test_48g' }));
fs.writeFileSync(path.join(packs, 'test-48g.json'), JSON.stringify(pack));

const db      = require('../server/db');
const seasons = require('../server/seasons');
const themes  = require('../server/seasonThemes');
const catalog = require('../server/collectionCatalog');
const ai      = require('../server/collectionAi');
const studio  = require('../server/iconStudio');
const blockAi = require('../server/blockAi');

const conn = () => db.getDb();
const at = iso => new Date(iso);

function quiet(fn) {
  const log = console.log;
  console.log = () => {};
  try { return fn(); } finally { console.log = log; }
}

let aiCalls = 0;
blockAi.guardedJson = async () => { aiCalls++; throw new Error('appel IA interdit dans ce test'); };
const realFetch = global.fetch;
global.fetch = async () => { aiCalls++; throw new Error('réseau interdit dans ce test'); };
test.after(() => { global.fetch = realFetch; fs.rmSync(dir, { recursive: true, force: true }); });

const SERIES = 'serie_test_48g';
const week = (plan, key) => plan.find(w => w.week === key);
const snapshot = () => JSON.stringify([
  conn().prepare('SELECT * FROM collection_catalog_versions ORDER BY version').all(),
  conn().prepare('SELECT * FROM collection_catalog_draft').all(),
  conn().prepare('SELECT * FROM season_themes ORDER BY id').all(),
]);

test('#48-G : chance croissante au brouillon, alertes J-7 / J-1, « Pas de collection », 7/7 prête', (t) => {
  const T0 = at('2026-11-30T02:00:00Z');   // lundi : saison W49 active, la suivante (W50) préparée tout de suite
  t.mock.timers.enable({ apis: ['Date'], now: T0.getTime() });
  db.initDb();
  studio.init(); catalog.init(); ai.init(); themes.init();
  const publishedBefore = catalog.getPublished().version;

  const active = quiet(() => seasons.checkAndRotateSeason(T0));
  quiet(() => themes.sync(T0));
  quiet(() => themes.sync(T0));
  assert.ok(active, 'saison active');

  // 1) Série du pack au brouillon : chance croissante appliquée, aucun objet trouvable, rien publié
  const next = themes.adminView(T0).next;
  assert.strictEqual(next.weekKey, '2026-W50');
  assert.strictEqual(next.theme.pack, 'test_48g_v1');
  assert.strictEqual(next.theme.seriesId, SERIES);
  const draftItems = catalog.getDraft().items.filter(i => i.seriesId === SERIES);
  assert.strictEqual(draftItems.length, 6);
  const target = new Map(catalog.presetItems(draftItems, 'croissant').map(i => [i.id, catalog.normalizeItem(i).drop]));
  for (const i of draftItems) {
    assert.deepStrictEqual(i.drop, target.get(i.id), `${i.id} : chance croissante au brouillon`);
    assert.notStrictEqual(i.dropEnabled, true, `${i.id} : pas trouvable avant l'assistant`);
  }
  assert.strictEqual(catalog.getPublished().version, publishedBefore, 'version publiée inchangée');
  assert.ok(conn().prepare("SELECT 1 FROM season_theme_events WHERE action = 'preset'").get(), 'journal : preset');

  // 2) Calendrier à T0 : semaine en cours sans série (urgent), W50 brouillon (J-7), W51 sans collection
  const before = snapshot();
  let plan = themes.preparationCalendar(T0);
  assert.strictEqual(snapshot(), before, 'lecture seule');
  assert.strictEqual(plan.length, 4);
  const w49 = week(plan, '2026-W49');
  assert.ok(w49.current);
  assert.strictEqual(w49.state, 'none');
  assert.strictEqual(w49.series, null, 'aucune série inventée');
  assert.strictEqual(w49.alert.level, 'critical');
  assert.match(w49.alert.text, /pas de collection cette semaine/);
  let w50 = week(plan, '2026-W50');
  assert.strictEqual(w50.state, 'draft');
  assert.strictEqual(w50.series.id, SERIES);
  assert.ok(w50.series.presetApplied);
  assert.strictEqual(w50.alert.level, 'warning');
  assert.strictEqual(w50.alert.when, 'J-7');
  assert.match(w50.alert.text, /6\/7 objets/);
  const w51 = week(plan, '2026-W51');
  assert.strictEqual(w51.state, 'none');
  assert.strictEqual(w51.alert.level, 'info');
  assert.deepStrictEqual(themes.adminView(T0).plan.map(w => w.week), plan.map(w => w.week), 'calendrier exposé dans la vue admin');

  // 3) J-1 : même brouillon → alerte urgente
  plan = themes.preparationCalendar(at('2026-12-06T08:00:00Z'));
  assert.strictEqual(week(plan, '2026-W50').alert.level, 'critical');
  assert.strictEqual(week(plan, '2026-W50').alert.when, 'J-1');

  // 4) Publiée avec 6 objets : incomplète ; 7e objet ajouté puis publié : prête, plus d'alerte
  const prep = catalog.prepareSeriesInDraft(SERIES);
  assert.ok(prep.written);
  catalog.publishSeries(SERIES, { confirmDrops: true });
  w50 = week(themes.preparationCalendar(T0), '2026-W50');
  assert.strictEqual(w50.state, 'partial');
  assert.strictEqual(w50.series.findable, 6);
  assert.ok(w50.alert);

  catalog.upsertDraftItem({ ...draftItems[0], id: 'obj_48g_7', dropEnabled: false });
  catalog.prepareSeriesInDraft(SERIES);
  catalog.publishSeries(SERIES, { confirmDrops: true });
  w50 = week(themes.preparationCalendar(T0), '2026-W50');
  assert.strictEqual(w50.state, 'ready');
  assert.strictEqual(w50.series.findable, 7);
  assert.strictEqual(w50.alert, null);

  assert.strictEqual(aiCalls, 0, 'aucun appel IA ni réseau');
});
