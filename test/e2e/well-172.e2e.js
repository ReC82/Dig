/**
 * Parcours Chromium réel #172 (puits, recette) — serveur de TEST seulement (base neuve) :
 *  - hors recette : aucun puits ; en recette : construire (rien débité), descendre, attendre à l'écran, remonter (animations), arroser ;
 *  - double clic et deux appareils = une seule eau ; mouvement réduit ; panel ; FR/EN/NL/ES ; 320 / 390 / 1280.
 *
 *   DB_FILE=test-172.sqlite PORT=3172 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3172 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/well-172.e2e.js
 *
 * Depuis l'ouverture publique (#171, 26/12) : parcours de RECETTE ; il referme d'abord la fonctionnalité dans la base de TEST.
 * Parcours réel : crops-opening-171.e2e.js.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3172';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const USER = 'puits172';

(async () => {
  const db = new Database(DBF);
  db.prepare("UPDATE preview_features SET mode = 'off' WHERE feature_key = 'crops'").run();   // état d'avant l'ouverture publique
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const watch = p => { p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  watch(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, inView));
      await page.screenshot({ path: `${SHOTS}/puits172-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const village = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }' });
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 });
    await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(600);
  };
  const text = () => page.evaluate(() => (document.querySelector('.vil-bscreen') || document.querySelector('.vil-sheet')).innerText);
  const water = () => db.prepare("SELECT qty FROM preview_sandbox_stock WHERE feature_key = 'crops' AND item = 'seau_eau'").get()?.qty ?? 0;
  const age = ms => db.prepare('UPDATE village_wells SET started_ms = started_ms - ?, ready_ms = ready_ms - ? WHERE raised_ms IS NULL').run(ms, ms);
  const act = () => page.locator('.vil-well-act');
  const openWell = () => page.evaluate(() => DigVillage.goTo('puits'));

  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, USER);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  await village();
  await page.click('[data-disc-node="vil:build"]'); await pause(200);
  check('hors recette : aucun puits au catalogue', !/Puits/.test(await text()));

  db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('crops', 'private', ?) ON CONFLICT(feature_key) DO UPDATE SET mode = 'private', private_ids = excluded.private_ids").run(JSON.stringify([uid]));
  db.prepare("INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES ('crops', ?, 'graine_ble', 2)").run(uid);

  // ── Construction ──
  await village();
  await page.click('.vil-crops-open'); await pause(200);
  await shots('cultures-sans-puits');
  await page.click('.vil-well-row'); await pause(300);
  check('catalogue : puits mis en avant, coût non débité', /Puits · 2×2[\s\S]*rien n'est débité/.test(await text()), (await text()).slice(0, 200));
  await shots('catalogue');
  await page.locator('.vil-cat-item.is-focus .vil-cat-go').click(); await pause(300);
  await shots('placement');
  await page.locator('.vil-sheet .vil-btn-primary').click(); await page.waitForFunction(() => /construit/.test(document.querySelector('.vil-sheet').innerText)); 
  const b = db.prepare("SELECT * FROM village_buildings WHERE type = 'puits'").get();
  check('puits de test construit, aucune dépense', b.state === 'test' && db.prepare("SELECT cost FROM village_ops WHERE kind = 'build'").get().cost === null);
  await pause(400); await shots('carte');

  // ── Descendre (double clic), attendre à l'écran, remonter ──
  await openWell(); await pause(500);
  check('écran vide : action unique', /Le puits est libre/.test(await text()) && await act().count() === 1, await text());
  check('visuels du puits chargés', await page.evaluate(() => { const i = document.querySelector('.vil-well-bucket'); return i.complete && i.naturalWidth > 0; }));
  await shots('vide', '.vil-well-act');
  await act().dblclick().catch(() => {}); await page.waitForSelector('.vil-well.is-down');
  check('descente animée une fois', !!(await page.$('.vil-well.fx-lower')));
  await pause(1900);
  check('double clic : un seul seau', db.prepare('SELECT COUNT(*) n FROM village_wells').get().n === 1);
  const t1 = await text(); await pause(1500);
  check('compte à rebours vivant', /se remplit/.test(t1) && t1 !== await text());
  await shots('attente');
  age(22_000); await village(); await openWell();
  await page.waitForSelector('.vil-well.is-ready', { timeout: 12_000 });
  check('prêt à l\'écran sans recharger, rien crédité', /Seau plein/.test(await text()) && water() === 0);
  await pause(300); await shots('pret', '.vil-well-act');
  await page.evaluate(() => DigVillage.goUp()); await pause(400);
  await shots('carte-prete');
  await openWell(); await pause(300);
  await act().dblclick().catch(() => {}); await page.waitForSelector('.vil-well-gain');
  await pause(700); await page.screenshot({ path: `${SHOTS}/puits172-remontee-390.png` });
  await pause(1300); await page.screenshot({ path: `${SHOTS}/puits172-gain-390.png` });
  check('double clic : une seule eau', water() === 1 && /En stock : 1/.test(await text()), `${water()}`);

  // ── Deux appareils ──
  await act().click(); await page.waitForSelector('.vil-well.is-down'); age(60_000);
  const codes = await page.evaluate(async id => { const v = await (await fetch('/api/village')).json();
    const post = () => fetch('/api/village/well/raise', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ buildingId: id, requestId: crypto.randomUUID().replace(/-/g, ''), expectRev: v.rev, controllerId: _tabId }) }).then(r => r.status);
    return Promise.all([post(), post()]); }, b.id);
  check('remontées simultanées : une seule réussit', codes.sort().join() === '200,409' && water() === 2, `${codes} eau ${water()}`);

  // ── Boucle : semer, arroser, sans eau → aller au puits ──
  db.prepare("UPDATE preview_sandbox_stock SET qty = 0 WHERE feature_key = 'crops' AND item = 'seau_eau'").run();
  await village(); await page.click('.vil-crops-open'); await page.locator('.vil-sheet .vil-btn-wide').click(); await pause(200);
  await page.locator('.vil-crop-list button').first().click(); await page.locator('.vil-confirm .vil-btn-primary').click();
  await page.waitForSelector('.vil-crop-acts .vil-well-go'); await pause(400);
  await shots('sans-eau', '.vil-well-go');
  await page.click('.vil-well-go'); await page.waitForSelector('.vil-well'); await act().click(); await page.waitForSelector('.vil-well.is-down');
  age(60_000); await village(); await openWell(); await page.waitForSelector('.vil-well.is-ready'); await act().click(); await page.waitForSelector('.vil-well-gain');
  await page.locator('.vil-bscreen .vil-btn', { hasText: 'Arroser' }).click(); await pause(300);
  await page.locator('.vil-crop-row:not(.vil-well-row)').click(); await page.locator('.vil-crop-acts .vil-btn-primary').click(); 
  await page.waitForFunction(() => /En pousse/.test(document.querySelector('.vil-sheet').innerText));
  check('boucle : l\'eau du puits arrose la culture', water() === 0 && db.prepare('SELECT water_given w FROM village_crops').get().w === 1);

  // ── Mouvement réduit, langues à 320 px ──
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openWell(); await pause(200); await act().click(); await page.waitForSelector('.vil-well.is-down');
  check('mouvement réduit : aucune animation', await page.evaluate(() => [...document.querySelectorAll('.vil-well *')].every(e => getComputedStyle(e).animationName === 'none')));
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /bucket is filling/, nl: /emmer vult zich/, es: /cubo se está llenando/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(400);
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 80));
    await page.screenshot({ path: `${SHOTS}/puits172-${l}-320.png` });
  }

  // ── Panel ──
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adm = await actx.newPage(); adm.setDefaultTimeout(8000); watch(adm);
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn');
  await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#village/crops'; });
  await adm.waitForSelector('#crp-accounts button'); await adm.fill('#crp-well-minutes', '45'); await adm.click('#crp-save'); await pause(600);
  check('panel : durée du puits enregistrée', JSON.parse(db.prepare('SELECT data FROM crop_settings').get().data).well.minutes === 45);
  await adm.screenshot({ path: `${SHOTS}/puits172-panel-pc.png` });
  check('inventaire réel jamais crédité', db.prepare("SELECT COUNT(*) n FROM inventory_stock WHERE item = 'seau_eau'").get().n === 0);
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
