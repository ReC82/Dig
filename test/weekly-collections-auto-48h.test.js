/**
 * #48-H (décision du propriétaire du 05/12/2026, issuecomment-7437490317) — collections de la semaine
 * publiées automatiquement, sans clic ni image.
 *
 * Base temporaire hors server/data/, horloge simulée, packs RÉELS livrés (S49 → S53) :
 *   - contrôles du gabarit : 7 objets, 7 jours de la semaine, 4 langues, sources https, raretés des
 *     semaines validées (1 légendaire, 1 rare, ≥ 2 communs, ≥ 2 peu communs), identifiants libres ;
 *   - un pack non conforme n'est jamais publié (signalé dans le calendrier admin) ;
 *   - publication ciblée de chaque semaine à J-21 au plus tôt, jamais doublée (S49/S50 déjà publiées par
 *     décision écrite : intactes), brouillons des autres séries inchangés, brouillon périmé = rien écrit ;
 *   - séquence réelle de rotation S49 → S50 (07/12) → S51 (14/12) → S52 (21/12) → S53 (28/12) : chaque
 *     semaine ses 7 objets, uniquement pendant sa saison, puis archives ; thème de la semaine nommé et
 *     relié à sa série ;
 *   - aucun appel IA ni réseau.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-48h-test-');
const REAL = path.join(__dirname, '..', 'server', 'content');
// Thèmes : seulement les 3 nouveaux noms (S51 → S53), sans les anciens packs à collection
const themePacks = path.join(dir, 'themes');
fs.mkdirSync(themePacks);
for (const f of ['2026-w51-explorateurs.json', '2026-w52-solstice.json', '2026-w53-passage.json']) {
  fs.copyFileSync(path.join(REAL, 'seasons', f), path.join(themePacks, f));
}
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_SEASON_PACKS = themePacks;
// Packs de 2026 seulement (S49 → S53, périmètre historique de #48-H) ; 2027 : test/weekly-collections-horizon-48i.test.js
const WEEKLY = path.join(dir, 'weekly-2026');
fs.mkdirSync(WEEKLY);
for (const f of fs.readdirSync(path.join(REAL, 'weekly-collections')).filter(f => /^2026-w\d{2}-.+\.json$/.test(f))) {
  fs.copyFileSync(path.join(REAL, 'weekly-collections', f), path.join(WEEKLY, f));
}
process.env.DIG_WEEKLY_PACKS_DIR = WEEKLY;
process.env.DIG_PREPARED_WEEKLY_IMAGES = '0';

const db      = require('../server/db');
const seasons = require('../server/seasons');
const themes  = require('../server/seasonThemes');
const catalog = require('../server/collectionCatalog');
const pity    = require('../server/collectionPity');
const ai      = require('../server/collectionAi');
const studio  = require('../server/iconStudio');
const blockAi = require('../server/blockAi');
const dec     = require('../server/collectionDecisions');
const auto    = require('../server/weeklyCollectionsAuto');

const conn = () => db.getDb();
const at = iso => new Date(iso);
function quiet(fn) {
  const log = console.log, warn = console.warn;
  console.log = () => {}; console.warn = () => {};
  try { return fn(); } finally { console.log = log; console.warn = warn; }
}

let aiCalls = 0;
blockAi.guardedJson = async () => { aiCalls++; throw new Error('appel IA interdit dans ce test'); };
const realFetch = global.fetch;
global.fetch = async () => { aiCalls++; throw new Error('réseau interdit dans ce test'); };
test.after(() => { global.fetch = realFetch; try { db.getDb().close(); } catch (_) { /* fermée */ } fs.rmSync(dir, { recursive: true, force: true }); });

const PACKS = auto.listPacks(WEEKLY);
const byWeek = w => PACKS.find(p => p.pack.week === w).pack;
const EMPTY = { series: [], items: [] };

test('packs livrés S49 → S53 : tous conformes au gabarit, une semaine chacun, aucun identifiant partagé', () => {
  const weeks = PACKS.map(p => p.pack.week);
  for (const w of ['2026-W49', '2026-W50', '2026-W51', '2026-W52', '2026-W53']) assert.ok(weeks.includes(w), w);
  assert.strictEqual(new Set(weeks).size, weeks.length);
  for (const p of PACKS) {
    assert.deepStrictEqual(auto.checkPack(p.pack, { file: p.file, others: PACKS, published: EMPTY, draft: null }), [], p.file);
  }
  const ids = PACKS.flatMap(p => p.pack.items.map(i => i.id));
  assert.strictEqual(new Set(ids).size, ids.length);
  // S53 : semaine ISO 53 de 2026, à cheval sur 2027
  assert.deepStrictEqual(byWeek('2026-W53').items.map(i => i.refDate).slice(-3), ['2027-01-01', '2027-01-02', '2027-01-03']);
});

