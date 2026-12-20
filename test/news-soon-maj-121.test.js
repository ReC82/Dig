/**
 * Bientôt / Soon (#121, retour du propriétaire du 17/12/2026) : annonces des fonctionnalités en cours de
 * développement autorisées (cartes, boutique de ressources, runes, bombes, œufs/créatures, village),
 * publiées une fois, sans date ni montant ni spoiler ; archivées automatiquement quand la nouveauté du
 * changelog joueur qui les livre (`replacesSoon`) est publiée — jamais avant.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');

const dir = makeTmpDir('dig-soon-maj-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db       = require('../server/db');
const news     = require('../server/news');
const whatsNew = require('../server/whatsNew');

db.initDb();
news.init();
const conn = () => db.getDb();

const KEYS = ['cartes-collection', 'boutique-ressources', 'runes', 'bombes-specialisees', 'oeufs-creatures', 'village-evolutions'];
const NEW = news.SOON_DECISIONS.filter(d => d.soonKey && d.id.startsWith('issue121-'));   // les 6 annonces du 17/12 (d'autres tickets en ajoutent ensuite)
const T4 = s => ({ fr: s, en: s, nl: s, es: s });
const entry = (key, extra = {}) => ({ key, kind: 'feature', importance: 'minor', titles: T4('Nouveau : essai'), summaries: T4('Essai.'), ...extra });
const writeDir = (name, entries) => {
  const d = path.join(dir, name);
  fs.mkdirSync(d, { recursive: true });
  for (const e of entries) fs.writeFileSync(path.join(d, `${e.key}.json`), JSON.stringify(e));
  return d;
};

test('6 annonces du propriétaire (17/12) : clés, 4 langues, aucune date, montant ni spoiler', () => {
  assert.deepStrictEqual(NEW.map(d => d.soonKey), KEYS);
  assert.deepStrictEqual(news.soonKeys().slice(0, KEYS.length), KEYS);
  for (const d of NEW) {
    assert.strictEqual(d.item.category, 'soon');
    assert.ok(d.item.sortOrder >= 10, 'après les anciennes annonces');
    for (const l of ['fr', 'en', 'nl', 'es']) {
      for (const f of ['titles', 'summaries', 'bodies']) assert.ok(String(d.item[f][l] || '').trim(), `${d.soonKey} ${f}.${l}`);
      assert.ok(d.item.titles[l].length <= 90 && d.item.summaries[l].length <= 280, `${d.soonKey} court (${l})`);
    }
  }
  const txt = JSON.stringify(NEW.map(d => [d.item.titles, d.item.summaries, d.item.bodies]));
  assert.doesNotMatch(txt, /\d/, 'aucun chiffre : ni date, ni prix, ni quantité, ni profondeur');
  assert.doesNotMatch(txt, /janvier|février|décembre|noël|lithor|vip|nft|€|gemme/i, 'ni date, ni nom provisoire, ni monétisation');
  assert.doesNotMatch(txt, /duel|échang/i, 'duels et échanges sont déjà actifs : pas dans Bientôt');
  assert.doesNotMatch(txt, /vous\b/i, 'tutoiement du jeu');
});

test('publiées une fois, dans l\'ordre, sans pastille ; archivées par l\'admin = jamais recréées', () => {
  const r = news.applySoonDecisions(NEW, { changelogDir: writeDir('vide', []) });
  assert.strictEqual(r.filter(x => x.outcome === 'applied').length, 6);
  assert.deepStrictEqual(news.applySoonDecisions(NEW), [], 'jamais rejouée');
  const v = news.publicView(null);
  assert.deepStrictEqual(v.soon.map(x => x.titles.fr), NEW.map(d => d.item.titles.fr), 'ordre du propriétaire');
  assert.strictEqual(v.unread || 0, 0, 'aucune pastille');
  for (const k of KEYS) assert.ok(conn().prepare("SELECT 1 FROM news_items WHERE auto_key = ? AND status = 'published' AND source = 'manual'").get(`soon:${k}`), k);
  const runes = conn().prepare("SELECT id FROM news_items WHERE auto_key = 'soon:runes'").get().id;
  news.archiveItem(runes);
  assert.deepStrictEqual(news.applySoonDecisions(NEW), []);
  assert.ok(!news.publicView(null).soon.some(x => x.id === runes));
  assert.ok(news.updateItem(conn().prepare("SELECT id FROM news_items WHERE auto_key = 'soon:cartes-collection'").get().id, { sortOrder: 3 }), 'modifiable dans le panel');
});

test('changelog : replacesSoon validé (clé connue, nouveauté seulement), empreinte des anciennes entrées inchangée', () => {
  let r = whatsNew.validateEntry(entry('essai-a', { replacesSoon: 'runes' }));
  assert.deepStrictEqual(r.errors, []);
  assert.deepStrictEqual(r.entry.replacesSoon, ['runes']);
  r = whatsNew.validateEntry(entry('essai-b', { replacesSoon: ['bombes-specialisees', 'boutique-ressources'] }));
  assert.deepStrictEqual(r.entry.replacesSoon, ['bombes-specialisees', 'boutique-ressources']);
  assert.match(whatsNew.validateEntry(entry('essai-c', { replacesSoon: 'inconnue' })).errors.join(), /inconnue/);
  assert.match(whatsNew.validateEntry(entry('essai-d', { replacesSoon: 'Runes!' })).errors.join(), /replacesSoon/);
  assert.match(whatsNew.validateEntry(entry('essai-e', { kind: 'fix', replacesSoon: 'runes' })).errors.join(), /nouveauté/);
  assert.ok(!('replacesSoon' in whatsNew.validateEntry(entry('essai-f')).entry), 'champ absent = entrée identique à avant');
  // Toutes les entrées du dépôt restent valides
  assert.deepStrictEqual(whatsNew.loadEntries().problems.filter(p => p.errors.length), []);
});

test('la nouveauté qui livre la fonctionnalité archive l\'annonce Bientôt à sa publication, pas avant', () => {
  const cdir = writeDir('livraison', [entry('nouveau-bombes', { replacesSoon: 'bombes-specialisees' })]);
  const now = new Date();
  assert.strictEqual(whatsNew.importChangelog({ dir: cdir, now }).imported, 1);
  const soonId = conn().prepare("SELECT id FROM news_items WHERE auto_key = 'soon:bombes-specialisees'").get().id;
  assert.ok(news.publicView(null).soon.some(x => x.id === soonId), 'nouveauté en brouillon : toujours dans Bientôt');
  assert.strictEqual(whatsNew.publishPending(now, { uptimeMs: 60_000, dir: cdir }), 0, 'service pas encore confirmé');
  assert.ok(news.publicView(null).soon.some(x => x.id === soonId));
  assert.strictEqual(whatsNew.publishPending(new Date(now.getTime() + 1000), { uptimeMs: 11 * 60_000, dir: cdir }), 1);
  assert.strictEqual(news.getItem(soonId).status, 'archived', 'archivée, jamais supprimée');
  const v = news.publicView(null);
  assert.ok(!v.soon.some(x => x.id === soonId), 'quitte Bientôt');
  assert.strictEqual(conn().prepare("SELECT status FROM news_items WHERE auto_key = 'changelog:nouveau-bombes'").get().status, 'published', 'nouveauté publiée');
  assert.ok(conn().prepare("SELECT 1 FROM news_log WHERE news_id = ? AND action = 'soon_delivered'").get(soonId), 'journalisé');
  assert.strictEqual(news.publicView(null).soon.length, 4, 'les autres restent (runes archivée plus haut)');
});

test('décision appliquée après la livraison : jamais annoncée comme future', () => {
  const c = conn();
  const d = NEW.find(x => x.soonKey === 'village-evolutions');
  c.prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(d.id);
  c.prepare("UPDATE news_items SET auto_key = NULL, status = 'archived' WHERE auto_key = 'soon:village-evolutions'").run();
  const cdir = writeDir('deja-livre', [entry('nouveau-village', { replacesSoon: 'village-evolutions' })]);
  whatsNew.importChangelog({ dir: cdir });
  whatsNew.publishPending(new Date(Date.now() + 60_000), { uptimeMs: 11 * 60_000, dir: cdir });
  const r = news.applySoonDecisions([d], { changelogDir: cdir });
  assert.deepStrictEqual(r.map(x => x.outcome), ['skipped']);
  assert.ok(!c.prepare("SELECT 1 FROM news_items WHERE auto_key = 'soon:village-evolutions'").get());
  assert.deepStrictEqual(news.applySoonDecisions([d], { changelogDir: cdir }), [], 'consignée : jamais rejouée');
});
