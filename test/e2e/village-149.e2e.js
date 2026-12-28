/**
 * Parcours Chromium réels du ticket #149 (PC 1280×900, smartphone 390×844), serveur de TEST seulement.
 *  - AVANT (villageAssets.js bloqué = rendu vectoriel de secours, identique à l'ancien) / APRÈS (textures + maison IA) ;
 *  - sol texturé réellement chargé (WebP), maison image dans son emprise 4×4, parcelles achetables/verrouillées distinctes ;
 *  - zoom (boutons), déplacement (glisser), sélection d'une parcelle (grille visible), placement d'un bâtiment (grille,
 *    aperçu vert) puis annulation ; temps de dessin ; aucune erreur JavaScript ; données du village inchangées par l'affichage.
 *
 *   NODE_ENV=test DB_FILE=test-149.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-149.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const STOCK = { pierre: 2000, gres: 2000, charbon: 2000, granite: 2000, minerai_fer: 2000, terre_meuble: 200, argile: 200, quartz: 100 };

/** Statistiques de pixels du canevas dans un rectangle (coordonnées CSS). */
const canvasStats = (page, x, y, w, h) => page.evaluate(([x, y, w, h]) => {
  const c = document.querySelector('.vil-canvas'); const d = Math.min(2, devicePixelRatio || 1);
  const im = c.getContext('2d').getImageData(Math.round(x * d), Math.round(y * d), Math.round(w * d), Math.round(h * d)).data;
  let n = 0, r = 0, g = 0, b = 0; const lum = [];
  for (let i = 0; i < im.length; i += 4) { r += im[i]; g += im[i + 1]; b += im[i + 2]; lum.push(0.3 * im[i] + 0.59 * im[i + 1] + 0.11 * im[i + 2]); n++; }
  const m = lum.reduce((s, v) => s + v, 0) / n, sd = Math.sqrt(lum.reduce((s, v) => s + (v - m) ** 2, 0) / n);
  return { r: r / n, g: g / n, b: b / n, lum: m, sd };
}, [x, y, w, h]);

/** Position écran (CSS) du centre d'une case monde. */
const tileToScreen = (page, tx, ty) => page.evaluate(([tx, ty]) => {
  const cam = DigVillage._test.cam(); const c = document.querySelector('.vil-canvas').getBoundingClientRect();
  return { x: (tx * 32 - cam.x) * cam.s + c.width / 2, y: (ty * 32 - cam.y) * cam.s + c.height / 2, s: cam.s, left: c.left, top: c.top };
}, [tx, ty]);