test('contrôles : chaque écart au gabarit est refusé', () => {
  const base = byWeek('2026-W51');
  const file = '2026-w51-explorateurs.json';
  const bad = mut => { const p = JSON.parse(JSON.stringify(base)); mut(p); return auto.checkPack(p, { file, published: EMPTY, draft: null }); };
  assert.ok(bad(p => p.items.pop()).some(x => /exactement 7/.test(x)));
  assert.ok(bad(p => { p.items[1].refDate = '2026-12-14'; }).some(x => /un objet par jour/.test(x)));
  assert.ok(bad(p => { delete p.items[2].stories.nl; }).some(x => /stories manquant .* en NL/.test(x)));
  assert.ok(bad(p => { p.items[3].context.es = ''; }).some(x => /context manquant .* en ES/.test(x)));
  assert.ok(bad(p => { p.items[0].sourceUrl = 'http://example.org/x'; }).some(x => /source https/.test(x)));
  assert.ok(bad(p => { p.items[1].rarity = 'legendaire'; }).some(x => /1 « legendaire »/.test(x)));
  assert.ok(bad(p => { p.items[1].rarity = 'epique'; }).some(x => /« epique »/.test(x)));
  assert.ok(bad(p => { p.items[4].names.fr = '<b>x</b>'; }).some(x => /names manquant ou invalide en FR/.test(x)));
  assert.ok(bad(p => { p.items[4].icon = ''; }).some(x => /emoji manquant/.test(x)));
  assert.ok(bad(p => { p.items[5].id = p.items[6].id; }).some(x => /en double/.test(x)));
  assert.ok(auto.checkPack(base, { file: '2026-w52-x.json', published: EMPTY, draft: null }).some(x => /nom de fichier/.test(x)));
  // Identifiant d'objet déjà pris par une autre série publiée
  const pub = { series: [], items: [{ id: base.items[0].id, seriesId: 'autre' }] };
  assert.ok(auto.checkPack(base, { file, published: pub, draft: null }).some(x => /déjà utilisé par la série autre/.test(x)));
  // Deux packs pour la même semaine
  const twin = { file: '2026-w51-bis.json', pack: { ...base, series: { ...base.series, id: 'autre_serie' }, items: [] } };
  assert.ok(auto.checkPack(base, { file, others: [twin], published: EMPTY, draft: null }).some(x => /deux packs pour la semaine/.test(x)));
});

