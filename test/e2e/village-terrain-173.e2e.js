/**
 * Parcours Chromium réel #173 (terrain et lisibilité des parcelles du village) — serveur de TEST seulement (base neuve).
 *  - un village de 5 parcelles : maison, alchimie, puits, une culture ; parcelles libres, achetables et verrouillées ;
 *  - vue, vue d'ensemble, zoom, sélection d'une parcelle, placement d'un bâtiment (emplacement libre et occupé) ;
 *  - caméra et zones tactiles identiques à la version de référence si DIG_E2E_REF est donné (dossier public/js d'avant) ;
 *  - captures 320 / 390 / 1280, aucun débordement, aucune erreur JavaScript, village inchangé par l'affichage.
 *
 *   RATE_LIMIT=off DB_FILE=test-173.sqlite PORT=3173 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3173 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> [DIG_E2E_REF=<js d'avant>] NODE_PATH=<playwright-core> node test/e2e/village-terrain-173.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3173';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const REF = process.env.DIG_E2E_REF || '';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const HIDE = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal { display: none !important; }';
const RUN = Date.now() % 1000000;

const at = (page, tx, ty) => page.evaluate(([tx, ty]) => {
  const cam = DigVillage._test.cam(), c = document.querySelector('.vil-canvas').getBoundingClientRect();
  return { x: (tx * 32 - cam.x) * cam.s + c.width / 2, y: (ty * 32 - cam.y) * cam.s + c.height / 2, s: cam.s, left: c.left, top: c.top, w: c.width, h: c.height };
}, [tx, ty]);
/** Luminance et vert moyens du canevas autour d'une case. */
const pix = async (page, tx, ty, r = 6) => {
  const p = await at(page, tx, ty);
  return page.evaluate(([x, y, r]) => {
    const d = Math.min(2, devicePixelRatio || 1), im = document.querySelector('.vil-canvas').getContext('2d').getImageData(Math.round((x - r) * d), Math.round((y - r) * d), 2 * r * d, 2 * r * d).data;
    let R = 0, G = 0, B = 0; const n = im.length / 4;
    for (let i = 0; i < im.length; i += 4) { R += im[i]; G += im[i + 1]; B += im[i + 2]; }
    return { lum: (0.3 * R + 0.59 * G + 0.11 * B) / n, sat: (Math.max(R, G, B) - Math.min(R, G, B)) / n };
  }, [p.x, p.y, r]);
};

