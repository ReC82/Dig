/**
 * #211 (décision du propriétaire du 27/12/2026) — bêta expliquée une seule fois (bandeau, Paramètres), plus d'étiquettes BÊTA / TEST / Recette dans
 * les écrans joueurs, essais isolés annoncés à l'entrée, bâtiments sans fonction dits tels, règle compacte durable.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-beta-211-'), 'unit.sqlite');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const js = f => read(`public/js/${f}.js`);

test('explication : quatre langues, courte, promesses exactes', () => {
  const src = js('i18n');
  for (const k of ['about_open', 'about_title', 'about_change', 'about_keep', 'about_free', 'about_trial', 'about_thanks', 'about_ok']) {
    const all = [...src.matchAll(new RegExp(`^\\s*${k}: '(.+)',$`, 'gm'))].map(m => m[1]);
    assert.strictEqual(all.length, 4, k);
    for (const x of all) assert.ok(x.length < 190, `${k} : ${x.length}`);
  }
  // Paramètres ne menace plus d'une remise à zéro : la bêta n'est pas un prétexte pour retirer ce qui a été gagné
  for (const m of src.matchAll(/policy_default: '(.+)'/g)) assert.ok(!/zéro|reset|gewist|reiniciarse/.test(m[1]), m[1]);
});

test('« aucun achat réel » : dit seulement si aucun paiement n\'est branché, et le serveur refuse tout achat', () => {
  assert.match(js('beta'), /Monetization\.PAYMENTS_ENABLED === false/);
  assert.match(js('monetization'), /PAYMENTS_ENABLED: false/);
  const db = require('../server/db'), pack = require('../server/fragmentPack');
  db.initDb(); if (pack.init) pack.init();
  assert.throws(() => pack.checkout(), e => /pas disponible/.test(e.message));
});

test('bandeau : la croix est un bouton voisin, jamais imbriqué dans celui qui ouvre l\'explication', () => {
  const src = js('beta');
  assert.match(src, /open\.addEventListener\('click', openAbout\)/);
  assert.match(src, /bar\.appendChild\(open\);[^]*bar\.appendChild\(close\);/);
  assert.match(src, /#btn-beta-about'\)\?\.addEventListener\('click', openAbout\)/, 'accès après masquage, depuis Paramètres');
});

test('écrans joueurs : plus d\'étiquette BÊTA / TEST ni de « recette » affichée hors bac à sable technique', () => {
  for (const f of ['modeBadge', 'wildCave', 'adventures', 'rage', 'rageTest', 'companies', 'creatures', 'village', 'foundryTrial', 'forgeYield', 'quickTrial', 'forgePower', 'activityTrials']) {
    const src = js(f).replace(/\/\*[^]*?\*\//g, '').replace(/\/\/ .*$/gm, '');
    assert.ok(!/mode-badge|co-beta|wc-test/.test(src), f);
    for (const m of src.matchAll(/\b(\w+): '((?:[^'\\]|\\.)*)'/g)) {
      if (/^(sandbox|serial_test|ok_test|test_cur|test)$/.test(m[1])) continue;   // comptes de mise au point seulement, jamais un joueur
      assert.ok(!/B[ÊÈE]TA\b|\bTEST\b|\bde recette\b|\bRecette :/.test(m[2]), `${f}.${m[1]} : ${m[2]}`);
    }
  }
});

test('Entrepôt et Atelier : « Fonction à venir », appliqué une fois, texte du panel respecté', () => {
  const db = require('../server/db'), village = require('../server/village');
  db.initDb(); village.init();
  const c = db.getDb(), fr = id => JSON.parse(c.prepare('SELECT descriptions FROM village_catalog WHERE id = ?').get(id).descriptions).fr;
  assert.match(fr('entrepot'), /^Fonction à venir/, 'installation neuve');
  c.exec("CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT, applied_at TEXT DEFAULT (datetime('now')))");
  const set = (id, t) => c.prepare('UPDATE village_catalog SET descriptions = ? WHERE id = ?').run(JSON.stringify({ fr: t, en: 'x', nl: 'x', es: 'x' }), id);
  set('entrepot', 'Bâtiment de test, sans effet de jeu pour l\'instant.'); set('atelier', 'Texte du panel');
  const dec = village.OWNER_DECISIONS.filter(d => d.id === 'issue211-no-use-yet-text-2026-12-27');
  const before = c.prepare("SELECT recipe, status, max_count FROM village_catalog WHERE id = 'entrepot'").get();
  assert.deepStrictEqual(village.applyOwnerDecisions(dec)[0].done, { entrepot: 'description', atelier: 'inchangé (texte du panel)' });
  assert.match(fr('entrepot'), /^Fonction à venir/); assert.strictEqual(fr('atelier'), 'Texte du panel');
  assert.deepStrictEqual(c.prepare("SELECT recipe, status, max_count FROM village_catalog WHERE id = 'entrepot'").get(), before, 'coût et statut inchangés');
  assert.deepStrictEqual(village.applyOwnerDecisions(dec), [], 'une seule fois');
});

test('règle durable et aucun défilement horizontal dans les listes corrigées', () => {
  const md = read('CLAUDE.md').replace(/\s+/g, ' ');
  assert.match(md, /Aucun défilement horizontal imposé/); assert.match(md, /Bêta dite une fois/);
  assert.match(read('docs/UX-MOBILE.md'), /\| U16 \|/);
  for (const [f, sel] of [['adventures', '.dst-chips'], ['wild-cave', '.wc-team'], ['monuments', '#inventory-panel .mon-tabs']]) {
    const css = read(`public/css/${f}.css`), rule = css.slice(css.indexOf(`${sel} {`)).split('}')[0];
    assert.ok(/flex-wrap: wrap/.test(rule) && !/overflow-x/.test(rule), `${sel} : ${rule}`);
  }
});