test('publication automatique : S51 et S52 à J-21, S53 ensuite, jamais doublée ; S49/S50 intactes ; séquence de rotation jusqu\'à S53', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('2026-11-30T00:00:30Z').getTime() });
  db.initDb();
  studio.init(); catalog.init(); ai.init(); themes.init(); pity.init();
  quiet(() => seasons.checkAndRotateSeason(at('2026-11-30T00:00:30Z')));
  const s49 = db.getActiveSeason();
  assert.ok(s49);

  // État de la production au 05/12 : S50 et S49 publiées par décision écrite (#39)
  const T0 = at('2026-12-05T13:00:00Z');
  t.mock.timers.setTime(T0.getTime());
  assert.deepStrictEqual(quiet(() => dec.applyOwnerDecisions(dec.OWNER_DECISIONS, { now: T0 })).map(r => r.outcome), ['applied', 'applied']);
  // Un brouillon d'une autre série en préparation (ne doit jamais être publié)
  catalog.upsertDraftSeries({ id: 'brouillon_admin', names: { fr: 'Brouillon' }, seasonId: null, seasonWeek: '2027-W02', icon: '🧳' });
  catalog.upsertDraftItem({ ...dec.packItems(byWeek('2026-W50'), null)[1], id: 'objet_brouillon', seriesId: 'brouillon_admin', dropEnabled: false, refDate: '', context: null, sourceUrl: '' });
  const v0 = catalog.getPublished().version;

  // Brouillon périmé : rien écrit, retenté plus tard
  conn().prepare('UPDATE collection_catalog_draft SET based_on = ? WHERE id = 1').run(v0 - 1);
  const err = quiet(() => auto.run(T0));
  assert.ok(err.results.filter(r => r.outcome === 'error').length >= 1);
  assert.strictEqual(catalog.getPublished().version, v0, 'rien publié');
  assert.ok(!conn().prepare("SELECT 1 FROM admin_config_decisions WHERE id LIKE 'auto48-%'").get());
  conn().prepare('UPDATE collection_catalog_draft SET based_on = ? WHERE id = 1').run(v0);

  const st = Object.fromEntries(auto.status(T0).map(s => [s.week, s.state]));
  assert.deepStrictEqual(st, { '2026-W49': 'published', '2026-W50': 'published', '2026-W51': 'due', '2026-W52': 'due', '2026-W53': 'waiting' });
  const r1 = quiet(() => auto.run(T0));
  assert.deepStrictEqual(r1.results.map(r => [r.week, r.outcome]), [['2026-W51', 'applied'], ['2026-W52', 'applied']]);
  const p1 = catalog.getPublished();
  assert.strictEqual(p1.version, v0 + 2);
  for (const [w, sid] of [['2026-W51', 'explorateurs_casse_noisettes'], ['2026-W52', 'solstice_etincelles']]) {
    const s = p1.series.find(x => x.id === sid);
    assert.strictEqual(s.seasonWeek, w);
    assert.strictEqual(s.seasonId, null);
    const items = p1.items.filter(i => i.seriesId === sid);
    assert.strictEqual(items.length, 7);
    assert.ok(items.every(i => i.dropEnabled && i.active && i.image === null && i.refDate && i.sourceUrl));
    // Barème « chance croissante » (04/11) : aucune nouvelle chance inventée
    const target = new Map(catalog.presetItems(items, 'croissant').map(i => [i.id, catalog.normalizeItem(i).drop]));
    for (const i of items) assert.deepStrictEqual(i.drop, target.get(i.id), i.id);
    assert.ok(catalog.listAudit().some(a => a.action === 'publish_series' && a.details.seriesId === sid && a.details.dropsConfirmed.length === 7));
    assert.strictEqual(conn().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get(auto.decisionId(w)).outcome, 'applied');
  }
  assert.ok(!p1.series.some(s => s.id === 'brouillon_admin'), 'brouillon admin resté en brouillon');
  assert.ok(catalog.getDraft().series.some(s => s.id === 'brouillon_admin'));
  // S49 et S50 : une seule version chacune, inchangées
  assert.strictEqual(catalog.listAudit().filter(a => a.action === 'publish_series' && a.details.seriesId === 'grottes_et_des').length, 1);
  assert.strictEqual(catalog.listAudit().filter(a => a.action === 'publish_series' && a.details.seriesId === 'chemin_saint_nicolas').length, 1);
  // Invisibles tant que leur saison n'existe pas
  assert.ok(!catalog.publicCatalog().series.some(s => ['explorateurs_casse_noisettes', 'solstice_etincelles'].includes(s.id)));

  // Idempotent : nouvelle passe, redémarrage simulé, planificateur bridé
  assert.deepStrictEqual(quiet(() => auto.run(T0)).results, []);
  assert.strictEqual(catalog.getPublished().version, v0 + 2);
  assert.ok(auto.tick(T0) !== null);
  assert.strictEqual(auto.tick(new Date(T0.getTime() + 60_000)), null, 'au plus une passe / 10 min');

  // Calendrier admin : S51/S52 prêtes, S53 conforme programmée (information), aucune écriture
  const plan = themes.preparationCalendar(T0);
  const w = k => plan.find(x => x.week === k);
  assert.strictEqual(w('2026-W50').state, 'ready');
  assert.strictEqual(w('2026-W51').state, 'ready');
  assert.strictEqual(w('2026-W51').alert, null);
  assert.strictEqual(w('2026-W51').auto.state, 'published');
  assert.strictEqual(w('2026-W52').state, 'ready');

  // Lundi 07/12 00:00:30 UTC : rotation S49 → S50, S53 publiée (J-21)
  const seq = [
    ['2026-12-07T00:00:30Z', '2026-W50', 'grottes_et_des', ['caillou_lunaire_egare', 'meche_nobel']],
    ['2026-12-14T00:00:30Z', '2026-W51', 'explorateurs_casse_noisettes', ['boussole_plein_sud', 'pioche_douze_secondes']],
    ['2026-12-21T00:00:30Z', '2026-W52', 'solstice_etincelles', ['caillou_transistor', 'rayon_de_newgrange']],
    ['2026-12-28T00:00:30Z', '2026-W53', 'passage_2027', ['mine_miniature', 'pellicule_lumiere']],
  ];
  let prev = null;
  for (const [iso, week, sid, server] of seq) {
    const now = at(iso);
    t.mock.timers.setTime(now.getTime());
    quiet(() => seasons.checkAndRotateSeason(now));
    quiet(() => themes.sync(now));
    quiet(() => auto.run(now));
    const season = db.getActiveSeason();
    assert.ok(season && season.start_at.startsWith(iso.slice(0, 10)), `${week} : saison créée par la rotation`);
    const pub = catalog.publicCatalog();
    const s = pub.series.find(x => x.id === sid);
    assert.ok(s, `${week} : série visible`);
    assert.strictEqual(s.seasonId, season.id, `${week} : rattachée à la saison de la semaine`);
    assert.strictEqual(pub.items.filter(i => i.seriesId === sid).length, 7);
    assert.deepStrictEqual(pity.liveItems(season).map(i => i.id).sort(), server, `${week} : seuls ses objets serveur tombent`);
    if (prev) {
      const old = pub.series.find(x => x.id === prev);
      assert.ok(old, 'semaine précédente en archives (toujours visible)');
      assert.notStrictEqual(old.seasonId, season.id);
    }
    // Thème #48 de la semaine nommé par son pack (S51+) et relié à la série
    if (week !== '2026-W50') {
      const th = themes.themeForSeason(season.id);
      assert.strictEqual(th.source, 'pack', `${week} : thème du pack`);
      assert.strictEqual(th.seriesId, sid, `${week} : thème relié à la série`);
    }
    prev = sid;
  }
  assert.strictEqual(conn().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get(auto.decisionId('2026-W53')).outcome, 'applied');
  // Après la fin de S53 : rien de nouveau publié, packs passés « over »
  const after = at('2027-01-04T00:00:30Z');
  const vEnd = catalog.getPublished().version;
  assert.deepStrictEqual(quiet(() => auto.run(after)).results, []);
  assert.strictEqual(catalog.getPublished().version, vEnd);
  assert.ok(auto.status(after).every(s => s.state === 'over'));
  assert.strictEqual(aiCalls, 0);
});

