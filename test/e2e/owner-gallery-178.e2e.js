/**
 * Parcours Chromium réel #178 — galerie du propriétaire, serveur de TEST seulement : ouverture directe avec la session joueur,
 * recherche, filtres, tri, fiche agrandie, onglet Bâtiments, export hors ligne, déconnexion (contenu effacé), 320 / 390 / PC,
 * aucun débordement horizontal, aucune erreur JavaScript. Les captures montrent le bestiaire : elles ne vont JAMAIS dans le dépôt.
 *
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_PASS=<mot de passe de lody sur la base de TEST> DIG_E2E_SHOTS=<dossier privé> \
 *   NODE_PATH=<playwright-core> node test/e2e/owner-gallery-178.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const shell = fs.readdirSync(PW).filter(d => d.startsWith('chromium_headless_shell-')).sort().pop();
const EXE = `${PW}/${shell}/chrome-headless-shell-linux64/chrome-headless-shell`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra === '' ? '' : ` — ${extra}`}`);

/** Fait défiler toute la page (images « lazy »), puis attend qu'elles soient toutes affichées. */
async function loadAll(page) {
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); } scrollTo(0, 0); });
  await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 15000 });
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const small = page => page.evaluate(() => [...document.querySelectorAll('button,a,select,input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 36).map(e => e.textContent.slice(0, 20)));

async function run(browser, [w, h, label]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, deviceScaleFactor: w < 800 ? 2 : 1, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
  const ok = (n, c, x) => check(`[${label}] ${n}`, c, x);

  await page.goto(`${BASE}/galerie`);
  ok('déconnecté : page neutre', /Connecte-toi/.test(await page.textContent('body')) && !(await page.$('#list')));
  const st = await page.evaluate(async pw => (await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'lody', password: pw }) })).status, process.env.DIG_E2E_PASS);
  ok('connexion joueur normale', st === 200, st);
  await page.goto(`${BASE}/galerie`);
  await loadAll(page);
  const total = await page.locator('.dig').count();
  ok('Diglings affichés', total > 5, total);
  ok('pas de débordement (Diglings)', await noOverflow(page));
  ok('cibles tactiles', (await small(page)).length === 0, (await small(page)).join('|'));
  await page.screenshot({ path: `${SHOTS}/${label}-diglings.png` });
  await page.screenshot({ path: `${SHOTS}/${label}-diglings-tout.png`, fullPage: true });

  await page.fill('#q', 'evenement');
  const found = await page.locator('.dig').count();
  ok('recherche sans accent', found > 0 && found < total, found);
  await page.fill('#q', 'zzzz');
  ok('état vide', /Aucun résultat/.test(await page.textContent('#list')));
  await page.click('text=Tout afficher');
  await page.click('#toggle');
  await page.selectOption('[data-k=rarity]', 'legendaire');
  ok('filtre rareté', await page.evaluate(() => [...document.querySelectorAll('.dig')].every(c => c.classList.contains('r-legendaire'))) && await page.locator('.dig').count() < total);
  await page.selectOption('[data-k=sort]', 'name');
  const names = await page.locator('.dig .name').allTextContents();
  ok('tri par nom', JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => a.localeCompare(b, 'fr'))));
  await page.screenshot({ path: `${SHOTS}/${label}-filtres.png` });
  await page.locator('#chips1 button').first().click();
  ok('pastille de type', await page.locator('#chips1 button[aria-pressed=true]').count() === 1 && await page.inputValue('[data-k=type]') !== '');
  await page.locator('.dig:has(img)').first().click();   // une espèce sans visuel n'a rien à agrandir
  await page.waitForFunction(() => { const i = [...document.querySelectorAll('dialog img')]; return i.length && i.every(x => x.complete && x.naturalWidth > 0); });
  ok('fiche agrandie', await page.evaluate(() => document.getElementById('dlg').open));
  await page.screenshot({ path: `${SHOTS}/${label}-fiche.png` });
  await page.click('dialog button[aria-label=Fermer]');

  await page.click('#tab-b');
  await loadAll(page);
  ok('bâtiments', await page.locator('article.card').count() > 5, await page.locator('article.card').count());
  ok('visuels manquants signalés', await page.locator('.pic.none').count() > 0);
  ok('pas de débordement (Bâtiments)', await noOverflow(page));
  await page.screenshot({ path: `${SHOTS}/${label}-batiments.png` });
  await page.screenshot({ path: `${SHOTS}/${label}-batiments-tout.png`, fullPage: true });

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const file = `${SHOTS}/${label}-${dl.suggestedFilename()}`;
  await dl.saveAs(file);
  const off = await browser.newContext({ viewport: { width: w, height: h }, offline: true });
  const p2 = await off.newPage();
  p2.on('pageerror', e => errors.push(`export ${e.message}`));
  await p2.goto(`file://${file}`);
  await loadAll(p2);
  ok('export lisible hors ligne', await p2.locator('.dig').count() === total && /Copie hors ligne/.test(await p2.textContent('#date')), `${Math.round(fs.statSync(file).size / 1024)} Ko`);
  await off.close();

  ok('service worker : rien de la galerie en cache', await page.evaluate(async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (/galerie/.test(r.url)) return false; return true; }));
  await page.evaluate(() => fetch('/api/logout', { method: 'POST' }));
  await page.click('#refresh');
  await page.waitForSelector('text=Session terminée');
  ok('déconnexion : contenu effacé', await page.locator('.card').count() === 0);
  ok('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  try { await Promise.all([[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']].map(s => run(browser, s).catch(e => check(`[${s[2]}] parcours`, false, e.message.slice(0, 300))))); }
  finally { await browser.close(); }
  console.log(results.sort().join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})();
