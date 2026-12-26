/**
 * Parcours Chromium réel #139 — pastilles BÊTA / TEST, serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES :
 * mêmes statuts pour `lody` et un compte normal, avertissement au toucher, 320 / 390 / PC, 4 langues, panel.
 *
 *   DIG_HOLIDAY_GIFT=0 DB_FILE=test-139.sqlite PORT=3139 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3139 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/player-modes-139.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3139';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [];
  const browser = await chromium.launch({ executablePath: EXE });
  const seen = {};
  try {
    for (const name of ['lody', 'inscrit139']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
        addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }); });
      const page = await ctx.newPage(); page.setDefaultTimeout(8000);
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(BASE + '/');
      await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
      const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      const type = kind => db.prepare('SELECT id FROM village_catalog WHERE kind = ?').get(kind)?.id;
      const add = (t, x, y, w, h) => Number(db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, h).lastInsertRowid);
      add('maison', 12, 12, 4, 4);
      const ids = { sanctuary: add(type('sanctuary'), 16, 12, 2, 2), alchemy: add(type('alchemy'), 18, 12, 2, 2), forge: add(type('forge'), 8, 12, 3, 3) };
      const village = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(500); };
      const modes = () => page.evaluate(() => [...document.querySelectorAll('.mode-badge')].filter(b => b.offsetParent).map(b => b.dataset.mode));
      const got = seen[name] = {};
      await village();
      for (const [k, id] of Object.entries(ids)) { await page.evaluate(i => DigVillage._test.openScreen(i), id); await pause(300); got[k] = await modes(); }
      await village(); await page.click('.vil-crops-open'); await pause(300); got.crops = await modes();
      await page.click('.vil-sheet .mode-badge summary'); await pause(150);
      check(`${name} : avertissement au toucher`, /peuvent encore évoluer/.test(await page.locator('.vil-sheet .mode-badge-note').innerText()));
      const view = await page.evaluate(async () => { const r = await (await fetch('/api/creatures')).json(), v = await (await fetch('/api/village')).json(); return { badge: r.badge, modes: v.modes, caves: r.caves }; });
      got.api = view;
      if (name !== 'lody') {
        for (const [w, h, tag] of SIZES) {
          await page.setViewportSize({ width: w, height: h });
          await village(); await page.evaluate(i => DigVillage._test.openScreen(i), ids.sanctuary); await pause(500);
          const box = await page.locator('.vil-bscreen .mode-badge summary').boundingBox();
          check(`${tag} : zone tactile de 44 px, aucun débordement`, box.height >= 44 && !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), JSON.stringify(box));
          await page.screenshot({ path: `${SHOTS}/m139-sanctuaire-${tag}.png` });
          await village(); await page.click('.vil-crops-open'); await pause(300);
          await page.screenshot({ path: `${SHOTS}/m139-cultures-${tag}.png` });
          await page.evaluate(() => { document.querySelector('.vil-sheet .mode-badge').replaceWith(DigModeBadge.node('test', 'fr')); }); await pause(100);
          check(`${tag} : TEST, avertissement visible sans toucher`, await page.locator('.mode-badge.is-test .mode-badge-note').isVisible());
          await page.screenshot({ path: `${SHOTS}/m139-test-${tag}.png` });
        }
        await page.setViewportSize({ width: 390, height: 844 });
        for (const [l, re] of [['en', /BETA/], ['nl', /BÈTA/], ['es', /BETA/]]) {
          await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(); await page.click('.vil-crops-open'); await pause(250);
          check(`langue ${l}`, re.test(await page.locator('.vil-sheet .mode-badge').innerText()));
        }
        await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForTimeout(500);
        await page.evaluate(() => switchView('collection')); await pause(500);
        for (const re of [/Inventaire/, /Diglings/]) { const b = page.locator('button:visible, [role=tab]:visible').filter({ hasText: re }).first(); if (await b.count()) { await b.click(); await pause(600); } }
        check('écran des Diglings : BÊTA une seule fois', (await modes()).join() === 'beta', (await modes()).join());
        await page.screenshot({ path: `${SHOTS}/m139-diglings-390.png` });
      }
      await ctx.close();
    }
    check('ateliers, cultures : BÊTA ; Forge stable sans pastille', JSON.stringify([seen.inscrit139.sanctuary, seen.inscrit139.alchemy, seen.inscrit139.forge, seen.inscrit139.crops]) === '[["beta"],["beta"],[],["beta"]]', JSON.stringify(seen.inscrit139));
    check('lody et compte normal : mêmes pastilles', JSON.stringify({ ...seen.lody, api: seen.lody.api.modes }) === JSON.stringify({ ...seen.inscrit139, api: seen.inscrit139.api.modes }) && seen.lody.api.badge === seen.inscrit139.api.badge, JSON.stringify(seen));
    const adm = (m, u, b) => fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: b ? JSON.stringify(b) : undefined }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
    const no = await adm('PUT', '/api/admin/previews/wild_caves', { mode: 'test', note: 'essai' });
    check('panel : TEST refusé tant que l\'isolation n\'est pas déclarée', no.status === 409 && no.body.code === 'test_not_isolated', JSON.stringify(no));
    check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  } catch (e) { check('parcours complet', false, e.stack); }
  finally { await browser.close(); db.close(); }
  console.log(results.join('\n'));
  const ko = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - ko}/${results.length}`);
  process.exitCode = ko ? 1 : 0;
})();