test('pack non conforme : jamais publié, signalé ; semaine déjà prise ou série retirée : jamais republiée', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('2026-12-28T00:10:00Z').getTime() });   // jour du scénario, pas jour réel (#234)
  const tmp = path.join(dir, 'bad');
  fs.mkdirSync(tmp);
  const p = JSON.parse(JSON.stringify(byWeek('2026-W51')));
  p.week = '2027-W02';
  p.series.id = 'serie_incomplete';
  p.items = p.items.slice(0, 6).map((i, k) => ({ ...i, id: `incomplet_${k}` }));
  fs.writeFileSync(path.join(tmp, '2027-w02-incomplet.json'), JSON.stringify(p));
  const now = at('2026-12-28T00:10:00Z');
  const v = catalog.getPublished().version;
  const r = quiet(() => auto.run(now, { dir: tmp }));
  assert.strictEqual(r.results[0].outcome, 'invalid');
  assert.ok(r.results[0].problems.some(x => /exactement 7/.test(x)));
  assert.strictEqual(catalog.getPublished().version, v);
  // Retirée après publication automatique : la décision consignée empêche toute republication
  const w53 = JSON.parse(JSON.stringify(byWeek('2026-W53')));
  w53.series.id = 'passage_bis';
  w53.items = w53.items.map(i => ({ ...i, id: `${i.id}_b` }));
  fs.writeFileSync(path.join(tmp, '2027-w02-incomplet.json'), JSON.stringify({ ...w53, week: '2027-W02',
    items: w53.items.map((i, k) => ({ ...i, refDate: new Date(Date.UTC(2027, 0, 11 + k)).toISOString().slice(0, 10) })) }));
  conn().prepare("INSERT INTO admin_config_decisions (id, config_key, new_value, outcome) VALUES (?, 'collection_catalog', '{}', 'applied')").run(auto.decisionId('2027-W02'));
  assert.strictEqual(auto.status(now, { dir: tmp })[0].state, 'withdrawn');
  assert.deepStrictEqual(quiet(() => auto.run(now, { dir: tmp })).results, []);
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(auto.decisionId('2027-W02'));
  // Semaine déjà dotée d'une autre série publiée (admin) : pas de doublon
  catalog.upsertDraftSeries({ id: 'serie_admin_w02', names: { fr: 'A', en: 'A', nl: 'A', es: 'A' }, seasonId: null, seasonWeek: '2027-W02', icon: '🎲' });
  for (const [k, i] of dec.packItems(byWeek('2026-W50'), 'croissant').entries()) catalog.upsertDraftItem({ ...i, id: `admin_w02_${k}`, seriesId: 'serie_admin_w02' });
  quiet(() => catalog.publishSeries('serie_admin_w02', { confirmDrops: true }));
  const st = auto.status(now, { dir: tmp })[0];
  assert.strictEqual(st.state, 'taken');
  assert.strictEqual(st.takenBy, 'serie_admin_w02');
  const v2 = catalog.getPublished().version;
  assert.deepStrictEqual(quiet(() => auto.run(now, { dir: tmp })).results, []);
  assert.strictEqual(catalog.getPublished().version, v2);
  fs.rmSync(tmp, { recursive: true, force: true });
});
