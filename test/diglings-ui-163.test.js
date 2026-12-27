/**
 * #163 (recette du propriétaire du 24/12) — nom collectif « Diglings » centralisé, fenêtre de découverte volontaire du
 * premier œuf, carte du premier œuf et bestiaire ; textes Bientôt mis à jour une fois (sans écraser une retouche du panel).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
process.env.DB_FILE = path.join(makeTmpDir('dig-diglings-163-'), 'unit.sqlite');

test('DigNaming : défaut Digling/Diglings, réglage du serveur appliqué, valeur invalide ignorée', () => {
  const N = require('../public/js/naming.js');
  assert.strictEqual(N.apply('Mes {DIGLINGS} · un {DIGLING}', 'fr'), 'Mes Diglings · un Digling');
  N.set({ singular: { nl: 'Diggertje' }, plural: { fr: '' } });
  assert.strictEqual(N.one('nl'), 'Diggertje');
  assert.strictEqual(N.many('fr'), 'Diglings', 'valeur vide ignorée');
  N.set({ singular: { nl: 'Digling' } });
});

test('textes joueur : plus aucun « créature » visible dans les onglets et vues Digling, 4 langues', () => {
  global.DigNaming = require('../public/js/naming.js');
  const C = require('../public/js/creatures.js');
  for (const l of ['fr', 'en', 'nl', 'es']) {
    for (const k of ['tab_creatures', 'v_mine', 'no_creatures', 'b_mine', 'i_test_c', 'i_sheet', 'e_tired', 'e_already_away', 'soon_note']) {
      const v = C._txt[l][k];
      assert.ok(/\{DIGLINGS?\}/.test(v), `${l}.${k} utilise le nom collectif : ${v}`);
      assert.ok(!/cr[ée]atur|criatur|wezen/i.test(v), `${l}.${k} sans ancien terme : ${v}`);
    }
    for (const k of ['st_title', 'st_blocks', 'st_help', 'disc_secret', 'disc_inv', 'disc_ok', 'b_count', 'b_test_note', 'rules_btn']) assert.ok(C._txt[l][k], `${l}.${k}`);
  }
  assert.strictEqual(C.tr('tab_creatures'), '🦎 Diglings');
  const i18n = read('public/js/i18n.js');
  assert.strictEqual((i18n.match(/egg_rules: "[^"]*\{DIGLING\}/g) || []).length, 4, 'règle du parrainage : œuf de Digling (4 langues)');
  assert.match(i18n, /k === 'DIGLING' \|\| k === 'DIGLINGS'/, 'I18n.t remplace le nom collectif');
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/naming.js') > 0 && html.indexOf('js/naming.js') < html.indexOf('js/i18n.js'), 'naming.js chargé avant i18n.js');
  assert.match(read('public/admin/admin.js'), /label: 'Diglings \(créatures\)'/);
  assert.match(read('public/admin/index.html'), /id="cre-nm-save"/);
});

test('fenêtre de découverte d\'un œuf : volontaire, armée, acquittée à la fermeture seulement, une par œuf', () => {
  const main = read('public/js/main.js');
  const disc = main.slice(main.indexOf('async function _creatureDiscoveries'), main.indexOf('async function _loadSouvenirBonuses'));
  assert.ok(!/creatures\/seen/.test(disc), 'plus d\'acquittement à l\'ouverture');
  assert.match(disc, /_queueDiscoveries\(DigCreatures\.discoveries\(eggs\)\);/);
  // #206 : une fenêtre par œuf ; seuls les œufs de progression sont regroupés
  assert.match(read('public/js/creatures.js'), /rest\.map\(e => \(\{ kind: 'egg', uuid: e\.uuid, uuids: \[e\.uuid\], \.\.\.discoverySheet\(e\) \}\)\)/);
  assert.match(main, /if \(d\.kind === 'egg'\) _apiFetch\('POST', '\/api\/creatures\/seen'/, 'acquittement à la fermeture volontaire');
  assert.match(main, /const key = `egg:\$\{d\.uuid\}`;/, 'une fenêtre par œuf et par page');
  assert.match(main, /const DISC_ARM_MS = 900;/);
  assert.match(main, /close\.onclick = \(\) => \{ if \(_discArmed\(\)\) _closeDiscovery\(\); \};/, 'œuf : boutons armés après 0,9 s');
  assert.match(main, /if \(d\.kind === 'egg'\) \{ _discArm\(modal\); _showEggDiscovery\(modal, d\); return; \}/);
  assert.match(main, /modal\.onclick = null;/, 'le fond ne ferme pas la fenêtre');
  assert.match(read('public/index.html'), /id="btn-discovery-alt"/);
  assert.match(read('public/css/style.css'), /prefers-reduced-motion: reduce\) \{ #discovery-inner \{ animation: none; \} \.disc-art\.disc-egg/);
});

test('Bientôt : texte de l\'exploration renommé une fois, jamais par-dessus une retouche', () => {
  const db = require('../server/db');
  db.initDb();
  const news = require('../server/news');
  news.init();
  const c = db.getDb();
  news.applySoonDecisions();
  const row = () => c.prepare("SELECT titles, summaries FROM news_items WHERE auto_key = 'soon:exploration-creatures'").get();
  assert.strictEqual(JSON.parse(row().titles).fr, 'Tes créatures partent explorer');
  const r = news.applySoonTextDecisions();
  assert.strictEqual(r[0].outcome, 'applied');
  assert.strictEqual(JSON.parse(row().titles).fr, 'Tes Diglings partent explorer');
  assert.match(JSON.parse(row().summaries).es, /Digling/);
  assert.deepStrictEqual(news.applySoonTextDecisions(), [], 'jamais rejouée');
  // Annonce retouchée dans le panel : décision « skipped », texte conservé
  c.prepare("DELETE FROM admin_config_decisions WHERE id = ?").run(news.SOON_TEXT_DECISIONS[0].id);
  c.prepare("UPDATE news_items SET titles = ? WHERE auto_key = 'soon:exploration-creatures'").run(JSON.stringify({ fr: 'Texte du panel' }));
  assert.strictEqual(news.applySoonTextDecisions()[0].outcome, 'skipped');
  assert.strictEqual(JSON.parse(row().titles).fr, 'Texte du panel');
});