(async () => {
  const db = new Database(DBF);
  for (const key of ['inventory', 'village', 'crops']) {   // base neuve sous NODE_ENV=test : drapeaux fermés
    const r = await fetch(`${BASE}/api/admin/previews/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify({ mode: 'public', go: 'GO', note: 'e2e #173' }) });
    if (!r.ok) throw new Error(`drapeau ${key} : ${r.status} ${await r.text()}`);
  }
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [], geo = {};
  // comptes et villages préparés un par un, avant les parcours : ce script et le serveur n'écrivent jamais en même temps
  const prepare = async tag => {
    const USER = `ter173${tag}${RUN}`;
    const st = (await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) })).status;
    check('inscription', st === 200, String(st));
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3], [2, 3], [3, 4], [3, 2]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    const bl = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)");
    bl.run(uid, 'maison', 12, 12, 4, 4); bl.run(uid, 'alchimie', 9, 13, 2, 2); bl.run(uid, 'puits', 13, 9, 2, 2);
    db.prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, water_given, grown_ms, since_ms, planted_ms)
      VALUES ('real', ?, 3, 4, 'ble', 'graine_ble', 'ble', 1, 7200000, 2, 2, 3600000, ?, ?)`).run(uid, Date.now(), Date.now());
    const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, 2000, datetime('now'))");
    for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'terre_meuble', 'argile', 'quartz']) up.run(uid, it);
  };
  for (const tag of ['390', '320', 'pc', 'special']) await prepare(tag);
  /** États particuliers (390) : parcelle voisine bloquée par la maison (cadenas), images absentes (dessin de secours). */
  const special = async (name, setup) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await setup(ctx);
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${name} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(async u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), `ter173special${RUN}`);
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: HIDE });
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 });
    await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(1500);
    check(`${name} : carte dessinée`, (await pix(page, 17, 13)).lum > 60);
    await page.screenshot({ path: `${SHOTS}/ter173-${name}.png` }); await ctx.close();
  };
  const specials = async () => {
    await special('cadenas', c => c.route(/\/api\/village$/, async r => { const res = await r.fetch(), d = await res.json();
      const far = p => p.px !== 3 && p.py !== 3;
      d.lockedParcels = d.buyable.filter(far).map(p => ({ ...p, needLevel: 2 })); d.buyable = d.buyable.filter(p => !far(p)); await r.fulfill({ response: res, json: d }); }));
    await special('secours', c => c.route(/\/assets\/village\//, r => r.abort()));
  };
  const run = async (w, h, tag, phase) => {
    const USER = `ter173${tag}${RUN}`, touch = tag !== 'pc', id = `${tag}-${phase}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    if (phase === 'avant') await ctx.route(/\/js\/village(Assets|Grid)?\.js/, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(REF, new URL(r.request().url()).pathname.split('/').pop())) }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${id} ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(`${id} ${m.text()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(async u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), USER);
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: HIDE });
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 });
    const before = await page.evaluate(async () => { const d = await (await fetch('/api/village')).json(); return JSON.stringify([d.parcels, d.buildings.map(b => [b.id, b.x, b.y])]); });
    await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(1500);
    check(`${id} : aucun débordement horizontal`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const shot = n => page.screenshot({ path: `${SHOTS}/ter173-${n}-${id}.png` });
    await shot('vue');
    const g = geo[id] = { cam: await page.evaluate(() => DigVillage._test.cam()) };
    if (phase === 'apres') {
      const free = await pix(page, 17, 13), buy = await pix(page, 17, 9), lock = await pix(page, 9, 17);
      g.pix = { free, buy, lock };
      check(`${id} : achetable plus sombre que le village`, buy.lum < free.lum * 0.85, `${buy.lum.toFixed(0)} / ${free.lum.toFixed(0)}`);
    }
    const tap = async (tx, ty) => { const p = await at(page, tx, ty); if (touch) await page.touchscreen.tap(p.left + p.x, p.top + p.y); else await page.mouse.click(p.left + p.x, p.top + p.y); await pause(350); return page.evaluate(() => JSON.stringify(DigVillage._test.sel())); };
    g.free = await tap(18, 14); await shot('libre');
    g.crop = await tap(14, 18);
    g.other = await tap(17.5, 9.5); await shot('voisine');
    await tap(14, 14); g.house = await page.evaluate(() => [DigVillage._test.screen(), DigVillage._test.sel()]);
    await page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); }); await pause(250);
    const ms = [];
    for (let i = 0; i < 3; i++) { await page.click('.vil-cbtn >> nth=0'); await pause(150); }
    await pause(600); await shot('zoom');
    for (let i = 0; i < 9; i++) { await page.click('.vil-cbtn >> nth=1'); await pause(60); ms.push(await page.evaluate(() => DigVillage._test.paintMs())); }
    g.paint = ms.sort((a, b) => a - b)[4];   // médiane de 9 dessins
    await pause(500); await shot('ensemble');
    check(`${id} : temps de dessin médian < 16 ms`, g.paint < 16, `${g.paint.toFixed(1)} ms`);
    // placement : grille et cadres des parcelles visibles, aperçu ✓ / ✕, puis annulation
    await page.click('.vil-cbtn >> nth=2'); await pause(200);
    await page.evaluate(() => [...document.querySelectorAll('.vil-sheet button')].find(x => /Construire/.test(x.textContent)).click()); await pause(400);
    await page.locator('.vil-cat-item .vil-btn-small:not([disabled])').first().click(); await pause(700);
    check(`${id} : placement ouvert`, await page.evaluate(() => DigVillage._test.mode()) === 'place'); await shot('placement');
    const over = await at(page, 13, 13);   // sur la maison : refusé
    if (touch) await page.touchscreen.tap(over.left + over.x, over.top + over.y); else await page.mouse.click(over.left + over.x, over.top + over.y);
    await pause(400); await shot('occupe');
    await page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); }); await pause(200);
    const after = await page.evaluate(async () => { const d = await (await fetch('/api/village')).json(); return JSON.stringify([d.parcels, d.buildings.map(b => [b.id, b.x, b.y])]); });
    check(`${id} : village inchangé par l'affichage`, before === after);
    await ctx.close();
  };
  // un compte par taille d'écran (une seule session de jeu par compte) : les trois parcours sont indépendants
  const phases = REF ? ['avant', 'apres'] : ['apres'], size = async (w, h, tag, list) => { for (const p of list) await run(w, h, tag, p); };
  const done = await Promise.allSettled([size(390, 844, '390', phases), size(320, 640, '320', phases), size(1280, 900, 'pc', phases), specials()]);
  for (const r of done) if (r.status === 'rejected') check('parcours mené à son terme', false, String(r.reason).split('\n')[0]);
  fs.writeFileSync(`${SHOTS}/ter173-geo.json`, JSON.stringify(geo, null, 1));
  if (REF) for (const tag of ['390', '320', 'pc']) for (const k of ['cam', 'free', 'crop', 'other', 'house']) {
    const a = JSON.stringify((geo[`${tag}-avant`] || {})[k]), b = JSON.stringify((geo[`${tag}-apres`] || {})[k]);
    check(`${tag} : ${k} identique à la version de référence`, a !== undefined && a === b, a === b ? b : `${a} → ${b}`);
  }
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 4).join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(results.join('\n')); console.error(e); process.exit(1); });
