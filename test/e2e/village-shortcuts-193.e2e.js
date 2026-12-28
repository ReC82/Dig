/**
 * Parcours Chromium réel #193 — bulles « Mes Diglings » et « Inventaire » de la carte : 390 avec Digling, 320 sans Digling, PC,
 * joueur sans village, langues ; retour écran et téléphone, caméra conservée. Serveur de TEST seulement (base neuve).
 *
 *   RATE_LIMIT=off DB_FILE=test-193.sqlite PORT=3193 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3193 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-shortcuts-193.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3193';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000;
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF);
  const prepare = async (tag, { village = true, digling = true } = {}) => {
    const USER = `rac193${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    for (const id of ['pierre', 'charbon', 'argile']) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, 40)').run(uid, id);
    if (village) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    }
    if (digling) db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'premiers_pas', 'mousselin', ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(crypto.randomUUID(), crypto.randomUUID(), uid, uid, uid);
    return { USER, uid };
  };
  const a = await prepare('a'), b = await prepare('b', { digling: false }), c = await prepare('c'), d = await prepare('d', { village: false, digling: false });
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
    await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-bub-stock'); await pause(900);
    return { ctx, page, shot: n => page.screenshot({ path: `${SHOTS}/r193-${n}.png` }) };
  };
  const cam = p => p.evaluate(() => { const x = DigVillage._test.cam(); return [x.x, x.y, x.s].join(); });
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.vil-mon-page *')].some(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const bubbles = async (s, name, n) => {
    const l = await s.page.evaluate(() => [...document.querySelectorAll('.vil-bub')].map(x => { const r = x.getBoundingClientRect(), i = x.querySelector('.vil-bub-i'); return { l: x.getAttribute('aria-label'), x: r.left, r: r.right, y: r.top, b: r.bottom, w: r.width, h: r.height, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.vil-bub') === x, dig: x.matches('.vil-bub-diglings') ? !!i.querySelector('img')?.naturalWidth : true }; }));
    const over = l.some((p, i) => l.some((q, j) => j > i && p.x < q.r && q.x < p.r && p.y < q.b && q.y < p.b));
    check(`${name} : ${n} bulles nommées, sans recouvrement, dans l'écran, touchables, ≥ 44 px`, l.length === n && !over && l.every(x => x.l && x.top && x.dig && x.w >= 44 && x.h === x.w && x.x >= 0), JSON.stringify(l.map(x => [x.l, Math.round(x.x), Math.round(x.y), x.w])));
    const row = l.filter(x => x.b > Math.max(...l.map(y => y.b)) - 2), dx = row.slice(1).map((x, i) => x.x - row[i].r);
    check(`${name} : rangée du bas alignée et régulière`, Math.max(...dx) - Math.min(...dx) < 3, dx.map(Math.round).join());
    return row.map(x => x.l);
  };

  { // 390 : avec Digling, retours écran et téléphone, vente, caméra
    const s = await open(a.USER, 390, 844, true), p = s.page;
    const row = await bubbles(s, '390', 6); check('ordre : mine, Diglings, monuments, inventaire, construire', /mine/i.test(row[0]) && row[1] === 'Mes Diglings' && /Monument/.test(row[2]) && row[3] === 'Inventaire' && /Construire/.test(row[4]), row.join(' · ')); await s.shot('carte-390');
    await p.click('.vil-cbtn >> nth=0'); await pause(200); const c0 = await cam(p);
    await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-row'); await pause(400); await s.shot('diglings-390');
    check('390 : liste des Diglings directe, titre, sans débordement', (await p.innerText('.vil-title')) === 'Mes Diglings' && !(await wide(p)));
    await p.click('.crm-row'); await pause(600); await s.shot('fiche-390');
    check('fiche ouverte, expédition accessible', await p.locator('.vil-pg-diglings .cr-card').count() === 1 && await p.locator('.crm-row').count() === 0 && /xpédition/.test(await p.innerText('.vil-pg-diglings')));
    await p.goBack(); await pause(500); check('Retour du téléphone : fiche → liste', await p.locator('.crm-row').count() === 1);
    await p.goBack(); await pause(500); check('Retour du téléphone : liste → carte, caméra conservée', await p.locator('.vil-dock').count() === 1 && await cam(p) === c0);
    await p.click('.vil-bub-stock'); await p.waitForSelector('.vil-pg-stock .inv-row'); await pause(400); await s.shot('inventaire-390');
    check('390 : matériaux directs, stock réel, sans débordement', /40/.test(await p.innerText('.vil-pg-stock')) && await p.locator('.vil-pg-stock .inv-row').count() === 3 && !(await wide(p)) && await p.evaluate(() => DigBack._pos()) === 2);
    await p.evaluate(() => { window.__h = document.querySelector('.vil-pg-stock'); }); await pause(2500); check('page stable (jamais reconstruite)', await p.evaluate(() => document.contains(window.__h)));
    db.prepare("UPDATE inventory_stock SET qty = 7 WHERE user_id = ? AND item = 'pierre'").run(a.uid);
    let reread = null; p.on('response', async x => { if (/\/api\/village$/.test(x.url())) reread = (await x.json().catch(() => null))?.have?.materials?.pierre; });
    await p.click('.vil-scr-back'); await pause(700); check('stocks du village relus au retour', reread === 7, String(reread)); check('Retour écran : carte, caméra conservée, historique aligné', await p.locator('.vil-dock').count() === 1 && await cam(p) === c0 && await p.evaluate(() => DigBack._pos()) === 1);
    await p.click('.vil-bub-build'); await pause(300); check('marteau inchangé', await p.locator('.vil-cat').count() === 1); await p.goBack(); await pause(300);
    // Navigation enfant : inventaire → bâtiment, puis carte
    await p.click('.vil-bub-stock'); await p.waitForSelector('.vil-pg-stock .inv-row'); await p.evaluate(() => DigVillage.goTo('maison')); await p.waitForSelector('.vil-bscreen'); await p.goBack(); await pause(500); check('écran ouvert depuis une page → carte', await p.locator('.vil-dock').count() === 1);
    await p.click('.vil-bub-mine'); await pause(400); check('pioche → mine', await p.evaluate(() => isViewActive('dig')));
    // Collection : même liste, intacte après le passage au village
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('inventory'); }); await p.waitForSelector('#inventory-panel .inv-row'); check('Collection → Inventaire intact', true); await s.ctx.close();
  }
  { // 320 : sans Digling
    const s = await open(b.USER, 320, 640, true), p = s.page; await bubbles(s, '320', 6); await s.shot('carte-320');
    await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-empty'); await pause(300); await s.shot('vide-320'); check('320 sans Digling : état vide explicite', /œuf/i.test(await p.innerText('.crm-empty')) && !(await wide(p)), await p.innerText('.crm-empty'));
    await p.click('.vil-scr-back'); await p.click('.vil-bub-stock'); await p.waitForSelector('.inv-row'); await pause(300); await s.shot('inventaire-320'); check('320 : inventaire sans débordement', !(await wide(p)));
    await p.click('.vil-scr-back'); await pause(500);
    const at = await p.evaluate(() => { const c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(); return { x: r.left + (14 * 32 - c.x) * c.s + r.width / 2, y: r.top + (14 * 32 - c.y) * c.s + r.height / 2 }; });
    await p.mouse.move(at.x, at.y); await p.mouse.down(); await pause(1400); await p.mouse.up(); await pause(300);
    check('déplacement d\'un bâtiment : bulles masquées, puis de retour', await p.evaluate(() => DigVillage._test.mode()) === 'move' && await p.locator('.vil-bub').count() === 0); await p.goBack(); await pause(300); check('annulation : bulles de retour', await p.locator('.vil-bub').count() === 6);
    await s.ctx.close();
  }
  { const s = await open(c.USER, 1280, 900, false), p = s.page; await bubbles(s, 'PC', 6); await s.shot('carte-pc'); check('PC : infobulles', await p.getAttribute('.vil-bub-diglings', 'title') === 'Mes Diglings' && await p.getAttribute('.vil-bub-stock', 'title') === 'Inventaire');
    await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-row'); await pause(300); await s.shot('diglings-pc'); await p.keyboard.press('Enter'); await pause(400); check('PC : clavier, retour et focus sur la bulle', await p.evaluate(() => document.activeElement?.matches('.vil-bub-diglings')));
    await p.click('.vil-bub-stock'); await p.waitForSelector('.inv-row'); await pause(300); await s.shot('inventaire-pc'); await s.ctx.close(); }
  { const s = await open(d.USER, 390, 844, true), p = s.page; await bubbles(s, 'sans village', 3); await s.shot('sans-village-390');
    await p.click('.vil-bub-stock'); await p.waitForSelector('.inv-row'); await p.goBack(); await pause(400); await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-empty'); await p.goBack(); await pause(400); check('sans village : deux pages et retour', await p.locator('.vil-acq-art').count() === 1); await s.ctx.close(); }
  for (const [l, x, y] of [['en', 'My Diglings', 'Inventory'], ['nl', 'Mijn Diglings', 'Inventaris'], ['es', 'Mis Diglings', 'Inventario']]) { const s = await open(c.USER, 320, 640, true, l); check(`${l} : noms traduits`, await s.page.getAttribute('.vil-bub-diglings', 'aria-label') === x && await s.page.getAttribute('.vil-bub-stock', 'aria-label') === y); await s.ctx.close(); }
  await browser.close(); db.close();
})().catch(e => { results.push(`FAIL exception : ${e.message.slice(0, 600)}`); }).finally(() => {
  console.log(results.join('\n')); console.log(`Erreurs JS : ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(' | ')}` : ''}`);
  process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
});
