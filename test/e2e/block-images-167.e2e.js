/**
 * #167 lot 2 — parcours Chromium sur un serveur de TEST neuf : Fer météorique (et Cristal ancien, blocs festifs) illustrés au
 * minage et dans le bestiaire, médailles, réutilisations, repli emoji si l'image échoue, 320 / 390 / PC.
 *   Préparer : DB_FILE=<abs> node test/e2e/block-images-167.e2e.js --seed <base source en lecture seule contenant les images>
 *   Serveur : NODE_ENV=development DB_FILE=<abs> PORT=3167 RATE_LIMIT=off node server/index.js
 *   Parcours : DIG_E2E_BASE=http://127.0.0.1:3167 SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/block-images-167.e2e.js
 */
'use strict';
const path = require('path');
if (process.argv[2] === '--seed') {
  if (!path.isAbsolute(process.env.DB_FILE || '') || /\/home\/ubuntu\/Dig\//.test(process.env.DB_FILE)) throw new Error('DB_FILE de test absolu requis');
  const db = require('../../server/db'); db.initDb();
  const cat = require('../../server/blockCatalog'), studio = require('../../server/iconStudio'); cat.init(); studio.init();
  const src = new (require('better-sqlite3'))(process.argv[3], { readonly: true });
  const copy = (sha) => { const r = src.prepare('SELECT sha,target,source,mime,bytes,meta FROM icon_studio_assets WHERE sha=?').get(sha);
    db.getDb().prepare('INSERT OR IGNORE INTO icon_studio_assets (sha,target,source,mime,bytes,meta) VALUES (@sha,@target,@source,@mime,@bytes,@meta)').run(r); };
  for (const [id, sha] of Object.entries(cat.CHOSEN_IMAGES_167.images)) { copy(sha); cat.upsertDraftType({ ...(cat.getDraft() ?? cat.getPublished()).types.find(t => t.id === id), image: `/media/icons/${sha}.webp` }); }
  for (const id of ['pieces', 'gemmes', 'medaille_or']) {
    const e = src.prepare("SELECT asset_sha s, details d FROM icon_studio_events WHERE target=? AND action='applied' ORDER BY id DESC LIMIT 1").get(`ui:${id}`);
    copy(e.s); db.getDb().prepare("INSERT INTO icon_studio_events (target,action,asset_sha,details) VALUES (?,'applied',?,?)").run(`ui:${id}`, e.s, e.d);
  }
  console.log('base prête'); process.exit(0);
}
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3167', SHOTS = process.env.SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const root = `${process.env.HOME}/.cache/ms-playwright`, dir = fs.readdirSync(root).filter(d => /^chromium/.test(d)).sort().pop();
const exe = [`${root}/${dir}/chrome-linux64/chrome`, ...['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell'].map(x => `${root}/${dir}/${x}`)].find(f => fs.existsSync(f));
const pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0;
const check = (c, m) => { console.log(`${c ? 'OK ' : 'KO '} ${m}`); if (c) ok++; else process.exitCode = 1; };
const loaded = sel => { const i = document.querySelector(sel); return !!i && i.complete && i.naturalWidth > 0 && i.getAttribute('src'); };

async function open(browser, w, h, block) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
  if (block) await ctx.route(/\/media\/icons\/.*\.webp$/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE);
  const u = `b167${w}${block ? 'x' : ''}${Date.now() % 100000}`;
  await page.evaluate(async u => { await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }); }, u);
  await page.goto(BASE);
  await page.waitForSelector('#block-name:not(:empty)'); await pause(1500);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { d.hidden = true; }); document.body.classList.remove('wn-open'); });
  return { ctx, page, errors };
}
const force = (page, id) => page.evaluate(id => { Blocks.current = { ...Blocks.current, type: Blocks.byId(id), hp: 999, maxHp: 999, nature: undefined }; renderBlock(); }, id);

(async () => {
  const icons = (await (await fetch(`${BASE}/api/ui-icons`)).json()).icons;
  for (const k of ['medaille_or', 'medaille_argent', 'medaille_bronze', 'quete_coins100', 'quete_find_gem']) check(/^\/media\/icons\//.test(icons[k] || ''), `/api/ui-icons sert ${k}`);
  check(icons.quete_coins100 === icons.pieces && icons.quete_find_gem === icons.gemmes, 'réutilisations : mêmes images que pièces et gemmes');
  const browser = await chromium.launch({ executablePath: exe });
  await Promise.all([[320, 640], [390, 844], [1280, 900]].map(async ([w, h]) => {
    const { ctx, page, errors } = await open(browser, w, h);
    for (const id of ['cristal_ancien', 'festif_paquet_cadeau', 'fer_meteorique']) {
      await force(page, id);
      await page.waitForFunction(loaded, '#block-icon img', { timeout: 6000 }).catch(() => {});
      const src = await page.evaluate(loaded, '#block-icon img');
      check(src && src === await page.evaluate(id => Blocks.byId(id).image, id), `${w} : ${id} illustré au minage (${src})`);
    }
    await page.screenshot({ path: `${SHOTS}/b167-${w}-minage.png` });
    // Matériaux cités dans un texte du bestiaire : mêmes images
    const r = await page.evaluate(async () => {
      const inv = document.createElement('span'); IconLibrary.render(inv, Blocks.byId('fer_meteorique'));
      const html = [1, 2, 3].map(n => `${n} ${UiIcons.html(MEDAL_ICON_IDS[n - 1], '?')}`).join(' ');
      return { same: inv.querySelector('img')?.getAttribute('src') === Blocks.byId('fer_meteorique').image, medals: (html.match(/<img/g) || []).length };
    });
    check(r.same, `${w} : inventaire / runes / boutique (IconLibrary) : même image`);
    check(r.medals === 3, `${w} : les 3 médailles sont illustrées`);
    await page.evaluate(() => document.getElementById('pvp-intro')?.remove());
    await page.click('.nav-btn[data-view="collection"]'); await pause(400);
    const tab = await page.$('#coll-tab-creatures');
    if (tab) { await tab.click(); await pause(1500); }
    const cards = await page.$$('.cr-btile');
    for (let i = 0; i < Math.min(cards.length, 12); i++) {   // première fiche dont une source cite les blocs légendaires
      await page.evaluate(i => document.querySelectorAll('.cr-btile')[i]?.click(), i); await pause(250);
      if (await page.$('.cr-bsrc .cr-mat')) break;
      await page.evaluate(() => document.querySelector('.cr-bback')?.click()); await pause(150);
    }
    await pause(600);
    const mats = await page.$$eval('.cr-bsrc .cr-mat', els => els.map(e => [e.getAttribute('aria-label'), !!e.querySelector('img')?.naturalWidth, Math.round(e.getBoundingClientRect().height)]));
    check(mats.some(m => /météorique/.test(m[0]) && m[1]), `${w} : bestiaire, sources légendaires illustrées ${JSON.stringify(mats)}`);
    const li = await page.$('.cr-bsrc'); if (li) { await li.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/b167-${w}-bestiaire.png` }); }
    check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${w} : aucun débordement`);
    check(!errors.length, `${w} : aucune erreur JS ${errors.join(' | ').slice(0, 200)}`);
    await ctx.close();
  }));
  const { page } = await open(browser, 390, 844, true);
  await force(page, 'fer_meteorique'); await pause(700);
  const fb = await page.evaluate(() => document.getElementById('block-icon').textContent);
  check(fb === '☄', `repli emoji si l'image échoue (${fb})`);
  await browser.close(); console.log(`${ok} contrôles OK`);
})().catch(e => { console.error(e); process.exit(1); });
