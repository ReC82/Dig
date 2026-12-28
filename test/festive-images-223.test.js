/**
 * #223 — Illustrations originales des blocs festifs : lot préparé hors ligne (art/festive-blocks) rangé dans l'atelier puis
 * mis en jeu une seule fois ; seule l'image change ; choix du panel, brouillon et retour arrière respectés. Aucun appel IA.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
const dir = makeTmpDir('dig-festive-images-223-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
db.initDb();
const catalog = require('../server/blockCatalog');
const studio = require('../server/iconStudio');
const festive = require('../server/festive');
catalog.init();
studio.init();

const ART = path.join(__dirname, '..', 'art', 'festive-blocks');
const IDS = ['festif_bonhomme_neige', 'festif_boule_neige', 'festif_pain_epices'];
const OLD_SNOWBALL = '/media/icons/03892c480176c3d5.webp';
const type = (src, id) => src.types.find(t => t.id === id);
const hasImage = sha => !!studio.getImage(sha);
const lot = studio.importPreparedBlockImages();
const url = id => `/media/icons/${lot.decision.images[id].sha}.webp`;
const publish = key => catalog.publishPreparedImages({ ...lot.decision, key }, { hasImage });
const setDraft = (id, x) => catalog.upsertDraftType({ ...type(catalog.getDraft() ?? catalog.getPublished(), id), ...x });

test('lot rangé une fois dans l\'atelier : fichiers vérifiés, WebP 256 transparents, coût journalisé', async () => {
  assert.deepStrictEqual(Object.keys(lot.decision.images).sort(), IDS);
  assert.strictEqual(lot.stored, 3);
  assert.strictEqual(studio.importPreparedBlockImages().stored, 0, 'redémarrage : rien de plus');
  for (const id of IDS) {
    const m = await require('sharp')(studio.getImage(lot.decision.images[id].sha).bytes).metadata();
    assert.deepStrictEqual([m.format, m.width, m.height, m.hasAlpha], ['webp', 256, 256, true], id);
    assert.ok(festive.FESTIVE_TYPES.some(t => t.id === id));
  }
  const calls = db.getDb().prepare("SELECT cost_usd FROM icon_studio_calls WHERE target LIKE 'block:festif_%'").all();
  assert.strictEqual(calls.length, 3);
  assert.ok(calls.every(c => c.cost_usd > 0));
});

test('fichier altéré : ni rangé ni proposé', () => {
  const bad = path.join(dir, 'altere');
  fs.cpSync(ART, bad, { recursive: true });
  const prov = JSON.parse(fs.readFileSync(path.join(bad, 'provenance.json'), 'utf8'));
  fs.appendFileSync(path.join(bad, prov.assets.festif_pain_epices.file), 'x');
  assert.ok(!('festif_pain_epices' in studio.importPreparedBlockImages(bad).decision.images));
  assert.strictEqual(studio.importPreparedBlockImages(path.join(dir, 'absent')), null);
});

test('mise en jeu : seule l\'image des trois blocs change, l\'image du 17/12 est remplacée, le brouillon est gardé', () => {
  setDraft('festif_boule_neige', { image: OLD_SNOWBALL });
  catalog.publishDraft({ note: 'état de la production avant le lot' });
  setDraft('quartz', { reward: 71 });                          // saisie admin sans rapport
  const before = catalog.getPublished();
  const r = publish('t1');
  assert.deepStrictEqual(r.published.sort(), IDS);
  const after = catalog.getPublished();
  assert.strictEqual(after.version, before.version + 1);
  assert.deepStrictEqual(catalog.diff(before.types, after.types).map(c => [c.id, c.fields.map(f => f.field)]).sort(), IDS.map(id => [id, ['image']]));
  for (const id of IDS) assert.strictEqual(type(catalog.publicCatalog({ format: 2 }), id).image, url(id), 'servi au jeu');
  for (const id of IDS) assert.strictEqual(type(after, id).active, false, 'toujours hors tirage ordinaire');
  const draft = catalog.getDraft();
  assert.strictEqual(draft.basedOn, after.version, 'brouillon toujours publiable');
  assert.deepStrictEqual(catalog.diff(after.types, draft.types).map(c => c.id), ['quartz']);
});

test('jamais rejoué après un retour à la version précédente', () => {
  catalog.discardDraft();
  catalog.rollbackTo(catalog.getPublished().version - 1);
  assert.deepStrictEqual(publish('t1'), { published: [] });
  assert.strictEqual(type(catalog.getPublished(), 'festif_boule_neige').image, OLD_SNOWBALL);
});

test('image choisie dans le panel (publiée ou au brouillon) : jamais remplacée', () => {
  const mine = '/media/icons/0123456789abcdef.webp';
  setDraft('festif_boule_neige', { image: mine });
  catalog.publishDraft({ note: 'choix du panel' });
  setDraft('festif_pain_epices', { image: mine });
  assert.deepStrictEqual(publish('t2').published, ['festif_bonhomme_neige']);
  assert.strictEqual(type(catalog.getPublished(), 'festif_boule_neige').image, mine);
  assert.strictEqual(type(catalog.getPublished(), 'festif_pain_epices').image ?? null, null);
  assert.strictEqual(type(catalog.getDraft(), 'festif_pain_epices').image, mine);
});
