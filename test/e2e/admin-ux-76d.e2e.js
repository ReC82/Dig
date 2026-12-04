/**
 * Essai navigateur #76-D (demande du propriétaire du 10/11) : règle de conception commune du panel admin.
 * PC 1280×900 et smartphone 390×844 / 320×640 :
 *   - 📖 Lexique dans le menu : fiche ouverte, recherche, Échap ferme ;
 *   - « ⓘ À quoi sert cet écran ? » sous le titre de CHAQUE rubrique : panneau replié par défaut, tâche principale,
 *     mots utiles qui ouvrent le lexique sur le bon mot ;
 *   - erreur de fiche → « ✎ Corriger : Nom » place le curseur sur le champ (rien n'est créé) ;
 *   - erreur de chargement → « ↻ Réessayer » recharge la rubrique (lecture seule) ;
 *   - aucun débordement horizontal sur smartphone, boutons d'action ≥ 40 px.
 * Hors `npm test` (navigateur requis).
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome BASE=http://127.0.0.1:3101 ADMIN=<secret> OUT=/tmp/dossier \
 *   node test/e2e/admin-ux-76d.e2e.js
 */
'use strict';

const { chromium } = require(process.env.PW);
const { admOpenTab } = require('./_admin-nav');
const BASE = process.env.BASE, ADMIN = process.env.ADMIN, OUT = process.env.OUT || '/tmp';
const results = [];
const check = (tag, name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ` — ${extra}` : ''}`);

async function login(page) {
  await page.goto(`${BASE}/admin/`);
  await page.fill('#secret-input', ADMIN);
  await page.click('#secret-btn');
  await page.waitForSelector('#admin-app:not(.hidden)');
  await page.waitForTimeout(500);
}
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function run(b, tag, viewport, full) {
  const ctx = await b.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page);
  const narrow = viewport.width < 700;

  // ── Lexique ──
  const openMenu = async () => {
    const menu = page.locator('#nav-menu-btn');
    if (await menu.isVisible() && await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
  };
  await openMenu();
  await page.click('#nav-glossary-btn');
  const gl = await page.evaluate(() => ({ open: document.getElementById('adm-glossary-dialog')?.open, n: document.querySelectorAll('#adm-glossary-list dt').length }));
  check(tag, '📖 Lexique : fiche ouverte, mots expliqués', gl.open && gl.n >= 20, JSON.stringify(gl));
  await page.fill('#adm-glossary-q', 'shadow');
  const hits = await page.evaluate(() => [...document.querySelectorAll('#adm-glossary-list dt:not(.hidden)')].map(d => d.dataset.gl));
  check(tag, 'recherche « shadow » → mode observation', hits.length >= 1 && hits.includes('observation'), hits.join(','));
  if (narrow) check(tag, 'lexique sans débordement', await overflow(page) <= 0);
  await page.screenshot({ path: `${OUT}/${tag.replace(/\W+/g, '-')}-lexique.png` });
  await page.keyboard.press('Escape');
  check(tag, 'Échap ferme le lexique', !(await page.evaluate(() => document.getElementById('adm-glossary-dialog').open)));

  // ── « À quoi sert cet écran ? » ──
  const tabs = full ? await page.evaluate(() => [...document.querySelectorAll('.tab-btn')].map(b => b.dataset.tab)) : ['players', 'collections', 'security'];
  const missing = [];
  for (const id of tabs) {
    await admOpenTab(page, id);
    await page.waitForTimeout(150);
    const btn = page.locator(`#tab-${id} .adm-tabhelp-btn`);
    if (!(await btn.count()) || !(await btn.isVisible())) { missing.push(id); continue; }
    const before = await page.evaluate(i => document.getElementById(`adm-tabhelp-${i}`).hidden, id);
    await btn.click();
    const after = await page.evaluate(i => { const p = document.getElementById(`adm-tabhelp-${i}`); return !p.hidden && p.textContent.includes('Tâche principale'); }, id);
    if (!before || !after) missing.push(`${id}(replié:${before},ouvert:${after})`);
    if (narrow && await overflow(page) > 0) missing.push(`${id}(débordement)`);
    await btn.click();
  }
  check(tag, `aide repliée par défaut puis dépliée sur ${tabs.length} rubrique(s)`, !missing.length, missing.join(' '));

  await admOpenTab(page, 'collections');
  await page.click('#tab-collections .adm-tabhelp-btn');
  await page.screenshot({ path: `${OUT}/${tag.replace(/\W+/g, '-')}-aide-rubrique.png` });
  await page.click('#adm-tabhelp-collections .adm-gl-chip >> text=Chance croissante');
  const pointed = await page.evaluate(() => ({ open: document.getElementById('adm-glossary-dialog').open, focus: document.activeElement?.id }));
  check(tag, 'mot utile → lexique ouvert sur « Chance croissante »', pointed.open && pointed.focus === 'adm-gl-chance-croissante', JSON.stringify(pointed));
  await page.keyboard.press('Escape');
  await page.click('#tab-collections .adm-tabhelp-btn');

  // ── Erreur de fiche → Corriger ──
  await admOpenTab(page, 'seasons');
  const seasonsBefore = await page.evaluate(() => document.querySelectorAll('#seasons-table tbody tr').length);
  await page.click('#btn-new-season');
  await page.click('#btn-create-season');
  await page.waitForSelector('#season-dialog .adm-fixbar .btn-primary');
  const label = await page.textContent('#season-dialog .adm-fixbar .btn-primary');
  await page.screenshot({ path: `${OUT}/${tag.replace(/\W+/g, '-')}-corriger.png` });
  await page.click('#season-dialog .adm-fixbar .btn-primary');
  const focus = await page.evaluate(() => document.activeElement?.id);
  check(tag, `erreur « champs requis » → ${label.trim()} → curseur sur le champ`, /Corriger/.test(label) && focus === 'ns-name', focus);
  if (narrow) {
    const h = await page.evaluate(() => document.querySelector('#season-dialog .adm-fixbar .btn-primary').getBoundingClientRect().height);
    check(tag, 'bouton Corriger ≥ 40 px', h >= 40, String(h));
  }
  await page.fill('#ns-name', 'Saison essai 76-D');
  await page.evaluate(() => document.getElementById('ns-name').dispatchEvent(new Event('input', { bubbles: true })));
  // Fermer sans enregistrer (confirmation « Abandonner les modifications »)
  await page.keyboard.press('Escape');
  const conf = page.locator('#adm-confirm-yes');
  if (await conf.isVisible().catch(() => false)) await conf.click();
  await page.waitForTimeout(200);
  const seasonsAfter = await page.evaluate(() => document.querySelectorAll('#seasons-table tbody tr').length);
  check(tag, 'Corriger n\'a rien créé', seasonsAfter === seasonsBefore, `${seasonsBefore} → ${seasonsAfter}`);

  // ── Erreur de chargement → Réessayer ──
  await page.route('**/api/admin/anticheat/logs*', r => r.abort());
  await admOpenTab(page, 'season-overview');
  const retry = page.locator('#ac-log-body .adm-fixbar button', { hasText: 'Réessayer' });
  await retry.waitFor({ timeout: 5000 }).catch(() => {});
  const hasRetry = await retry.count();
  check(tag, 'chargement en échec → « ↻ Réessayer » affiché', hasRetry === 1);
  await page.unroute('**/api/admin/anticheat/logs*');
  if (hasRetry) {
    await retry.scrollIntoViewIfNeeded();
    await retry.click();
    await page.waitForFunction(() => !document.querySelector('#ac-log-body td.error'), null, { timeout: 5000 }).catch(() => {});
    check(tag, 'Réessayer → tableau rechargé, erreur disparue', !(await page.evaluate(() => !!document.querySelector('#ac-log-body td.error'))));
  }
  if (narrow) check(tag, 'aucun débordement horizontal', await overflow(page) <= 0);
  check(tag, 'aucune erreur JavaScript', !errors.length, errors.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  await run(b, 'pc 1280', { width: 1280, height: 900 }, true);
  await run(b, 'mobile 390', { width: 390, height: 844 }, true);
  await run(b, 'mobile 320', { width: 320, height: 640 }, false);
  await b.close();
  console.log(results.join('\n'));
  const fail = results.filter(r => r.startsWith('FAIL')).length;
  console.log(fail ? `${fail} ÉCHEC(S)` : 'TOUT OK');
  process.exit(fail ? 1 : 0);
})();
