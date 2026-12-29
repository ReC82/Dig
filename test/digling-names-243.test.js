/** #243 — noms des Diglings : unicité normalisée, proximité, diversité (alerte), panel, et contrôle des fiches ajoutées dans le code. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const fs     = require('fs');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-names-243-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const N         = require('../server/diglingNames');

const all = creatures.DEFAULT_SPECIES, same = n => ({ fr: n, en: n, nl: n, es: n });
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);

test.before(() => { db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); creatures.init(); });

test('comparaison : casse, accents, espaces et ponctuation ignorés ; prononciation et lettres proches repérées ; noms distincts acceptés', () => {
  for (const x of ['KARSTO', 'Kar sto', 'Kár-stö', '  karsto! ']) assert.strictEqual(N.compare('Karsto', x)?.level, 'exact', x);
  for (const [a, b] of [['Sleeto', 'Sleetoh'], ['Karsto', 'Carsto'], ['Embrik', 'Embryk'], ['Lithor', 'Litor'], ['Boltaro', 'Boltano'], ['Rumblo', 'Rumbalo']]) assert.strictEqual(N.compare(a, b)?.level, 'close', `${a}/${b}`);
  for (const [a, b] of [['Karsto', 'Lithor'], ['Pebbo', 'Ruggo'], ['Tuftik', 'Dustik']]) assert.strictEqual(N.compare(a, b), null, `${a}/${b}`);
  assert.deepStrictEqual(['Karsto', 'Nacrelle', 'Dustik', 'Opalisse', 'Lithor'].map(N.ending), ['o', 'el', 'ik', 'is', 'or']);
});

test('doublon entre deux espèces contre éditions d\'une même espèce ; masquées, brouillons, autres langues et anciens noms compris', () => {
  const inv = N.inventory([...all, { id: 'secret_x', status: 'hidden', names: same('Quendark') }]);
  assert.deepStrictEqual(N.collisions('quén dark', inv).map(x => [x.id, x.level]), [['secret_x', 'exact']]);
  assert.deepStrictEqual(N.collisions('Quendark', inv, { id: 'secret_x' }), [], 'la même espèce n\'est jamais son propre doublon');
  for (const [n, id] of [['Embermole', 'taupyre'], ['Frostkin', 'givrelutin'], ['Givrelutin', 'givrelutin']]) assert.strictEqual(N.collisions(n, inv)[0].id, id, n);
  // deux éditions de la même espèce : cas légitime, la fiche et son nom restent valides
  for (const id of ['t243_a', 't243_b']) creatures.saveEdition(id, { speciesId: 'karsto', names: { fr: 'Karsto' }, cap: 0 });
  assert.strictEqual(creatures.editions().filter(e => ['t243_a', 't243_b'].includes(e.id)).length, 2);
  assert.deepStrictEqual(creatures.nameReview('karsto', same('Karsto')).messages, []);
});

test('diversité : alertes pour un lot monotone ou une finale dominante, rien pour un lot varié', () => {
  assert.ok(N.diversity(['Ripplo', 'Wafto', 'Pebbo']).length >= 2);
  assert.ok(N.diversity(['Nivix', 'Torvix', 'Balix', 'Quendark']).some(x => x.includes('-ix')), 'remplacer -o par -ix ne suffit pas');
  assert.deepStrictEqual(N.diversity(['Quendark', 'Bramel', 'Orvyn'], all.map(s => s.names.fr)), []);
  assert.ok(N.diversity(['Zemblo'], all.map(s => s.names.fr)).length, 'ajout seul avec la finale dominante');
});

test('panel : nom pris refusé pour une nouvelle fiche ou un nouveau nom, nom proche signalé, fiches existantes toujours modifiables', () => {
  const snap = () => JSON.stringify(creatures.species().map(s => [s.id, s.names, s.published]));
  const before = snap();
  err(() => creatures.saveSpecies('t243_dup', { names: same('Kar-stó') }), 'name_taken');
  err(() => creatures.saveSpecies('pebbo', { names: same('Ruggo') }), 'name_taken');
  for (const s of creatures.species()) assert.strictEqual(creatures.saveSpecies(s.id, { names: s.names, status: s.status }).id, s.id);
  assert.strictEqual(snap(), before, 'aucune identité modifiée');
  const r = creatures.nameReview('t243_new', same('Sleetoh'));
  assert.strictEqual(r.exact.length, 0); assert.strictEqual(r.close[0].id, 'sleeto'); assert.ok(r.messages.length >= 2);
  assert.strictEqual(creatures.saveSpecies('t243_new', { names: same('Sleetoh') }).names.fr, 'Sleetoh', 'un nom proche prévient sans bloquer');
  creatures.saveSpecies('t243_new', { status: 'hidden' });
  err(() => creatures.saveSpecies('t243_other', { names: same('SLEETOH') }), 'name_taken');
  assert.deepStrictEqual(N.review({ fr: 'Orvyn', en: 'Orvin' }, all, { id: 'x' }).form.length, 1);
});

test('fiches du code : aucun doublon ; toute espèce ajoutée après #243 est conforme, ou justifie sa proximité (diversité : alerte affichée)', t => {
  const inv = N.inventory(all), added = all.filter(s => !N.LEGACY_IDS.has(s.id));
  assert.strictEqual(N.LEGACY_IDS.size, 48, 'liste figée : une nouvelle espèce suit la convention, elle ne s\'y ajoute pas');
  for (const s of inv) for (const n of s.names) assert.deepStrictEqual(N.collisions(n, inv, { id: s.id }).filter(x => x.level === 'exact'), [], `${s.id} : ${n}`);
  for (const s of added) {
    assert.deepStrictEqual(N.formIssues(s.names), [], s.id);
    const close = N.collisions(s.names.fr, inv, { id: s.id });
    assert.ok(!close.length || String(s.nameException ?? '').length >= 10, `${s.id} trop proche de ${close.map(x => x.other)} : autre nom, ou nameException`);
  }
  for (const a of N.diversity(added.map(s => s.names.fr), all.filter(s => N.LEGACY_IDS.has(s.id)).map(s => s.names.fr))) t.diagnostic(`ALERTE diversité : ${a}`);
});

test('confidentialité : le contrôle de nom n\'est servi que par une route admin', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(read('server/creatureRoutes.js'), /admin\('post', '\/api\/admin\/creatures\/species\/:id\/name-check'/);
  const users = fs.readdirSync(path.join(__dirname, '../server')).filter(f => f.endsWith('.js') && f !== 'diglingNames.js' && /diglingNames|nameReview/.test(read(`server/${f}`)));
  assert.deepStrictEqual(users.sort(), ['creatureRoutes.js', 'creatures.js']);
});
