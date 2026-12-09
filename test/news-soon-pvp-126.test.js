/**
 * Annonce Bientôt « Duels PvP » (#126) : publiée une seule fois au démarrage, séparée du code PvP
 * (aucune activation), après « Inventaire et monuments », traduite FR/EN/NL/ES, sans date ni pastille.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-soon-pvp-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db   = require('../server/db');
const news = require('../server/news');

db.initDb();
news.init();
const conn = () => db.getDb();

test('#126 : annonce Bientôt Duels PvP — une fois, après l\'inventaire, 4 langues, sans date ni pastille', () => {
  const d = news.SOON_DECISIONS.find(x => x.id === 'issue126-soon-duels-pvp-2026-12-08');
  assert.ok(d, 'décision présente');
  assert.strictEqual(d.item.category, 'soon');
  for (const l of ['fr', 'en', 'nl', 'es']) {
    assert.ok(d.item.titles[l] && d.item.summaries[l] && d.item.bodies[l], `traduit ${l}`);
    assert.match(d.item.bodies[l], /6/, `6 fragments (${l})`);
    assert.match(d.item.bodies[l], /1, 2/, `1, 2 et 3 minutes (${l})`);
  }
  assert.match(d.item.bodies.fr, /Défie un autre joueur/);
  assert.doesNotMatch(JSON.stringify(d.item), /\d{1,2}\/\d{1,2}|202\d|janvier|décembre/i, 'aucune date promise');

  const applied = news.applySoonDecisions();
  assert.ok(applied.some(r => r.id === d.id && r.outcome === 'applied'));
  assert.deepStrictEqual(news.applySoonDecisions(), [], 'jamais rejouée');
  const v = news.publicView(null);
  const titles = v.soon.map(x => x.titles.fr);
  assert.ok(titles.indexOf('Duels PvP') > titles.indexOf('Inventaire et monuments historiques'), 'après l\'inventaire');
  const pvp = v.soon.find(x => x.titles.fr === 'Duels PvP');
  assert.strictEqual(pvp.summaries.fr, 'Les duels PvP arrivent !');
  assert.ok(!('publish_at' in pvp) && !('publishAt' in pvp), 'aucune date envoyée au jeu');
  assert.ok(!(v.latest || []).some(x => x.titles?.fr === 'Duels PvP'), 'pas dans Dernières actualités');

  // Archivée par l'admin : jamais recréée (aucune notification répétitive)
  news.archiveItem(pvp.id);
  assert.deepStrictEqual(news.applySoonDecisions(), []);
  assert.ok(!news.publicView(null).soon.some(x => x.titles.fr === 'Duels PvP'));
  assert.strictEqual(conn().prepare("SELECT COUNT(*) n FROM admin_config_decisions WHERE id = ?").get(d.id).n, 1);
});
