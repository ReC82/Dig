/**
 * Parcours Chromium réel #203 — essai de la Fonderie. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 * Quatre comptes en parallèle : 390 parcours complet · 320 village plein · PC sans village (clavier) · 320 en/nl/es.
 *   RATE_LIMIT=off DB_FILE=test-203.sqlite PORT=3203 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3203 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/foundry-trial-203.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3203';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000, results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const prepare = async (tag, parcels, buildings = []) => {
    const USER = `fond203${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    if (parcels) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      parcels.forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      for (const [t, x, y, w] of [['maison', 12, 12, 4], ...buildings]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, 1)").run(uid, t, x, y, w, w);
      for (const [k, q] of [['minerai_fer', 30], ['charbon', 30]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    }
    return { USER, uid };
  };
  const real = uid => JSON.stringify(['inventory_stock', 'village_buildings', 'village_parcels', 'village_smelts', 'village_ops'].map(t => db.prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(uid)));
  const A = { a: await prepare('a', [[3, 3], [4, 3], [3, 4], [2, 3]], [['forge', 16, 12, 3], ['puits', 12, 16, 2]]), b: await prepare('b', [[3, 3], [4, 3]], [['forge', 16, 12, 3]]), c: await prepare('c', null), d: await prepare('d', [[3, 3], [4, 3], [3, 4]], [['forge', 16, 12, 3]]) };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async sel => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector(sel || '.vil-dock'); await pause(700);
    };
    const craft = async () => { await page.click('.vil-bub-build'); await page.click('[data-tab="craft"]'); await pause(300); };
    const start = async () => { await page.locator('.vil-foundry-go').scrollIntoViewIfNeeded(); await page.click('.vil-foundry-go'); await page.waitForSelector('.fdt-map, .fdt-scene'); await pause(400); };
    const txt = () => page.innerText('.fdt-box'), k = n => page.click(`.fdt-box [data-k="${n}"]`);
    return { ctx, page, village, craft, start, txt, k, shot: n => page.screenshot({ path: `${SHOTS}/f203-${n}.png` }) };
  };
  /** Aucun débordement horizontal, boutons d'au moins 44 px, action principale visible sans défiler. */
  const fits = async (s, name) => { const r = await s.page.evaluate(() => {
    const box = document.querySelector('.fdt-box'), main = box.querySelector('[data-k="main"]');
    if (box.scrollWidth > box.clientWidth || document.documentElement.scrollWidth > innerWidth) return 'déborde';
    const low = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length && b.offsetHeight < 43).map(b => b.textContent); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, li, b')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    return !main || main.getBoundingClientRect().bottom <= innerHeight || `action sous l'écran : ${Math.round(main.getBoundingClientRect().bottom)}`;
  }); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true), before = real(A.a.uid); await s.village(); await s.craft();
      await s.page.locator('.vil-foundry-go').scrollIntoViewIfNeeded(); check('catalogue Artisanat : carte Fonderie', /Fonderie · 2×2[\s\S]*rien n'est construit/.test(await s.page.innerText('.vil-foundry-go'))); await s.page.locator('.vil-foundry-go').scrollIntoViewIfNeeded(); await s.shot('catalogue-390');
      await s.start(); check('phrase d\'essai à l\'entrée', /Essai gratuit : aucune ressource réelle/.test(await s.txt())); await fits(s, '390 pose'); await s.shot('pose-390');
      check('place proposée libre', /Place libre/.test(await s.txt()) && await s.page.locator('.fdt-bld').count() === 3);
      const map = await s.page.locator('.fdt-map').boundingBox(); await s.page.touchscreen.tap(map.x + map.width / 2, map.y + map.height / 4); await pause(150);
      check('sur la maison : refus visible, bouton éteint', /Place occupée/.test(await s.txt()) && await s.page.locator('[data-k="main"]').isDisabled()); await s.shot('occupee-390');
      await s.k('other'); await pause(300); check('fonte depuis la Forge sans poser, minerais nommés et illustrés', /Fonte depuis la Forge[\s\S]*3 × Minerai de fer/.test(await s.txt()) && await s.page.locator('.fdt-ico img, .fdt-ico svg, .fdt-ico canvas').count() === 2); await fits(s, '390 fonte'); await s.shot('forge-390');
      await s.k('more'); await s.page.locator('[data-k="main"]').dblclick(); await pause(600); check('lot ×2 lancé une fois', /×2 · Fonte en cours/.test(await s.txt())); await s.shot('fusion-390');
      await s.k('spot'); await pause(300); await s.k('main'); await pause(900); check('Fonderie posée, lot conservé', /Fonte dans ta Fonderie[\s\S]*continue ici[\s\S]*×2/.test(await s.txt())); await s.shot('posee-390');
      await s.page.waitForSelector('.vil-smelt-ready', { timeout: 40000 }); await fits(s, '390 prêt'); await s.shot('pret-390'); await s.k('main'); await pause(900); check('2 lingots d\'essai', /En stock : 2/.test(await s.txt())); await s.shot('gain-390');
      await s.page.goBack(); await pause(400); check('Retour du téléphone : ferme l\'essai, catalogue intact', await s.page.locator('#foundry-modal').count() === 0 && await s.page.locator('.vil-cat').count() === 1);
      check('« Reprendre l\'essai », après les vrais bâtiments', await s.page.locator('.vil-cat-item:has(.vil-cat-row)').last().getAttribute('data-type') === 'foundry-trial' && /Reprendre/.test(await s.page.innerText('.vil-foundry-go'))); check('vrai village et inventaire identiques', real(A.a.uid) === before);
      await s.page.goBack(); await pause(300); await s.page.evaluate(() => DigVillage.goTo('forge')); await s.page.click('.vil-fg-smelt'); await pause(400); check('entrée depuis la vraie Fonte', await s.page.locator('.vil-scr-foot .vil-foundry-go').count() === 1 && await s.page.locator('.vil-smelt').count() === 1); await s.page.locator('.vil-scr-foot').scrollIntoViewIfNeeded(); await s.shot('vraie-fonte-390');
      await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true), before = real(A.b.uid); await s.village(); await s.craft(); await s.start();
      check('village plein : dit, parcelle prêtée', /village est plein/.test(await s.txt()) && await s.page.locator('.is-lent').count() === 1); await fits(s, '320 plein'); await s.shot('plein-320');
      await s.k('main'); await pause(900); await fits(s, '320 fonte'); await s.shot('fonte-320'); check('rien de réel', real(A.b.uid) === before);
      await s.page.click('.fdt-help summary'); await s.page.locator('.fdt-help').scrollIntoViewIfNeeded(); await s.shot('aide-320'); await s.k('reset'); await pause(500); check('recommencer : retour à la pose', await s.page.locator('.fdt-map').count() === 1); await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.village('.vil-acq'); await s.start();
      check('sans village : terrain prêté', /Terrain prêté/.test(await s.txt())); await fits(s, 'PC pose'); await s.shot('pose-pc');
      await s.page.focus('.fdt-map'); const at = () => s.page.evaluate(() => document.querySelector('.fdt-ghost').style.cssText), p0 = await at(); await s.page.keyboard.press('ArrowRight'); check('flèches du clavier', p0 !== await at());
      await s.page.keyboard.press('ArrowLeft'); await s.k('main'); await pause(900); await fits(s, 'PC fonte'); await s.shot('fonte-pc'); await s.page.keyboard.press('Escape'); await pause(200); check('Échap ferme', await s.page.locator('#foundry-modal').count() === 0); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true);
      for (const l of ['en', 'nl', 'es']) { await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village(); await s.craft(); await s.start(); await fits(s, `${l} pose`); await s.shot(`pose-${l}-320`); await s.k('other'); await pause(300); await fits(s, `${l} fonte`); await s.shot(`fonte-${l}-320`); }
      await s.ctx.close();
    },
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n')[0]))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
