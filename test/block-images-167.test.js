/**
 * #167 — Fer météorique : illustration choisie dans l'atelier le 17/12 mais restée au brouillon du catalogue de blocs.
 * publishChosenImages : publie une seule fois ces images et rien d'autre ; choix du panel, fichier absent et autres
 * saisies du brouillon respectés ; gameplay (PV, récompense, poids, rareté, profondeur) inchangé. Aucun appel IA.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-block-images-167-'), 'unit.sqlite');

const db = require('../server/db');
db.initDb();
const catalog = require('../server/blockCatalog');
catalog.init();

const IMG = catalog.CHOSEN_IMAGES_167.images;
const url = id => `/media/icons/${IMG[id]}.webp`;
const type = (src, id) => src.types.find(t => t.id === id);
const choose = (id, extra = {}) => catalog.upsertDraftType({ ...type(catalog.getDraft() ?? catalog.getPublished(), id), image: url(id), ...extra });
const decision = key => ({ ...catalog.CHOSEN_IMAGES_167, key });
const all = () => true;

test('sans brouillon : rien n\'est publié, la décision est consommée', () => {
  const before = catalog.getPublished();
  assert.deepStrictEqual(catalog.publishChosenImages(decision('t0'), { hasImage: all }), { published: [] });
  assert.strictEqual(catalog.getPublished().version, before.version);
});

test('publie seulement les images choisies ; les autres saisies restent au brouillon', () => {
  const before = catalog.getPublished();
  choose('fer_meteorique');
  choose('festif_bonnet_noel');
  choose('cristal_ancien');                                   // fichier absent → non publié
  catalog.upsertDraftType({ ...type(catalog.getDraft(), 'quartz'), reward: 71 });   // saisie admin sans rapport
  const r = catalog.publishChosenImages(decision('t1'), { hasImage: sha => sha !== IMG.cristal_ancien });
  assert.deepStrictEqual(r.published.sort(), ['fer_meteorique', 'festif_bonnet_noel']);
  const after = catalog.getPublished();
  assert.strictEqual(after.version, before.version + 1);
  assert.deepStrictEqual(catalog.diff(before.types, after.types).map(c => [c.id, c.fields.map(f => f.field)]).sort(),
    [['fer_meteorique', ['image']], ['festif_bonnet_noel', ['image']]], 'seul le champ image change');
  assert.strictEqual(type(catalog.publicCatalog({ format: 2 }), 'fer_meteorique').image, url('fer_meteorique'), 'servi au jeu');
  const draft = catalog.getDraft();
  assert.strictEqual(draft.basedOn, after.version, 'brouillon toujours publiable');
  assert.deepStrictEqual(catalog.diff(after.types, draft.types).map(c => c.id).sort(), ['cristal_ancien', 'quartz']);
});

test('jamais rejoué : un retour à la version précédente reste définitif', () => {
  const v = catalog.getPublished().version;
  catalog.discardDraft();
  catalog.rollbackTo(v - 1);
  choose('fer_meteorique');
  assert.deepStrictEqual(catalog.publishChosenImages(decision('t1'), { hasImage: all }), { published: [] });
  assert.strictEqual(type(catalog.getPublished(), 'fer_meteorique').image, null);
});

test('autre image choisie depuis au brouillon : jamais remplacée ; brouillon soldé supprimé', () => {
  catalog.upsertDraftType({ ...type(catalog.getDraft(), 'fer_meteorique'), image: '/media/icons/0123456789abcdef.webp' });
  assert.deepStrictEqual(catalog.publishChosenImages(decision('t2'), { hasImage: all }), { published: [] });
  catalog.discardDraft();
  choose('fer_meteorique');
  assert.deepStrictEqual(catalog.publishChosenImages(decision('t3'), { hasImage: all }).published, ['fer_meteorique']);
  assert.strictEqual(catalog.getDraft(), null);
});