(async () => {
  for (const key of ['inventory', 'village']) {   // base de test neuve : les deux drapeaux du village (#132, #136)
    const r0 = await fetch(`${BASE}/api/admin/previews/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` },
      body: JSON.stringify({ mode: 'public', go: 'GO', note: 'e2e #149' }) });
    if (!r0.ok) throw new Error(`drapeau ${key} : ${r0.status}`);
  }
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = tag !== 'pc';
    const user = `vil149${tag}${Date.now() % 100000}`;
    let snapshot = null;
    for (const phase of ['avant', 'apres']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 2 });
      await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
      if (phase === 'avant') await ctx.route('**/js/villageAssets.js*', r => r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push('pageerror ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
      await page.goto(BASE + '/');
      if (phase === 'avant') {
        const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
        check(tag, 'inscription', reg === 200, String(reg));
        await page.goto(BASE + '/');
      } else {
        await page.evaluate(async u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
        await page.goto(BASE + '/');
      }
      await page.waitForSelector('#block-name:not(:empty)');
      await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
      await pause(800);
      if (phase === 'avant') {
        await page.evaluate(async () => { GameState.coinsCents = 50_000_000; renderStats(); Save.save(); await _syncToCloud(); });
        const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
        const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
        for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
        const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
        const steps = [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }]];
        for (const [p, b] of steps) {
          const r = await page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code, status: r && r.status }; }, [p, { ...b, requestId: rid() }]);
          check(tag, `préparation ${p}`, r.ok, JSON.stringify(r));
        }
      }
      const before = await page.evaluate(async () => (await (await fetch('/api/village')).json()));
      await page.evaluate(() => switchView('village'));
      await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
      await pause(phase === 'apres' ? 1800 : 800);
      if (phase === 'apres') {
        const loaded = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => /assets\/village\/v1\/.*\.webp/.test(e.name)).map(e => e.name.split('/').pop().split('?')[0]));
        check(tag, 'textures et maison chargées (WebP)', loaded.some(n => n.startsWith('terrain-grass')) && loaded.some(n => n.startsWith('house-1')), loaded.join(','));
        const bytes = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => /assets\/village\//.test(e.name)).reduce((s, e) => s + (e.encodedBodySize || 0), 0));
        check(tag, 'poids des visuels chargés < 400 Ko', bytes < 400_000, `${Math.round(bytes / 1024)} Ko`);
      }
      await page.screenshot({ path: `${SHOTS}/village149-${tag}-${phase}-vue.png` });
      // sol : texturé (écart-type de luminance) après, aplat damier avant ; maison : toit terre cuite après
      const own = await tileToScreen(page, 17, 14);     // case libre de la 2ᵉ parcelle (4,3)
      const grass = await canvasStats(page, own.x - 10, own.y - 10, 20, 20);
      const house = await tileToScreen(page, 14, 13.2);
      const roof = await canvasStats(page, house.x - 6, house.y - 6, 12, 12);
      const lock = await tileToScreen(page, 10.5, 10.5);  // parcelle verrouillée (2,2) (dans la marge visible)
      const locked = await canvasStats(page, lock.x - 4, lock.y - 4, 8, 8);
      const buyP = await tileToScreen(page, 13.5, 10.8);  // parcelle achetable (3,2), hors du ➕ central
      const buyable = await canvasStats(page, buyP.x - 4, buyP.y - 4, 8, 8);
      const one = await tileToScreen(page, 17.5, 14.5);   // intérieur d'une seule case (secours : aplat)
      const flat = await canvasStats(page, one.x - 3, one.y - 3, 6, 6);
      if (phase === 'apres') {
        check(tag, 'sol acquis texturé (pas un aplat)', grass.sd > 6 && grass.g > grass.r && grass.g > grass.b, JSON.stringify(grass));
        check(tag, 'maison : image (toit terre cuite) dans son emprise', roof.r > roof.g + 25, JSON.stringify(roof));
        check(tag, 'verrouillé nettement plus sombre que acquis', locked.lum > 5 && locked.lum < grass.lum * 0.5, `${locked.lum.toFixed(0)} vs ${grass.lum.toFixed(0)}`);
        check(tag, 'achetable entre les deux', buyable.lum > locked.lum && buyable.lum < grass.lum, `${buyable.lum.toFixed(0)}`);
      } else {
        check(tag, 'secours sans visuels : sol vectoriel (aplat par case)', flat.sd < 1.5, JSON.stringify(flat));
      }
      // zoom ×3 (boutons) puis glisser
      const cam0 = await page.evaluate(() => DigVillage._test.cam());
      for (let i = 0; i < 3; i++) { await page.click('.vil-cbtn >> nth=0'); await pause(120); }
      const cam1 = await page.evaluate(() => DigVillage._test.cam());
      check(tag, 'zoom avant (borné à ×4)', cam1.s > cam0.s * 1.4 || cam1.s === 4, `${cam0.s.toFixed(2)} → ${cam1.s.toFixed(2)}`);
      await pause(400);
      await page.screenshot({ path: `${SHOTS}/village149-${tag}-${phase}-zoom.png` });
      const cb = await page.$eval('.vil-canvas', c => { const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
      if (mobile) {
        const cdp = await ctx.newCDPSession(page);
        const pt = (x, y) => [{ x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(cb.x, cb.y) });
        for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(cb.x - i * 10, cb.y - i * 6) }); await pause(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(cb.x, cb.y); await page.mouse.down();
        for (let i = 1; i <= 8; i++) { await page.mouse.move(cb.x - i * 10, cb.y - i * 6); await pause(16); }
        await page.mouse.up();
      }
      await pause(200);
      const cam2 = await page.evaluate(() => DigVillage._test.cam());
      check(tag, 'glisser déplace la vue', Math.abs(cam2.x - cam1.x) > 5 && Math.abs(cam2.y - cam1.y) > 3, `${cam1.x.toFixed(0)},${cam1.y.toFixed(0)} → ${cam2.x.toFixed(0)},${cam2.y.toFixed(0)}`);
      check(tag, 'glisser ne sélectionne rien', !(await page.evaluate(() => DigVillage._test.sel())));
      const pm = await page.evaluate(() => DigVillage._test.paintMs());
      check(tag, 'temps de dessin < 16 ms', pm < 16, `${pm.toFixed(1)} ms`);
      // sélection d'une parcelle achetable : fiche + grille visible
      await page.click('.vil-cbtn >> nth=2'); await pause(300);   // recentrer
      const sp = await tileToScreen(page, 14, 10);
      if (mobile) await page.touchscreen.tap(sp.left + sp.x, sp.top + sp.y); else await page.mouse.click(sp.left + sp.x, sp.top + sp.y);
      await pause(400);
      const sel = await page.evaluate(() => DigVillage._test.sel());
      check(tag, 'tape une parcelle achetable → sélection', sel && sel.kind === 'parcel' && sel.px === 3 && sel.py === 2, JSON.stringify(sel));
      await page.screenshot({ path: `${SHOTS}/village149-${tag}-${phase}-selection.png` });
      await page.click('.vil-sheet .vil-x'); await pause(300);
      // placement : Entrepôt (grille marquée, aperçu vert/rouge) puis annulation
      await page.evaluate(() => { const b = document.querySelector('.vil-bub-build'); b && b.click(); });
      await pause(300);
      await page.evaluate(() => { const li = [...document.querySelectorAll('.vil-cat-item')].find(x => /Entrepôt/.test(x.textContent)); const r = li && li.querySelector('.vil-cat-row'); r && r.click(); const b = document.querySelector('.vil-cat-go'); b && b.click(); });
      await pause(400);
      const mode = await page.evaluate(() => DigVillage._test.mode());
      check(tag, 'placement Entrepôt ouvert', mode === 'place', mode);
      await page.screenshot({ path: `${SHOTS}/village149-${tag}-${phase}-placement.png` });
      await page.evaluate(() => { const b = [...document.querySelectorAll('#view-village button')].find(x => /^Annuler$/.test(x.textContent.trim())); b && b.click(); });
      await pause(300);
      check(tag, 'annulation : retour en vue', (await page.evaluate(() => DigVillage._test.mode())) === 'view');
      const after = await page.evaluate(async () => (await (await fetch('/api/village')).json()));
      const pick = v => JSON.stringify({ rev: v.rev, parcels: v.parcels, buildings: (v.buildings || []).map(b => [b.id, b.type, b.x, b.y, b.w, b.h, b.level]) });
      check(tag, 'affichage sans effet sur les données du village', pick(before) === pick(after));
      if (phase === 'avant') snapshot = pick(after); else check(tag, 'données identiques avant/après visuels', snapshot === pick(after));
      const ovf = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      check(tag, 'aucun débordement horizontal', !ovf);
      check(tag, `aucune erreur JavaScript (${phase})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
