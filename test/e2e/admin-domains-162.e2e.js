/**
 * Essai navigateur #162 : panel admin regroupé par domaines, ancienne page Monuments scindée — serveur de TEST seulement.
 * À 320×700, 390×844 et 1280×900 :
 *   - menu : 7 catégories, une seule ouverte (celle de la rubrique affichée), accès rapide visible ;
 *   - recette de l'incubation atteinte en ≤ 3 interactions depuis la navigation (accès rapide ; et par le menu) ;
 *   - chaque rubrique issue de Monuments et chacune de ses sous-rubriques : aucun débordement horizontal de la page,
 *     aide repliée, capture d'écran ;
 *   - Monuments : « Ajouter » / « Modifier » ouvrent la fiche dédiée, Échap la ferme sans rien enregistrer ;
 *   - non-régression des actions déplacées (PC) : chaque bouton « Enregistrer » sans GO des rubriques déplacées répond
 *     « succès » sur la base de test, sans valeur changée ; liens directs #creatures/tests, #village/catalog, ancien #monuments.
 *
 *   NODE_ENV=test ADMIN_SECRET=<secret de test ≥ 24 car.> DB_FILE=test-162.sqlite PORT=3101 node server/index.js
 *   PW=<…/node_modules/playwright-core> BASE=http://127.0.0.1:3101 ADMIN=<secret> OUT=<dossier> node test/e2e/admin-domains-162.e2e.js
 */
