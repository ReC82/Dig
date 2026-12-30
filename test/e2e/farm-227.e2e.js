/**
 * Parcours Chromium réel #227, lot 2 — Ferme : catalogue Cultures, construction, écran (chance actuelle → suivante), amélioration, chance dans le choix de
 * graine, ferme niveau 5, essai rapide, langues. Serveur de TEST seulement, base neuve, décisions de démarrage actives.
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-227.sqlite PORT=3127 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3127 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/farm-227.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3127';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const USER = `fm227${Date.now() % 1e6}`;
  await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  for (const [k, q] of [['pierre', 60], ['argile', 60], ['gres', 60], ['graine_ble', 3], ['graine_lampiole', 1], ['seau_eau', 2]]) put(k, q);
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
    addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message)); page.on('response', r => { if (r.status() >= 400 && /assets|\/api\//.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(BASE + '/');
  await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), USER);
  const village = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(700); };
  const sizes = async n => { for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) { await page.setViewportSize({ width: w, height: h }); await pause(300);
    const bad = await page.evaluate(() => (document.documentElement.scrollWidth > innerWidth + 1 ? 'page' : [...document.querySelectorAll('.vil-sheet *, .vil-bscreen *, .fyd-box *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName)[0] || ''));
    check(`${n} ${tag} : aucun débordement`, !bad, bad); await page.screenshot({ path: `${SHOTS}/f227-${n}-${tag}.png` }); } await page.setViewportSize({ width: 390, height: 844 }); await pause(200); };
  const screen = () => page.innerText('.vil-bscreen');
  const open = async () => { await village(); await page.evaluate(() => DigVillage.goTo('ferme')); await page.waitForSelector('.vil-farm-row'); await pause(400); };

  // Catalogue → construction réelle
  await village(); await page.evaluate(async () => { GameState.coins = 90000; Save.save(); await _syncToCloud(); }); await village(); await page.evaluate(() => DigVillage.goTo('ferme')); await pause(900);
  let t = `${await page.innerText('.vil-title-scr')}\n${await page.innerText('.vil-sheet')}`; check('catalogue : Ferme avec coût et description', /Ferme/.test(t) && /rendent plus souvent leur graine/.test(t), t.slice(0, 200)); await sizes('fiche');
  const b = await page.evaluate(async () => { const v = await (await fetch('/api/village')).json(); const r = await fetch('/api/village/build', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId, expectRev: v.rev, type: 'ferme', x: 16, y: 12 }) }); return { s: r.status, code: (await r.json()).code }; });
  check('construite', db.prepare("SELECT COUNT(*) n FROM village_buildings WHERE user_id = ? AND type = 'ferme'").get(uid).n === 1 && own('pierre') === 35, JSON.stringify(b).slice(0, 120));
  await open(); t = await screen();
  check('écran : chance actuelle et suivante, par plante', /65 %\s*→ 70 %/.test(t) && /50 %\s*→ 55 %/.test(t), t.slice(0, 260)); await sizes('niv1');
  // Amélioration
  await page.click('.vil-up-go'); await pause(300); await page.click('.vil-confirm .vil-btn-primary'); await pause(900); t = await screen();
  check('travaux : le niveau 1 compte encore', /65 %/.test(t) && /(29|30) min/.test(t) && own('gres') === 50, t.slice(0, 300)); await sizes('travaux');
  db.prepare("UPDATE village_buildings SET level = 5, work_started_ms = NULL, work_ends_ms = NULL, work_target = NULL WHERE user_id = ? AND type = 'ferme'").run(uid);
  await open(); t = await screen(); check('niveau 5 : 85 % et 70 %, maximum dit', /85 %/.test(t) && /70 %/.test(t) && /maximum/.test(t) && !/→/.test(t), t.slice(0, 260)); await sizes('niv5');
  await page.click('.vil-bscreen .vil-alch-help summary'); await pause(200); t = await screen(); check('règle de calcul', /ajoute 25 points/.test(t) && /60 % au départ, 85 % au plus/.test(t)); await page.screenshot({ path: `${SHOTS}/f227-regle.png` });
  // Cultures : la chance de la Ferme est comptée avant de planter
  await page.click('.vil-farm-crops'); await pause(400); await page.click('.vil-sheet .vil-btn-wide:has-text("Planter")'); await pause(300);
  t = await page.innerText('.vil-sheet'); check('choix de graine : 85 % et 70 %', /🌱 85 %/.test(t) && /🌱 70 %/.test(t), t.slice(0, 200));
  await page.click('.vil-crop-list .vil-btn-small:not([disabled])'); await pause(200); await page.click('.vil-confirm .vil-btn-primary'); await pause(700);
  check('plantée : chance figée', db.prepare('SELECT seed_pct p FROM village_crops WHERE user_id = ?').get(uid)?.p === 85);
  // Essai rapide
  const coins = () => db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data, before = [own('pierre'), own('graine_ble')].join(), c0 = JSON.parse(coins()).coinsCents;
  await open(); const t0 = Date.now(); await openTrial(page, 'farm_trial'); await page.waitForSelector('.fyd-pic'); await sizes('essai-debut');
  const press = async re => { await page.waitForFunction(x => new RegExp(x).test(document.querySelector('.fyd-box [data-k="main"]')?.textContent || ''), re, { timeout: 35000 }); await page.click('.fyd-box [data-k="main"]'); };
  const has = async re => { await page.waitForFunction(x => new RegExp(x).test(document.querySelector('.fyd-box')?.innerText || ''), re, { timeout: 35000 }); return true; };
  await press('Construire la Ferme'); check('essai : 65 %', await has('65 % de chance')); await press('Améliorer au niveau 2'); check('essai : 70 %', await has('70 % de chance')); await press('Planter et arroser'); await pause(700); await page.screenshot({ path: `${SHOTS}/f227-essai-pousse.png` }); await press('Récolter');
  await page.waitForSelector('.fyd-done'); await pause(400); t = await page.innerText('.fyd-box');
  check('essai : graine et chance réelle', /Graine de blé/.test(t) && /En vrai\s: 70\s% de chance, contre 60\s% sans Ferme/.test(t), t.slice(0, 200)); check('essai : moins de 60 s', Date.now() - t0 < 60000, `${Math.round((Date.now() - t0) / 1000)} s`); await sizes('essai-fin');
  check('essai : rien de réel', [own('pierre'), own('graine_ble')].join() === before && JSON.parse(coins()).coinsCents === c0);
  for (const [l, re] of [['en', /Chance to get the seed back[\s\S]*85/i], ['nl', /Kans om het zaad[\s\S]*85/i], ['es', /Probabilidad de recuperar[\s\S]*85/i], ['it', /85/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await open(); t = await screen(); check(`langue ${l}`, re.test(t), t.slice(0, 120).replace(/\n/g, ' ')); }
  await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(() => localStorage.setItem('dig_lang', 'nl')); await open(); await page.screenshot({ path: `${SHOTS}/f227-nl-320.png` });
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 300)}`); }).finally(() => { console.log(results.join('\n')); console.log(`${results.filter(r => r.startsWith('OK')).length} OK, ${results.filter(r => r.startsWith('FAIL')).length} FAIL`); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
