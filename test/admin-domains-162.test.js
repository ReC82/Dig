/**
 * #162 (recette du propriétaire du 24/12/2026) : page Admin/Monuments scindée et panel regroupé par domaines.
 * - Monuments ne contient plus que les monuments ; revente/stock des matériaux, runes et bombes → 🛒 Matériaux, runes
 *   & bombes ; village → 🏡 Mon village ; œufs/créatures/parrainage → 🥚 Créatures (sous-rubriques data-sub).
 * - Aucune fonction perdue : tous les identifiants d'origine existent encore, chacun dans la bonne rubrique ; chaque
 *   module garde sa carte (zone de saisie protégée #61) et son message visible quelle que soit la sous-rubrique.
 * - Menu : une catégorie ouverte à la fois, accès rapide (dont la recette de l'incubation), aide et journaux repliés.
 * - Textes obsolètes corrigés sans changer de mécanique (runes strictes, bombes à maintien 2 s, image IA des
 *   monuments, état effectif de l'incubateur dans le catalogue du village).
 * Parcours navigateur 320 / 390 / 1280 : test/e2e/admin-domains-162.e2e.js.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-admin-162-'), 'unit.sqlite');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HTML = read('public/admin/index.html');
const JS = read('public/admin/admin.js');
const CSS = read('public/admin/admin.css');
const MON = read('public/admin/monuments-admin.js');
const VIL = read('public/admin/village-admin.js');
const ctx = {};
vm.runInNewContext(`${JS.slice(JS.indexOf('const ADM_NAV_GROUPS = ['), JS.indexOf('const admNavItem ='))}
  this.G = ADM_NAV_GROUPS; this.N = ADM_NAV; this.A = ADM_NAV_ACTIONS;`, ctx);

/** Contenu d'une rubrique (jusqu'à son </section> : plus aucune <section> imbriquée dans ces rubriques). */
const section = id => {
  const a = HTML.indexOf(`<section id="tab-${id}"`);
  assert.ok(a > 0, `rubrique ${id}`);
  return HTML.slice(a, HTML.indexOf('</section>', a));
};
const idsIn = s => [...s.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);

// Identifiants de l'ancienne page Monuments (develop 51a86f6), répartis par rubrique.
const PLACE = {
  monuments: ['mon-status', 'mon-telemetry', 'mon-msg', 'mon-add', 'mon-list', 'mon-materials', 'mon-audit'],
  consumables: ['ms-card', 'ms-status', 'ms-telemetry', 'ms-pct', 'ms-cap', 'ms-buy-pct', 'ms-buy-cap', 'ms-shop-status', 'ms-shop-pool', 'ms-prices', 'ms-msg', 'ms-save', 'ms-recent', 'ms-audit',
    'rn-card', 'rn-status', 'rn-telemetry', 'rn-coef', 'rn-exp', 'rn-pct', 'rn-min', 'rn-blocks', 'rn-prices', 'rn-msg', 'rn-save', 'rn-audit',
    'bm-card', 'bm-status', 'bm-telemetry', 'bm-bombs', 'bm-msg', 'bm-save', 'bm-audit'],
  village: ['vil-card', 'vil-status', 'vil-psize', 'vil-grid', 'vil-maxp', 'vil-growth', 'vil-pcoins', 'vil-pfrag', 'vil-lp', 'vil-land', 'vil-parcel', 'vil-msg', 'vil-save',
    'vil-cat', 'vil-cat-msg', 'vil-add', 'vil-slots', 'vil-pilots', 'vil-levels', 'vil-lv-msg', 'vil-mats', 'vil-recent', 'vil-audit'],
  creatures: ['cre-card', 'cre-status', 'cre-msg', 'cre-owner-test', 'cre-ot-state', 'cre-ot-user', 'cre-ot-confirm', 'cre-ot-want', 'cre-ot-grant', 'cre-ot-reset-confirm', 'cre-ot-reset',
    'cre-ot-dur', 'cre-ot-care', 'cre-ot-fph', 'cre-ot-res', 'cre-ot-mode', 'cre-ot-save', 'cre-ot-log',
    'cre-explore', 'cre-x-state', 'cre-x-on', 'cre-x-go', 'cre-x-note', 'cre-x-dur', 'cre-x-cost', 'cre-x-regen', 'cre-x-save', 'cre-x-zones', 'cre-x-ndur', 'cre-x-ncost', 'cre-x-nregen',
    'cre-x-save-zones', 'cre-x-reset-confirm', 'cre-x-reset', 'cre-x-log',
    'cre-bld-on', 'cre-ref-on', 'cre-ref-n', 'cre-ref-d', 'cre-ref-m', 'cre-ref-age', 'cre-ref-save', 'cre-ref-scan', 'cre-ref-state',
    'cre-dur', 'cre-fuel-item', 'cre-fph', 'cre-res', 'cre-care', 'cre-care-mode', 'cre-slow', 'cre-scale', 'cre-save-inc',
    'cre-drop-on', 'cre-drop-mat', 'cre-chance', 'cre-maxpp', 'cre-drop-ed', 'cre-drop-aud', 'cre-go', 'cre-note', 'cre-save-drop',
    'cre-ed-go', 'cre-ed-note', 'cre-eds', 'cre-ed-add', 'cre-sp-sel', 'cre-sp-new', 'cre-sp-json', 'cre-sp-save',
    'cre-studio', 'cre-visuals', 'cre-pub-state', 'cre-pub-prov', 'cre-pub-go', 'cre-pub-note', 'cre-pub-btn',
    'cre-test-user', 'cre-test-ed', 'cre-test-fuel', 'cre-test-go', 'cre-recent', 'cre-audit'],
};

