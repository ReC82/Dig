/**
 * Parcours Chromium réel #258 — village plein au niveau 2 (13 parcelles) : raison affichée, maison 2 → 3 (terrain 13 → 17), trois chantiers au-delà de l'ancienne
 * limite, puis carte complète au niveau 10. Serveur de TEST seulement. 390 fr · 320 en, nl, es · PC fr.
 *
 *   RATE_LIMIT=off DB_FILE=test-258.sqlite PORT=3158 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3158 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-house-258.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3158';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000;
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const near = Array.from({ length: 49 }, (_, i) => [i % 7, Math.floor(i / 7)]).sort((a, b) => Math.abs(a[0] - 3) + Math.abs(a[1] - 3) - Math.abs(b[0] - 3) - Math.abs(b[1] - 3));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const prepare = async (tag, level, parcels) => {
    const USER = `h258${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    near.slice(0, parcels).forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, w, l] of [['maison', 12, 12, 4, level], ['forge', 16, 12, 3, 1], ['artisanat', 8, 12, 2, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, w, l);
    for (const [k, q] of Object.entries({ pierre: 200, gres: 400, granite: 90, planche_bois: 60, lingot_fer: 40 })) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    return { USER, uid };
  };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, lang) => {
    const touch = w < 600, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /village|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async () => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(900);
    };
    const tapTile = async (tx, ty) => {
      await page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); });
      await page.click('.vil-cbtn >> nth=3'); await pause(200);   // tout le terrain
      const p = await page.evaluate(([x, y]) => { const c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(); return { x: r.left + (x * 32 - c.x) * c.s + r.width / 2, y: r.top + (y * 32 - c.y) * c.s + r.height / 2 }; }, [tx, ty]);
      if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
      await pause(350);
    };
    const coins = () => page.evaluate(async () => { GameState.coinsCents = 1_900_000_000; GameState.relicFragments = 27; renderStats(); Save.save(); await _syncToCloud(); });
    return { page, village, tapTile, coins, shot: n => page.screenshot({ path: `${SHOTS}/v258-${n}.png` }) };
  };
  const fits = async (s, name, sel) => { const r = await s.page.evaluate(q => {
    const box = document.querySelector(q); if (!box) return 'absent';
    if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) return 'déborde';
    if (/undefined|NaN|\b(pw_|land_)\w+|planche_bois|lingot_fer/.test(box.innerText)) return 'texte brut';
    return true; }, sel); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const full = async (tag, w, h, lang, all) => {
    const A = await prepare(tag, 2, 13), s = await open(A.USER, w, h, lang), p = s.page;
    await s.village(); await s.coins(); await s.village();
    await s.tapTile(6, 2); let t = await p.innerText('.vil-sheet');   // (1,0) : distance 5, première rangée de forêt (#284 : plus loin, la brume ne se touche pas)
    check(`${tag} forêt voisine : maison niveau 8`, /\b8\b/.test(t), t.replace(/\n+/g, ' | ').slice(0, 160));
    await s.tapTile(18, 6); await s.shot(`${tag}-1-plein`);   // (4,1) voisine, distance 3
    t = await p.innerText('.vil-sheet'); check(`${tag} parcelle voisine : maison niveau 3`, /\b3\b/.test(t), t.replace(/\n+/g, ' | ').slice(0, 160));
    await fits(s, `${tag} parcelle bloquée`, '.vil-sheet');
    await p.click('.vil-parcel-house'); await p.waitForSelector('.vil-up-sec'); await pause(300);
    t = await p.innerText('.vil-bscreen');
    check(`${tag} maison : terrain 13 → 17 et chantiers 2 → 3`, /13\s→\s17/.test(t) && /2\s→\s3/.test(t) && /13[^\n]*13/.test(t), t.replace(/\n+/g, ' | ').slice(0, 420));
    await fits(s, `${tag} maison`, '.vil-bscreen'); await p.locator('.vil-up-sec').scrollIntoViewIfNeeded(); await s.shot(`${tag}-2-maison`);
    if (!all) return;
    await p.click('.vil-up-go'); await pause(200); await p.click('.vil-confirm .vil-btn-primary, .vil-confirm-yes'); await p.waitForSelector('.vil-up-sec .vil-works, .vil-up-sec [role=status]', { timeout: 8000 });
    const b = db.prepare("SELECT work_target, work_ends_ms - work_started_ms d FROM village_buildings WHERE user_id = ? AND type = 'maison'").get(A.uid);
    check(`${tag} chantier de la maison : niveau 3, 4 h`, b.work_target === 3 && b.d === 4 * 3.6e6, JSON.stringify(b));
    db.prepare("UPDATE village_buildings SET work_ends_ms = ? WHERE user_id = ? AND type = 'maison'").run(Date.now() - 1000, A.uid);
    await s.village();
    for (const [i, [x, y]] of [[18, 6], [10, 6], [22, 10]].entries()) {   // (4,1), (2,1), (5,2)
      await s.tapTile(x, y);
      if (!i) { await s.shot(`${tag}-3-aménager`); await fits(s, `${tag} nouvelle parcelle`, '.vil-sheet'); }
      await p.click('.vil-parcel-go'); await pause(200); await p.click('.vil-confirm .vil-btn-primary, .vil-confirm-yes'); await pause(900);
    }
    const sites = db.prepare('SELECT px, py, rank, ends_ms - started_ms d FROM village_parcel_sites WHERE user_id = ? ORDER BY rank').all(A.uid);
    check(`${tag} trois chantiers au-delà de 13 parcelles`, sites.map(w => `${w.rank}:${w.d / 3.6e6}`).join() === '13:12,14:12,15:12', JSON.stringify(sites));
    await s.tapTile(6, 10); t = await p.innerText('.vil-sheet');
    check(`${tag} 4e refusé, places prises`, /3\/3/.test(t) && !(await p.$('.vil-parcel-go')) && /13[^\n]*17[^\n]*\+3/.test(t), t.replace(/\n+/g, ' | ').slice(0, 260));
    await s.shot(`${tag}-4-chantiers`);
    db.prepare('UPDATE village_parcel_works SET ends_ms = started_ms + 1 WHERE user_id = ?').run(A.uid); db.prepare('UPDATE village_parcel_works_more SET ends_ms = started_ms + 1 WHERE user_id = ?').run(A.uid);
    await s.village(); await s.shot(`${tag}-5-seize`);
    check(`${tag} 16 parcelles acquises`, db.prepare('SELECT COUNT(*) n FROM village_parcels WHERE user_id = ?').get(A.uid).n === 16);
  };
  await full('tel', 390, 844, 'fr', true);
  await full('pc', 1280, 900, 'fr', true);
  for (const l of ['en', 'nl', 'es']) await full(l, 320, 640, l, false);
  const Z = await prepare('max', 10, 49), s = await open(Z.USER, 390, 844, 'fr');
  await s.village(); await s.tapTile(2, 2); await s.shot('max-1-carte'); await fits(s, 'carte de 49 parcelles', '.vil-sheet');
  const ms = await s.page.evaluate(() => DigVillage._test.paintMs?.() ?? null);
  check('49 parcelles : dessin rapide', ms == null || ms < 50, String(ms));
  await browser.close();
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 5).join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
