/**
 * #76-D (demande du propriétaire du 10/11) : règle de conception commune du panel admin — erreurs actionnables,
 * « ⓘ À quoi sert cet écran ? » sur chaque rubrique, 📖 Lexique. Parcours Chromium : test/e2e/admin-ux-76d.e2e.js.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const UX = fs.readFileSync(path.join(ROOT, 'public/admin/admin-ux.js'), 'utf8');
const JS = fs.readFileSync(path.join(ROOT, 'public/admin/admin.js'), 'utf8');
const HTML = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'public/admin/admin.css'), 'utf8');

const ctx = {};
vm.runInNewContext(`${UX.slice(UX.indexOf('const ADM_GLOSSARY = ['), UX.indexOf('// ── 📖 Lexique (fiche)'))}
  this.GL = ADM_GLOSSARY; this.TH = ADM_TAB_HELP; this.find = admGlossaryFind;`, ctx);
const nav = {};
vm.runInNewContext(`${JS.slice(JS.indexOf('const ADM_NAV_GROUPS = ['), JS.indexOf('const admNavItem ='))} this.N = ADM_NAV;`, nav);

test('chargé après admin.js (réutilise ses fonctions), rendu sûr sans innerHTML', () => {
  const a = HTML.indexOf('<script src="admin.js"></script>'), u = HTML.indexOf('<script src="admin-ux.js"></script>');
  assert.ok(a > 0 && u > a, 'admin-ux.js après admin.js');
  assert.doesNotMatch(UX, /innerHTML|insertAdjacentHTML|outerHTML/);
  for (const fn of ['admDialogSetup', 'admDialogOpen', 'admNavPoint', 'admNavItem']) assert.match(JS, new RegExp(`(function ${fn}\\(|const ${fn} =)`), fn);
});

test('chaque rubrique du registre a son « À quoi sert cet écran ? » et ses mots existent dans le lexique', () => {
  const keys = new Set(ctx.GL.map(g => g.key));
  assert.strictEqual(keys.size, ctx.GL.length, 'clés uniques');
  assert.deepStrictEqual(JSON.stringify(Object.keys(ctx.TH).sort()), JSON.stringify(nav.N.map(t => t.id).sort()));
  for (const [id, h] of Object.entries(ctx.TH)) {
    assert.ok(h.what && h.task, id);
    for (const k of h.terms) assert.ok(keys.has(k), `${id} : mot ${k} absent du lexique`);
  }
  for (const g of ctx.GL) assert.ok(g.term && g.text.length > 30 && g.match.length, g.key);
});

test('mot technique cité le plus tôt sous une erreur ; mots courants ignorés', () => {
  assert.strictEqual(ctx.find('Aucun drop actif : les objets seraient visibles mais introuvables (publication refusée).').key, 'drop');
  assert.strictEqual(ctx.find('Le brouillon contient 3 changements non publiés').key, 'brouillon');
  assert.strictEqual(ctx.find('Mode shadow : aucune sanction').key, 'observation');
  assert.strictEqual(ctx.find('Saison introuvable.'), null);          // « saison » : mot courant
  assert.strictEqual(ctx.find('Le pseudo est déjà pris.'), null);
  assert.strictEqual(ctx.find('Échec dropdown'), null);               // mot entier seulement
});

test('actions d\'erreur : Corriger ne fait que placer le curseur, Réessayer ne recharge que la rubrique', () => {
  const body = UX.slice(UX.indexOf('function admFixGo'), UX.indexOf('function admErrorText'));
  assert.doesNotMatch(body, /api\(|fetch\(|\.click\(\)|submit/);
  assert.match(body, /admNavPoint\(f\)/);
  assert.match(body, /t\.load\(\)/);
  assert.match(UX, /closest\('#auth-screen, \[data-adm-nofix\]'\)/, 'écran de connexion exclu');
  assert.match(CSS, /\.adm-fixbar \.btn-sm, \.adm-gl-chip \{ min-height: 40px; \}/, 'cibles tactiles sur smartphone');
});
