/**
 * Parcours Chromium #235 — le champ reste après la récolte (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) :
 * récolte → champ vide → rechargement → liste → autre plante → déterrer → stock nul → bâtiment refusé → réaffecter ; essai rapide ; 320 / 390 / PC, 4 langues.
 *
 *   RATE_PROFILE_MAX=600 DIG_HOLIDAY_GIFT=0 DB_FILE=test-235.sqlite PORT=3135 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3135 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/fields-235.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const openTrial = require('./_trial-hub');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3135';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + extra : ''}`); };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [];
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/');
  const name = `cha${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  put('graine_ble', 1); put('graine_roncier', 1); put('seau_eau', 5);
  const sheet = () => page.evaluate(() => document.querySelector('.vil-sheet').innerText);
  const village = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(300); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(500); };
  const list = async () => { await village(); await page.click('.vil-crops-open'); await pause(250); };
  const yes = async () => { await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(800); };
  const shots = async n => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      const wide = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.vil-sheet *')].map(b => b.getBoundingClientRect().right - innerWidth)].some(x => x > 1));
      check(`${n} ${tag} : aucun débordement`, !wide);
      await page.screenshot({ path: `${SHOTS}/champ-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };

  // Semis → eau → maturité avancée en base → récolte
  await list(); await page.locator('.vil-sheet .vil-btn-wide').last().click(); await pause(250);
  check('terrain libre : pas de bouton « Réaffecter »', await page.locator('.vil-field-clear').count() === 0);
  await page.locator('.vil-crop-list button:enabled').first().click(); await yes();
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(700);
  db.prepare('UPDATE village_crops SET since_ms = since_ms - 14400000, seed_pct = 0').run();
  await list(); await page.locator('.vil-crop-row').first().click(); await pause(250);
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(900);
  let t = await sheet();
  check('récolte : gain annoncé, champ vide et choix des graines dans la même fiche', /\+[3-5] Blé/.test(t) && /Champ vide/.test(t) && /Graine|graine/.test(t) && own('ble') >= 3, t);
  await shots('recolte');
  await list(); t = await sheet();
  check('après rechargement : le champ est là, en attente', /Champ vide\s*En attente de graine/.test(t) && await page.locator('.vil-field-row').count() === 1, t);
  await shots('liste');

  // Autre plante, puis déterrer : le champ reste
  await page.click('.vil-field-row'); await pause(250);
  await page.locator('.vil-crop-list button:enabled').first().click(); await yes();
  check('une autre plante pousse dans le même champ', db.prepare('SELECT plant FROM village_crops WHERE ended_ms IS NULL').get()?.plant === 'roncier');
  await page.locator('.vil-crop-acts .vil-btn:not(.vil-btn-primary)').click(); await yes();
  t = await sheet(); check('déterrer : graine rendue, champ gardé', own('graine_roncier') === 1 && /Champ vide/.test(t) && await page.locator('.vil-field-clear').count() === 1, t);
  put('graine_roncier', 0);

  // Sans graine : chemin vers les Diglings, rien à planter ; bâtiment refusé ; réaffectation confirmée
  await list(); await page.click('.vil-field-row'); await pause(250); t = await sheet();
  check('stock nul : d\'où viennent les graines', await page.locator('.vil-crop-tip button').count() > 0 && await page.locator('.vil-crop-list button:enabled').count() === 0, t);
  await shots('sans-graine');
  const build = () => page.evaluate(async () => { const v = await (await fetch('/api/village')).json(); return VillageGrid.checkBuild(v.config, v, { x: 17, y: 13, w: 2, h: 2, kind: 'decoration' }, v.crops.fields.map(f => ({ ...VillageGrid.parcelRect(f, v.config.parcelSize), empty: true }))).reason; });
  check('construire sur le champ : refus expliqué', await build() === 'field', String(await build()));
  await page.locator('.vil-field-clear').click(); await pause(250); check('confirmation claire', /rien n'est débité ni remboursé/.test(await sheet()), await sheet());
  await shots('confirmation'); await yes(); t = await sheet();
  check('terrain libre, constructible', /Terrain libre/.test(t) && !/Champ vide/.test(t) && await build() === null && db.prepare('SELECT COUNT(*) n FROM village_fields').get().n === 0, t);

  // Langues, à 320 px
  db.prepare("INSERT INTO village_fields VALUES ('real', ?, 4, 3, 1)").run(uid);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of [['en', /Empty field/], ['nl', /Leeg veld/], ['es', /Campo vacío/]]) {
    await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await list(); const a = await sheet(); await page.click('.vil-field-row'); await pause(250); const b = await sheet();
    check(`${l} : traduit, sans clé brute`, re.test(a) && re.test(b) && !/cr_|undefined/.test(a + b), a + b);
    check(`${l} 320 : aucun débordement`, !(await page.evaluate(() => [...document.querySelectorAll('.vil-sheet *')].some(b => b.getBoundingClientRect().right > innerWidth + 1))));
    await page.locator('.vil-field-clear').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/champ-${l}-320.png` });
  }

  // Essai rapide : même règle, en moins d'une minute, sans toucher au réel
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.setViewportSize({ width: 390, height: 844 }); await village();
  const real = () => JSON.stringify(['village_crops', 'village_fields', 'inventory_stock'].map(x => db.prepare(`SELECT * FROM ${x}`).all())), before = real(), t0 = Date.now();
  await openTrial(page, 'crops_trial');
  const press = async s => { await page.locator('.fyd-card button:enabled', { hasText: s }).first().click({ timeout: 40_000 }); await pause(400); };
  for (const s of ['Planter', 'Descendre', 'Remonter', 'Arroser', 'Récolter']) await press(s);
  const card = () => page.evaluate(() => document.querySelector('.fyd-card').parentElement.innerText);
  t = await card(); check('essai : champ vide conservé', /Champ vide/.test(t) && /Le champ reste en place/.test(t), t);
  const secs = Math.round((Date.now() - t0) / 1000); await page.screenshot({ path: `${SHOTS}/champ-essai-390.png` });
  await press('Réaffecter'); t = await card(); check('essai : terrain rendu', /Parcelle libre/.test(t), t);
  check(`essai terminé en ${secs} s, réel intact`, secs < 90 && real() === before);
  check('aucune erreur de page ni image manquante', !errors.length, errors.join(' | '));
  await browser.close(); console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
