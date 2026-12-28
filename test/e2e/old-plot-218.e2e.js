/**
 * Parcours Chromium réel #218 — ancienne « Parcelle cultivable » décorative : retirée et remboursée à l'ouverture du village, une seule fois ; absente de
 * « Construire » ; vraie culture conservée. Serveur de TEST seulement. 320, 390 et PC en parallèle (trois comptes).
 *   RATE_LIMIT=off DB_FILE=test-218.sqlite PORT=3218 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3218 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/old-plot-218.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3218', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000, results = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (tag, w, h, touch) => {
    const USER = `plot218${tag}${RUN}`, H = { 'Content-Type': 'application/json' };
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: H, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    const b = (t, x, y, n) => Number(db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, n, n).lastInsertRowid);
    b('maison', 12, 12, 4); b('fontaine', 18, 14, 2); const plot = b('champ', 16, 12, 2);
    db.prepare("INSERT INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES ('real', ?, 'build', ?, '{}', ?, ?, 1)")
      .run(uid, `build218${tag}${RUN}`, JSON.stringify({ coins: 1500, gems: 0, fragments: 0, materials: { terre_meuble: 10, argile: 5 } }), JSON.stringify({ building: { id: plot } }));
    const now = Date.now();
    db.prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms) VALUES ('real', ?, 2, 3, 'ble', 'graine_ble', 'ble', 3, 14400000, 1, ?, ?)").run(uid, now, now);
    const crop = () => JSON.stringify(db.prepare('SELECT * FROM village_crops WHERE user_id = ?').all(uid)), crop0 = crop();
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', localStorage.getItem('dig_lang') || 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => check(`${tag} : aucune erreur de page`, false, e.message));
    await page.goto(`${BASE}/`);
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), USER);
    const village = async () => {
      await page.goto(`${BASE}/`); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed());
      const before = await page.evaluate(() => GameState.coinsCents);
      await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(700);
      return before;
    };
    const saved = () => { const s = db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid); return s ? JSON.parse(s.data).coinsCents : 0; };
    const c0 = await village(), msg = await page.locator('.vil-msg').innerText().catch(() => '');
    check(`${tag} : message unique et montants`, /retirée/.test(msg) && /1\s?500/.test(msg) && /10 /.test(msg) && /5 /.test(msg), msg);
    check(`${tag} : pièces rendues au jeu et à la sauvegarde`, await page.evaluate(() => GameState.coinsCents) === c0 + 150000 && saved() === c0 + 150000);
    check(`${tag} : bâtiment parti, voisin et culture conservés`, db.prepare('SELECT GROUP_CONCAT(type) t FROM village_buildings WHERE user_id = ?').get(uid).t === 'maison,fontaine' && crop() === crop0);
    check(`${tag} : rien de coupé`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.vil-msg')].every(m => m.scrollWidth <= m.clientWidth + 1 && m.getBoundingClientRect().bottom <= innerHeight)));
    await page.screenshot({ path: path.join(SHOTS, `218-carte-${tag}.png`) });
    const c1 = await village();
    check(`${tag} : rechargement sans second remboursement ni message`, c1 === c0 + 150000 && await page.evaluate(() => GameState.coinsCents) === c1 && await page.locator('.vil-msg').count() === 0);
    await page.locator('.vil-bub-build').first().click(); await page.waitForSelector('.vil-cat-tab');
    await page.locator('.vil-cat-tab[aria-label="Décorations"]').click(); await pause(300);
    const list = await page.locator('.vil-cat-item').evaluateAll(l => l.map(x => x.dataset.type));
    check(`${tag} : Décorations = fontaine seule`, list.join() === 'fontaine', list.join());
    await page.screenshot({ path: path.join(SHOTS, `218-decorations-${tag}.png`) });
    await page.locator('.vil-cat-tab[aria-label="Cultures"]').click(); await pause(300);
    check(`${tag} : raccourci Cultures présent`, await page.locator('.vil-cat-item[data-type="crops"]').count() === 1);
    await ctx.close();
  };
  await Promise.all([run('320', 320, 640, true), run('390', 390, 844, true), run('pc', 1280, 900, false)]);
  await browser.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