'use strict';
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs');
const { admOpenTab } = require('./_admin-nav');
const BASE = process.env.BASE || 'http://127.0.0.1:3101', ADMIN = process.env.ADMIN, OUT = process.env.OUT || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = process.env.CHROME || (() => {
  const d = fs.readdirSync(`${process.env.HOME}/.cache/ms-playwright`).filter(x => x.startsWith('chromium-')).sort().pop();
  return `${process.env.HOME}/.cache/ms-playwright/${d}/chrome-linux64/chrome`;
})();
const results = [];
const check = (tag, name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ` — ${extra}` : ''}`);
const TABS = { monuments: [], consumables: ['materials', 'runes', 'bombs'], village: ['settings', 'catalog', 'levels', 'logs'],
  creatures: ['tests', 'incubation', 'drop', 'species', 'referral', 'logs'] };

async function login(page) {
  await page.goto(`${BASE}/admin/`);
  await page.fill('#secret-input', ADMIN);
  await page.click('#secret-btn');
  await page.waitForSelector('#admin-app:not(.hidden)');
  await page.waitForTimeout(500);
}
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const openGroups = page => page.$$eval('.nav-group', ws => ws.filter(w => !w.classList.contains('is-closed')).map(w => w.dataset.group));

(async () => {
  const b = await chromium.launch({ executablePath: exe });
  const errors = [];
  for (const [w, h, tag] of [[320, 700, 'mob320'], [390, 844, 'mob390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
    page.on('dialog', d => d.dismiss());   // window.confirm éventuel : refusé (rien d'irréversible n'est lancé)
    await login(page);
    // ── menu ──
    if (mobile) { await page.click('#nav-menu-btn'); await page.waitForTimeout(200); }
    const menu = await page.evaluate(() => ({ groups: document.querySelectorAll('.nav-group').length, quick: [...document.querySelectorAll('#nav-quick .nav-quick-btn')].filter(x => x.offsetParent).map(x => x.dataset.action) }));
    check(tag, 'menu : 7 catégories, une seule ouverte, accès rapide visible', menu.groups === 7 && (await openGroups(page)).length === 1 && menu.quick.includes('incubation-recipe'), JSON.stringify({ ...menu, open: await openGroups(page) }));
    await page.screenshot({ path: `${OUT}/162-${tag}-menu.png` });
    // ── recette de l'incubation : accès rapide (PC : 1 clic ; smartphone : ☰ + 1) ──
    await page.click('#nav-quick .nav-quick-btn[data-action="incubation-recipe"]'); await page.waitForTimeout(900);
    const rec = await page.evaluate(() => ({ tab: [...document.querySelectorAll('.tab-content')].filter(s => !s.classList.contains('hidden')).map(s => s.id).join(),
      vis: !!document.getElementById('cre-owner-test').offsetParent, sandbox: !!document.getElementById('cre-sandbox').offsetParent,
      drop: !!document.getElementById('cre-save-drop').offsetParent, focus: document.activeElement.id, url: location.hash }));
    check(tag, `recette de l'incubation en ${mobile ? 2 : 1} interaction(s) : 🧪 Tests admin seul affiché, recette et bac à sable distincts`,
      rec.tab === 'tab-creatures' && rec.vis && rec.sandbox && !rec.drop && rec.focus === 'cre-owner-test' && rec.url === '#creatures/tests', JSON.stringify(rec));
    // par le menu : (☰) → catégorie Village & créatures → Créatures (Tests admin = première sous-rubrique)
    await admOpenTab(page, 'players'); await page.waitForTimeout(300);
    let n = 0;
    if (mobile) { await page.click('#nav-menu-btn'); n++; await page.waitForTimeout(150); }
    await page.click('.nav-group[data-group="village"] .nav-group-btn'); n++;
    await page.click('.tab-btn[data-tab="creatures"]'); n++; await page.waitForTimeout(700);
    check(tag, `par le menu : recette visible en ${n} interactions (≤ 3)`, n <= 3 && await page.isVisible('#cre-owner-test') && (await openGroups(page)).join() === 'village', `${n}`);
    // ── chaque rubrique / sous-rubrique : pas de débordement, aide repliée ──
    for (const [tab, subs] of Object.entries(TABS)) {
      for (const sub of subs.length ? subs : [null]) {
        await page.goto(`${BASE}/admin/#${tab}${sub ? `/${sub}` : ''}`); await page.waitForTimeout(sub ? 450 : 900);
        const st = await page.evaluate(([t, s]) => ({
          shown: [...document.querySelectorAll(`#tab-${t} [data-sub]`)].filter(e => e.offsetParent).map(e => e.dataset.sub),
          help: [...document.querySelectorAll(`#tab-${t} details.adm-help`)].filter(d => d.offsetParent).every(d => !d.open),
          openDetails: [...document.querySelectorAll(`#tab-${t} details`)].filter(d => d.offsetParent && d.open).length,
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth }), [tab, sub]);
        check(tag, `#${tab}${sub ? `/${sub}` : ''} : ${sub ? 'seule sa sous-rubrique, ' : ''}aide et journaux repliés, aucun débordement`,
          (!sub || (st.shown.length && st.shown.every(x => x === sub))) && st.help && !st.openDetails && st.over <= 0, JSON.stringify(st));
        await page.screenshot({ path: `${OUT}/162-${tag}-${tab}${sub ? `-${sub}` : ''}.png`, fullPage: true });
      }
    }
    // ── Monuments : fiche dédiée ──
    await page.goto(`${BASE}/admin/#monuments`); await page.waitForTimeout(900);
    await page.click('#mon-add'); await page.waitForTimeout(300);
    const dlg = await page.evaluate(() => { const d = document.getElementById('mon-dialog'); const r = d.getBoundingClientRect(); return { open: d.open, right: Math.round(r.right), vw: document.documentElement.clientWidth, slug: !!d.querySelector('[data-k="slug"]'), focus: document.activeElement.dataset.k }; });
    check(tag, '« ＋ Ajouter un monument » ouvre la fiche dédiée (dans l\'écran, curseur sur l\'identifiant)', dlg.open && dlg.slug && dlg.right <= dlg.vw && dlg.focus === 'slug', JSON.stringify(dlg));
    await page.screenshot({ path: `${OUT}/162-${tag}-monument-fiche.png` });
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    check(tag, 'Échap sans saisie : fiche fermée', !(await page.evaluate(() => document.getElementById('mon-dialog').open)));
    if (await page.isVisible('[data-monument] button:has-text("Modifier")')) {
      await page.click('[data-monument] button:has-text("Modifier")'); await page.waitForTimeout(300);
      const orig = await page.inputValue('#mon-dialog [data-k="name_en"]');
      await page.fill('#mon-dialog [data-k="name_en"]', 'zz');
      await page.click('#mon-dialog button:has-text("Annuler")'); await page.waitForTimeout(300);
      const guard = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id));
      check(tag, '« ✎ Modifier » puis Annuler avec saisie : confirmation « non enregistrées » (rien perdu)', guard.includes('mon-dialog') && guard.length === 2, guard.join());
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);   // continuer à modifier
      const still = await page.evaluate(() => document.getElementById('mon-dialog').open && _monEdit !== null);
      check(tag, '« Continuer à modifier » : fiche et saisie conservées', still && await page.inputValue('#mon-dialog [data-k="name_en"]') === 'zz');
      await page.fill('#mon-dialog [data-k="name_en"]', orig);
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    }
    if (!mobile) {
      // ── non-régression des actions déplacées (base de test, valeurs inchangées, aucun GO) ──
      const SAVES = [['consumables', 'materials', 'ms-save', 'ms-msg'], ['consumables', 'runes', 'rn-save', 'rn-msg'], ['consumables', 'bombs', 'bm-save', 'bm-msg'],
        ['village', 'settings', 'vil-save', 'vil-msg'], ['creatures', 'incubation', 'cre-save-inc', 'cre-msg'], ['creatures', 'referral', 'cre-ref-save', 'cre-msg'],
        ['creatures', 'tests', 'cre-ot-save', 'cre-msg'], ['creatures', 'tests', 'cre-x-save', 'cre-msg'], ['creatures', 'referral', 'cre-ref-scan', 'cre-msg']];
      for (const [tab, sub, btn, msg] of SAVES) {
        await page.goto(`${BASE}/admin/#${tab}/${sub}`); await page.waitForTimeout(800);
        await page.evaluate(id => { const e = document.getElementById(id); e.className = 'hidden'; e.textContent = ''; }, msg);
        await page.click(`#${btn}`); await page.waitForTimeout(900);
        const r = await page.evaluate(id => { const e = document.getElementById(id); return { cls: e.className, txt: e.textContent, vis: !!e.offsetParent }; }, msg);
        check(tag, `${tab}/${sub} → #${btn} : enregistré, message visible`, r.cls === 'success' && r.vis, JSON.stringify(r));
      }
      // ligne du catalogue du village : bouton par ligne
      await page.goto(`${BASE}/admin/#village/catalog`); await page.waitForTimeout(800);
      await page.click('#vil-cat tr[data-id="maison"] button'); await page.waitForTimeout(800);
      check(tag, 'village/catalog → « Enregistrer » d\'une ligne : message', await page.getAttribute('#vil-cat-msg', 'class') === 'success');
      const eff = await page.textContent('#vil-cat tr[data-id="incubateur"] .vil-eff');
      check(tag, 'catalogue : incubateur avec son état « en jeu » piloté par 🥚 Créatures', /en jeu : (active|soon) \(piloté par 🥚 Créatures/.test(eff), eff);
      // rubrique Compagnies : script de nouveau chargé (doublon global `_co` corrigé)
      await page.goto(`${BASE}/admin/#companies`); await page.waitForTimeout(900);
      const co = await page.evaluate(() => ({ fn: typeof companiesAdminLoad, status: document.getElementById('co-status')?.textContent || '' }));
      check(tag, 'Compagnies : rubrique de nouveau chargée (état affiché)', co.fn === 'function' && co.status.length > 10, JSON.stringify(co).slice(0, 160));
      // ancien lien direct #monuments et retour de l'atelier d'icônes vers l'espèce
      await page.goto(`${BASE}/admin/#monuments`); await page.reload(); await page.waitForSelector('#admin-app:not(.hidden)'); await page.waitForTimeout(700);
      check(tag, 'ancien lien #monuments → rubrique Monuments', await page.getAttribute('.tab-btn.active', 'data-tab') === 'monuments');
      await page.goto(`${BASE}/admin/#creatures/species`); await page.waitForTimeout(900);
      await page.click('#cre-visuals button'); await page.waitForTimeout(1200);
      const back = page.locator('button:has-text("Retour à la fiche de l\'espèce")').first();
      if (await back.count()) {
        await back.click(); await page.waitForTimeout(900);
        check(tag, 'atelier d\'icônes → « Retour à la fiche de l\'espèce » : Créatures › Espèces & visuels', page.url().endsWith('#creatures/species') && await page.isVisible('#cre-sp-json'));
      } else check(tag, 'atelier d\'icônes : bouton de retour présent', false, 'absent');
    }
    await ctx.close();
  }
  await b.close();
  check('global', 'aucune erreur JS', !errors.length, errors.join(' | '));
  console.log(results.join('\n'));
  console.log(results.some(r => r.startsWith('FAIL')) ? 'ÉCHECS' : 'TOUT OK');
})().catch(e => { console.error(e); console.log(results.join('\n')); process.exit(1); });
