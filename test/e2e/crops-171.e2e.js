/**
 * Parcours Chromium réel #171 (cultures du village, recette) — serveur de TEST seulement (base neuve) :
 *  - hors recette : aucun bouton ; en recette : choix d'une graine, confirmation, semis, arrosage, pousse, soif, récolte ;
 *  - double clic = une seule plantation ; deux appareils ; construction refusée sur une culture ; déterrer ;
 *  - panel 🌱 Cultures (réglage, kit) ; FR/EN/NL/ES ; captures 320 / 390 / 1280, aucun débordement, aucune erreur JavaScript.
 *
 *   DB_FILE=test-171.sqlite PORT=3171 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3171 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/crops-171.e2e.js
 *
 * Depuis l'ouverture publique (#171, 26/12) : parcours de RECETTE ; il referme d'abord la fonctionnalité dans la base de TEST.
 * Parcours réel : crops-opening-171.e2e.js.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3171';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`}`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const USER = 'crops171';
const HIDE = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }';

(async () => {
  const db = new Database(DBF);
  db.prepare("UPDATE preview_features SET mode = 'off' WHERE feature_key = 'crops'").run();   // état d'avant l'ouverture publique
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const LIMIT = 8000;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(LIMIT);
  const watch = p => { p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  watch(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const shots = async name => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(350);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      await page.screenshot({ path: `${SHOTS}/crp171-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(200);
  };
  const village = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: HIDE });
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 });
    await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(900);
  };
  const sheet = () => page.evaluate(() => document.querySelector('.vil-sheet').innerText);
  const crop = () => db.prepare('SELECT * FROM village_crops WHERE ended_ms IS NULL ORDER BY id DESC LIMIT 1').get();
  const own = it => db.prepare("SELECT qty FROM preview_sandbox_stock WHERE feature_key = 'crops' AND item = ?").get(it)?.qty ?? 0;
  const age = ms => db.prepare('UPDATE village_crops SET since_ms = since_ms - ? WHERE ended_ms IS NULL').run(ms);
  const confirm = () => page.locator('.vil-confirm .vil-btn-primary');
  const settled = () => page.waitForFunction(() => !document.querySelector('.vil-confirm'), null, { timeout: 8000 });

  // ── Préparation : compte, terrain, maison, trois extensions (en base) ──
  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, USER);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  const bl = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)");
  bl.run(uid, 'maison', 12, 12, 4, 4); bl.run(uid, 'alchimie', 9, 13, 2, 2);
  await village();
  check('hors recette : aucun bouton Cultures', !(await page.$('.vil-crops-open')) && !/graine/i.test(await sheet()));

  // ── Panel : ouverture privée puis kit ──
  db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('crops', 'private', ?) ON CONFLICT(feature_key) DO UPDATE SET mode = 'private', private_ids = excluded.private_ids").run(JSON.stringify([uid]));
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adm = await actx.newPage(); adm.setDefaultTimeout(LIMIT); watch(adm);
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn');
  await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#village/crops'; });
  await adm.waitForSelector('#crp-accounts button', { timeout: 10_000 });
  await adm.click('#crp-accounts button'); await adm.waitForFunction(() => /graine_ble ×3/.test(document.getElementById('crp-accounts').textContent));
  check('panel : kit de recette donné', own('graine_ble') === 3 && own('seau_eau') === 0);
  db.prepare("INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES ('crops', ?, 'seau_eau', 15)").run(uid);   // #172 : l'eau vient du puits
  await adm.fill('#crp-speed', '30'); await adm.click('#crp-save'); await pause(700);
  check('panel : accélération enregistrée', JSON.parse(db.prepare('SELECT data FROM crop_settings').get().data).speed === 30);
  await adm.screenshot({ path: `${SHOTS}/crp171-panel-pc.png` });
  await adm.setViewportSize({ width: 390, height: 844 }); await pause(300); await adm.screenshot({ path: `${SHOTS}/crp171-panel-390.png` });
  await adm.setViewportSize({ width: 1280, height: 900 });

  // ── Semis ──
  await village();
  await page.click('.vil-crops-open'); await pause(400);
  check('vue Cultures : stock de test, 2 parcelles libres', /test/.test(await sheet()) && /2 parcelle/.test(await sheet()), await sheet());
  await shots('apercu');
  await page.click('.vil-sheet .vil-btn-wide'); await pause(500);
  const imgs = await page.evaluate(() => [...document.querySelectorAll('.vil-crop-list img')].map(i => i.naturalWidth > 0));
  check('3 graines illustrées', imgs.length === 3 && imgs.every(Boolean), JSON.stringify(imgs));
  await shots('graines');
  await page.locator('.vil-crop-list button').first().click(); await pause(250);
  await shots('confirmation');
  await confirm().dblclick().catch(() => {}); await settled(); await pause(500);
  check('double clic : une seule culture, une graine débitée', db.prepare('SELECT COUNT(*) n FROM village_crops').get().n === 1 && own('graine_ble') === 2);
  check('semée : invite à arroser', /Arrose pour/.test(await sheet()), await sheet());
  await shots('semee');

  // ── Construction refusée sur la culture ──
  const c0 = crop();
  const spot = await page.evaluate(p => VillageGrid.checkBuild({ parcelSize: 4, gridParcels: 7 }, { parcels: [{ ...p, ordinal: 1 }], buildings: [] }, { x: p.px * 4, y: p.py * 4, w: 2, h: 2, kind: 'x' }, [VillageGrid.parcelRect(p, 4)]).reason, { px: c0.px, py: c0.py });
  check('aperçu : parcelle cultivée interdite aux bâtiments', spot === 'crop', spot);

  // ── Arrosage, pousse, récolte ──
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(700);
  const t1 = await sheet(); await pause(2200); const t2 = await sheet();
  check('en pousse : compte à rebours vivant', /En pousse/.test(t1) && t1 !== t2 && own('seau_eau') === 14, `${t1} → ${t2}`);
  age(4 * 60_000); await village(); await shots('pousse');
  age(3 * 60_000 + 50_000); await village(); await pause(200);
  await page.click('.vil-crops-open'); await page.click('.vil-crop-row');
  await page.waitForFunction(() => /Récolte prête/.test(document.querySelector('.vil-sheet').innerText), null, { timeout: 15_000 });
  check('devient mûre à l\'écran, sans recharger', !!(await page.$('.vil-crop-acts .vil-btn-primary')));
  await pause(400); await shots('mure');

  // ── Deux appareils : l'autre onglet récolte d'abord ──
  const stale = await page.evaluate(async id => { const v = await (await fetch('/api/village')).json();
    const post = () => fetch('/api/village/crop/harvest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cropId: id, requestId: crypto.randomUUID().replace(/-/g, ''), expectRev: v.rev, controllerId: _tabId }) }).then(r => r.status);
    return Promise.all([post(), post()]); }, c0.id);
  const got = own('ble');
  check('récoltes simultanées : une seule réussit', stale.sort().join() === '200,409' && got >= 3 && got <= 5, `${stale} ; blé ${got}`);
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(800);
  check('vue périmée : message et rien de plus', own('ble') === got && /actualisée/.test(await sheet()), await sheet());

  // ── Récolte à l'écran (lampiole) avec gain animé, soif ──
  const plantNth = async n => { await page.locator('.vil-crop-list button').nth(n).click(); await pause(200); await confirm().click(); await settled(); await pause(400); };
  await plantNth(2);
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(600);
  age(3600_000); await village(); await page.click('.vil-crops-open'); await page.click('.vil-crop-row'); await pause(400);
  check('soif : pause, pas de perte', /il manque de l'eau/.test(await sheet()), await sheet());
  await shots('soif');
  for (let i = 0; i < 2; i++) { await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(600); }
  age(3600_000); await village(); await page.click('.vil-crops-open'); await page.click('.vil-crop-row'); await pause(400);
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await page.waitForSelector('.vil-crop-gain', { timeout: 5000 });
  await page.screenshot({ path: `${SHOTS}/crp171-gain-390.png` });
  check('récolte affichée une fois', own('lampiole') >= 1 && /\+\d Fleur de lampiole/.test(await sheet()), await sheet());
  // ── Déterrer ──
  await plantNth(1);
  const n1 = own('graine_roncier');
  await page.locator('.vil-crop-acts .vil-btn').last().click(); await pause(200); await confirm().click(); await settled(); await pause(500);
  check('déterrer : graine rendue, parcelle libre', own('graine_roncier') === n1 + 1 && !crop());
  await plantNth(1);
  await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(500);

  // ── Langues (320 px) ──
  await page.setViewportSize({ width: 320, height: 640 }); await village(); await page.click('.vil-crops-open');
  for (const [l, re] of Object.entries({ en: /Bramble[\s\S]*Growing/, nl: /Braamstruik[\s\S]*Groeit/, es: /Zarza[\s\S]*Creciendo/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(500);   // sans recharger (limite de requêtes du profil)
    check(`langue ${l} : vue Cultures`, re.test(await sheet()) && !(await overflow()), await sheet());
    await page.screenshot({ path: `${SHOTS}/crp171-${l}-320.png` });
  }
  check('inventaire réel jamais crédité', db.prepare("SELECT COUNT(*) n FROM inventory_stock WHERE item IN ('ble','baies','lampiole','roseau','seau_eau') OR item LIKE 'graine_%'").get().n === 0);
  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