test('Monuments scindé : chaque identifiant d\'origine existe une fois, dans sa nouvelle rubrique', () => {
  const all = idsIn(HTML);
  for (const [tab, ids] of Object.entries(PLACE)) {
    const inTab = new Set(idsIn(section(tab)));
    for (const id of ids) {
      assert.strictEqual(all.filter(x => x === id).length, 1, `#${id} unique`);
      assert.ok(inTab.has(id), `#${id} dans la rubrique ${tab}`);
    }
  }
  const mon = section('monuments');
  assert.doesNotMatch(mon, /id="(ms|rn|bm|vil|cre)-/, 'Monuments ne contient plus que les monuments');
  assert.doesNotMatch(mon, /id="mon-new"/, 'plus de formulaire en ligne : fiche dédiée');
  for (const tab of Object.keys(PLACE)) assert.doesNotMatch(section(tab).slice(10), /<section/, `${tab} : aucune <section> imbriquée`);
});

test('registre : 4 rubriques au lieu d\'une page fourre-tout, chargements séparés, sous-rubriques présentes dans la page', () => {
  const t = id => ctx.N.find(x => x.id === id);
  assert.deepStrictEqual(['monuments', 'village', 'creatures', 'consumables'].map(id => t(id).group), ['village', 'village', 'village', 'economy']);
  assert.deepStrictEqual([...t('creatures').subs.map(s => s.id)], ['tests', 'adventures', 'climate', 'caves', 'incubation', 'drop', 'starter', 'species', 'referral', 'logs'], 'Tests admin en premier (#184 : Grottes ; #163 : sous-rubrique Premier œuf & types)');
  assert.deepStrictEqual([...t('village').subs.map(s => s.id)], ['settings', 'catalog', 'levels', 'crops', 'alchemy', 'logs'], 'Alchimie (#169), Cultures (#171)');
  assert.deepStrictEqual([...t('consumables').subs.map(s => s.id)], ['materials', 'runes', 'bombs', 'rage'], 'Rage & potions (#166)');
  for (const id of ['village', 'creatures', 'consumables']) {
    const sec = section(id);
    for (const s of t(id).subs) assert.match(sec, new RegExp(`data-sub="${s.id}"`), `${id}/${s.id}`);
  }
  // chaque rubrique ne charge que ses propres données
  const fn = name => { const a = JS.indexOf(`function ${name}(`); const nl = JS.indexOf('\n', a); return JS.slice(a, JS[nl - 1] === '}' ? nl : JS.indexOf('\n}', a)); };
  assert.match(fn('loadMonumentsAdmin'), /monumentsAdminLoad\(\)/);
  assert.doesNotMatch(fn('loadMonumentsAdmin'), /village|creatures|runes|bombs|materialSale/);
  assert.match(fn('loadVillageAdmin'), /villageAdminLoad\(\)/);
  assert.match(fn('loadCreaturesAdmin'), /creaturesAdminLoad\(\)/);
  for (const f of ['materialSaleAdminLoad', 'runesAdminLoad', 'bombsAdminLoad']) assert.match(fn('loadConsumablesAdmin'), new RegExp(f));
  // la carte de chaque module reste l'unique zone protégée (#61) : formulaires répartis mais pas de perte de saisie
  for (const [card, tab] of [['vil-card', 'village'], ['cre-card', 'creatures']]) {
    const sec = section(tab);
    const a = sec.indexOf(`id="${card}"`);
    assert.ok(a > 0 && sec.indexOf('data-sub=') > a, `${card} englobe les sous-rubriques`);
  }
  // messages communs visibles quelle que soit la sous-rubrique (hors des blocs data-sub)
  const cre = section('creatures');
  assert.ok(cre.indexOf('id="cre-msg"') < cre.indexOf('data-sub='), 'cre-msg avant les sous-rubriques');
  assert.ok(cre.indexOf('id="cre-status"') < cre.indexOf('data-sub='), 'état effectif en synthèse');
  // chantiers et pilotes enregistrés par « Enregistrer les réglages » : dans la même sous-rubrique que le bouton
  const vil = section('village');
  const settings = vil.slice(vil.indexOf('data-sub="settings"'), vil.indexOf('data-sub="catalog"'));
  for (const id of ['vil-slots', 'vil-pilots', 'vil-save', 'vil-msg']) assert.match(settings, new RegExp(`id="${id}"`), id);
});

test('Tests administrateur : recette réelle et bac à sable distingués, recette de l\'incubation en accès rapide', () => {
  const cre = section('creatures');
  const tests = cre.slice(cre.indexOf('data-sub="tests"'), cre.indexOf('data-sub="incubation"'));
  for (const id of ['cre-owner-test', 'cre-explore', 'cre-sandbox', 'cre-test-go']) assert.match(tests, new RegExp(`id="${id}"`), id);
  assert.match(tests, /🟨 <strong>recette réelle<\/strong>[\s\S]*🟦 <strong>bac à sable<\/strong>/);
  assert.match(tests, /🟦 Bac à sable : œuf de TEST/);
  // confirmations GO / RESET intactes
  for (const id of ['cre-ot-confirm', 'cre-ot-reset-confirm', 'cre-x-go', 'cre-x-reset-confirm']) assert.match(tests, new RegExp(`id="${id}"`));
  const a = ctx.A.find(x => x.id === 'incubation-recipe');
  assert.deepStrictEqual([...[a.tab, a.sub, a.target]], ['creatures', 'tests', 'cre-owner-test']);
  assert.ok(a.pin, 'pastille d\'accès rapide');
  // accès rapide construit depuis le registre, n'exécute rien (admNavRun ne fait qu'amener)
  assert.match(HTML, /id="nav-quick" class="nav-quick" role="group" aria-label="Accès rapide"/);
  const build = JS.slice(JS.indexOf('function admNavBuild('), JS.indexOf('function admNavSubBar('));
  assert.match(build, /if \(!a\.pin \|\| !admNavItem\(a\.tab\)\) continue;/);
  assert.match(build, /admNavRun\(a\)/);
  assert.doesNotMatch(build, /innerHTML/);
  assert.match(CSS, /\.nav-quick \{ display: flex; flex-wrap: wrap;/);
  for (const id of ['explore-recipe', 'referral-egg', 'monument-add', 'material-prices', 'village-building-add']) assert.ok(ctx.A.some(x => x.id === id), id);
});

test('menu : une seule catégorie ouverte à la fois, celle de la rubrique affichée', () => {
  const set = JS.slice(JS.indexOf('function admNavSetGroup('), JS.indexOf('/** Menu réduit aux icônes'));
  assert.match(set, /if \(open\) for \(const w of document\.querySelectorAll\('\.nav-group'\)\) if \(w !== wrap\) admNavSetGroup\(w\.dataset\.group, false\);/);
  const build = JS.slice(JS.indexOf('function admNavBuild('), JS.indexOf('function admNavSubBar('));
  assert.match(build, /admNavSetGroup\(g\.id, false\);/);
  assert.doesNotMatch(build, /prefs\.closed/);
  assert.match(JS, /admNavSetGroup\(t\.group, true\);/, 'la rubrique affichée ouvre sa catégorie');
});

test('aide repliée par défaut, journaux repliés, aucun tableau sans défilement propre', () => {
  for (const tab of Object.keys(PLACE)) {
    const sec = section(tab);
    assert.match(sec, /<details class="mb-fold adm-help"><summary>ⓘ/, `${tab} : aide repliée`);
    assert.doesNotMatch(sec, /<details[^>]*\sopen[\s>]/, `${tab} : rien d'ouvert par défaut`);
    // tout tableau statique est dans un conteneur à défilement horizontal (jamais tronqué, page sans débordement)
    const tables = (sec.match(/<table>/g) || []).length;
    const wrapped = (sec.match(/<div style="overflow-x:auto"><table>/g) || []).length;
    assert.strictEqual(wrapped, tables, `${tab} : tableaux enveloppés`);
  }
  for (const id of ['vil-recent', 'vil-audit', 'cre-recent', 'cre-audit', 'cre-ot-log', 'cre-x-log', 'ms-audit', 'rn-audit', 'bm-audit', 'mon-audit']) {
    const at = HTML.indexOf(`id="${id}"`);
    assert.ok(HTML.lastIndexOf('<details', at) > HTML.lastIndexOf('</details>', at), `${id} replié`);
  }
  assert.match(CSS, /\.adm-help > summary \{/);
});

test('Monuments : Ajouter / Modifier ouvrent une fiche dédiée protégée (#61), erreurs visibles dans la fiche', () => {
  assert.match(HTML, /<dialog id="mon-dialog" class="bk-dialog adm-dialog" aria-labelledby="mon-dialog-title">[\s\S]*?data-close[\s\S]*?id="mon-dialog-body"/);
  assert.match(JS, /admDialogSetup\('mon-dialog'\);/);
  assert.match(MON, /admDialogOpen\('mon-dialog', opener,/);
  assert.match(MON, /edit\.addEventListener\('click', e => _monForm\(m, e\.currentTarget\)\)/);
  assert.match(MON, /cancel\.addEventListener\('click', \(\) => _monCloseForm\(\)\)/, 'Annuler : confirmation si modifiée');
  assert.match(MON, /if \(r\.ok\) \{ _monCloseForm\(true\); renderMonumentsAdmin\(r\.data\); \}/);
  assert.match(MON, /adMessage\(r\.ok \? 'mon-msg' : 'mon-form-msg'/);
  assert.doesNotMatch(MON, /mon-new|card\.appendChild\(_monFormEl/, 'le rafraîchissement automatique n\'efface plus une saisie en cours');
});

test('textes obsolètes corrigés sans toucher aux mécaniques', () => {
  const PREV = read('server/previews.js');
  // runes : règle stricte du 17/12 (gemmes et légendaires remplacés)
  assert.doesNotMatch(HTML, /coffres, gemmes, légendaires, blocs festifs et bloc déjà affiché jamais remplacés/);
  assert.match(HTML, /gemmes et légendaires compris, ainsi que le bloc affiché s'il est intact ; jamais les coffres, les blocs festifs ni un bloc déjà entamé/);
  assert.match(PREV, /10 prochains blocs en matériau choisi, gemmes et légendaires compris/);
  // bombes : maintien 2 s (#151), plus de « confirmation / bouton sous le bloc »
  assert.doesNotMatch(HTML, /utilisé avec confirmation sur le bloc affiché \(bouton sous le bloc\)/);
  assert.doesNotMatch(PREV, /bloc affiché \(confirmation\)/);
  assert.match(HTML, /appui maintenu de 2 secondes/);
  // monuments : plus de « AUCUN plafond actif → génération refusée » générique ; état réel des images en jeu
  assert.doesNotMatch(MON, /AUCUN plafond actif → génération refusée/);
  assert.match(MON, /Images vues en jeu : \$\{d\.monuments\.filter\(m => \(m\.stagesResolved \|\| \[\]\)\.some\(x => x\.url\)\)\.length\}/);
  // #154 (24/12) : plafond obligatoire des monuments retiré — texte et garde serveur harmonisés (test ai-single-image-154)
  assert.match(MON, /aucun plafond à saisir \(crédits disponibles, #154\)/);
  assert.doesNotMatch(read('server/monumentRoutes.js'), /if \(!aiSpendCap\.policy\(\)\.enabled\) \{/);
  // plus aucun renvoi vers l'ancienne page Monuments pour ces réglages
  for (const f of ['server/previews.js', 'server/runes.js', 'server/bombs.js', 'server/materialShop.js', 'public/admin/admin.js']) {
    assert.doesNotMatch(read(f), /🎅 Monuments → (💰|🔮|💣|🥚)/, f);
  }
  assert.match(JS, /admNavOpen\('creatures', 'species'\)/, 'retour de l\'atelier d\'icônes vers la fiche de l\'espèce');
  assert.doesNotMatch(JS, /data-tab="monuments"\]'\)\?\.click\(\)/);
});

test('village : le catalogue affiche l\'état effectif en jeu (incubateur piloté par 🥚 Créatures)', () => {
  const db = require('../server/db');
  db.initDb();
  for (const m of ['blockCatalog', 'badges', 'previews', 'monuments', 'gemLedger', 'village', 'iconStudio', 'creatures']) require(`../server/${m}`).init();
  const village = require('../server/village'), creatures = require('../server/creatures');
  const v = () => village.adminView();
  assert.strictEqual(v().catalog.find(c => c.id === 'incubateur').status, 'soon', 'statut du catalogue (configuration) inchangé');
  const on = !!creatures.settings().building.enabled;
  assert.deepStrictEqual(v().catalogEffective.incubateur, { gated: true, status: on ? 'active' : 'soon' });
  assert.strictEqual(v().catalogEffective.maison.gated, false);
  assert.match(VIL, /note\.textContent = `en jeu : \$\{eff\.status\}\$\{eff\.gated \? ' \(piloté par 🥚 Diglings → Incubateur & parrainage\)' : ''\}`/);
});

test('scripts du panel : aucune déclaration globale en double (sinon tout le script est rejeté par le navigateur)', () => {
  // Constaté pendant #162 : companies-admin.js redéclarait `_co` (déjà dans admin.js) → rubrique Compagnies vide depuis #82.
  const seen = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'public/admin')).filter(x => x.endsWith('.js'))) {
    for (const m of read(`public/admin/${f}`).matchAll(/^(?:let|const|class)\s+([A-Za-z_$][\w$]*)/gm)) (seen[m[1]] ??= []).push(f);
  }
  const dup = Object.entries(seen).filter(([, v]) => v.length > 1).map(([k, v]) => `${k} (${v.join(', ')})`);
  assert.deepStrictEqual(dup, []);
  assert.match(read('public/admin/companies-admin.js'), /^let _cmpAdm = null;/m);
});
