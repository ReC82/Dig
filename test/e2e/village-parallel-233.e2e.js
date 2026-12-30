/**
 * Parcours Chromium réel #233 — plusieurs extensions en même temps : chantier de 6 h déjà en cours, deuxième lancé, deux temps sur la carte, fin de l'un
 * sans l'autre, puis l'essai rapide. Serveur de TEST seulement. 390 fr (réel + essai) · 320 (en, nl, es) · PC.
 *
 *   RATE_LIMIT=off DB_FILE=test-233.sqlite PORT=3199 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3199 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-parallel-233.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3199';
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
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const H = 3.6e6, PLOTS = [[3, 3], [4, 3], [2, 3], [3, 4], [3, 2], [5, 3]];
  const prepare = async (tag, elapsed) => {
    const USER = `par233${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id, now = Date.now(), t0 = now - elapsed;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    PLOTS.forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, w, l] of [['maison', 12, 12, 4, 2], ['forge', 16, 12, 3, 1], ['artisanat', 8, 12, 2, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, w, l);
    for (const [k, q] of Object.entries({ pierre: 90, planche_bois: 9, lingot_fer: 5 })) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    db.prepare("INSERT INTO village_parcel_works (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 1, 3, 6, ?, ?, ?)").run(uid, t0, t0 + 6 * H, `ancien${uid}abcdef`);
    return { USER, uid, end: t0 + 6 * H };
  };
  const works = uid => db.prepare('SELECT px, py, rank, started_ms, ends_ms FROM village_parcel_sites WHERE user_id = ? ORDER BY rank').all(uid);
  const qty = uid => Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ?').all(uid).map(r => [r.item, r.qty]));
  const A = { a: await prepare('a', 2.3 * H), b: await prepare('b', 1 * H), c: await prepare('c', 1 * H) };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /quick-trial|village|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async () => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(900);
    };
    const parcel = async (px, py) => {
      await page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); });
      await page.click('.vil-cbtn >> nth=3'); await pause(150);
      const p = await page.evaluate(([tx, ty]) => { const c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(); return { x: r.left + (tx * 32 - c.x) * c.s + r.width / 2, y: r.top + (ty * 32 - c.y) * c.s + r.height / 2 }; }, [px * 4 + 2, py * 4 + 2]);
      if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
      await pause(300); return page.innerText('.vil-sheet');
    };
    const coins = () => page.evaluate(async () => { GameState.coinsCents = 900_000_000; GameState.relicFragments = 20; renderStats(); Save.save(); await _syncToCloud(); });
    return { ctx, page, village, parcel, coins, shot: n => page.screenshot({ path: `${SHOTS}/v233-${n}.png` }) };
  };
  const fits = async (s, name, sel) => { const r = await s.page.evaluate(q => {
    const box = document.querySelector(q), go = box.querySelector('.vil-parcel-go, [data-k="main"]');
    if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) return 'déborde';
    const low = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length && b.offsetHeight < 40).map(b => b.className); if (low.length) return `petit : ${low}`;
    const cut = [...box.querySelectorAll('button, p, b, span')].filter(e => e.clientWidth && !e.closest('.sr-only') && getComputedStyle(e).position !== 'absolute' && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent); if (cut.length) return `coupé : ${cut}`;
    if (/undefined|NaN|\b(pw_|l_)\w+|planche_bois|lingot_fer/.test(box.innerText)) return 'texte brut';
    return !go || go.getBoundingClientRect().bottom <= innerHeight + 1 || 'action sous l\'écran';
  }, sel); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const trial = async (s, tag, full) => {
    await openTrial(s.page, 'parcels_trial'); await s.page.waitForSelector('.fyd-land'); await pause(500);
    await fits(s, `${tag} essai départ`, '.fyd-box'); await s.shot(`essai-${tag}`); if (!full) return;
    const t0 = Date.now(), go = '.fyd-box [data-k="main"]';
    await s.page.click(go); await s.page.waitForSelector('.fyd-plot.is-work'); await s.page.locator('.fyd-plot.is-free').nth(3).click(); await s.page.click(go);
    await s.page.waitForFunction(() => document.querySelectorAll('.fyd-plot.is-work').length === 2); await s.page.click(go); await s.page.waitForFunction(() => document.querySelectorAll('.fyd-plot.is-work').length === 3); await pause(700);
    check(`${tag} : trois chantiers, 4e refusée faute de ressources`, await s.page.locator(go).isDisabled()); await fits(s, `${tag} essai en cours`, '.fyd-box'); await s.shot(`essai-cours-${tag}`);
    await s.page.waitForSelector('.fyd-done', { timeout: 60000 }); await pause(500); await fits(s, `${tag} essai fini`, '.fyd-box'); await s.shot(`essai-fini-${tag}`); check(`${tag} : essai de moins de 60 s`, Date.now() - t0 < 60000, `${Math.round((Date.now() - t0) / 1000)} s`);
  };
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true), uid = A.a.uid; await s.village(); await s.coins(); await s.village();
      check('compteur : 1 aménagement en cours', /1 aménagement en cours/.test(await s.page.innerText('.vil-pw-count')));
      let t = await s.parcel(3, 5); check('2e extension proposée au rang 7 : 8 h, 1,2 M', /8 h/.test(t) && /1[\s.,\u202f\u00a0]?2(00[\s.,\u202f\u00a0]?000| ?M)/.test(t) && await s.page.locator('.vil-parcel-go').isEnabled(), t.replace(/\n/g, ' | ')); await fits(s, 'fiche 390', '.vil-sheet'); await s.shot('fiche-390');
      const q0 = qty(uid); await s.page.click('.vil-parcel-go'); await pause(300); await s.shot('confirmation-390'); await s.page.locator('.vil-confirm .vil-btn-primary').dblclick(); await s.page.waitForSelector('[data-pw="3,5"]'); await pause(500);
      let w = works(uid); const q1 = qty(uid); check('deux chantiers, premier inchangé, un seul débit', w.length === 2 && w[0].ends_ms === A.a.end && w[1].rank === 7 && w[1].ends_ms - w[1].started_ms === 8 * H && q0.pierre - q1.pierre === 35 && q0.planche_bois - q1.planche_bois === 4 && q0.lingot_fer - q1.lingot_fer === 2, JSON.stringify(w)); await s.shot('chantier2-390');
      const l2 = await s.page.innerText('.vil-works-txt'), l1 = (await s.parcel(1, 3), await s.page.innerText('.vil-works-txt')); check('deux comptes à rebours distincts', l1 !== l2, `${l1} / ${l2}`);
      check('compteur : 2 aménagements en cours', /2 aménagements en cours/.test(await s.page.innerText('.vil-pw-count')));
      await s.page.evaluate(() => DigVillage.goUp()); await pause(300); await s.shot('carte-390');
      t = await s.parcel(3, 6); check('au-delà d\'une parcelle en travaux : niveau de maison ou voisine en travaux, jamais « un chantier en cours »', /travaux|maison|niveau|amélioration/i.test(t), t.replace(/\n/g, ' | '));
      db.prepare('UPDATE village_parcel_works SET started_ms = ?, ends_ms = ? WHERE user_id = ?').run(Date.now() - 6 * H + 6000, Date.now() + 6000, uid);
      await s.village(); await s.parcel(1, 3); await s.page.waitForFunction(() => !document.querySelector('[data-pw]'), null, { timeout: 20000 }); await pause(300); await s.shot('premier-fini-390');
      w = works(uid); check('le premier se termine en direct, l\'autre continue', w.length === 1 && w[0].rank === 7 && db.prepare('SELECT COUNT(*) n FROM village_parcels WHERE user_id = ?').get(uid).n === 7);
      await s.parcel(3, 5); const before = JSON.stringify([works(uid), qty(uid)]); await trial(s, '390', true); check('essai : chantiers et stock réels identiques', before === JSON.stringify([works(uid), qty(uid)])); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true);
      for (const l of ['en', 'nl', 'es', 'fr']) { await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village(); await s.shot(`carte-${l}-320`); const t = await s.parcel(3, 5); check(`${l} 320 : ressources ou bouton, pas de blocage par le chantier`, await s.page.locator('.vil-parcel-go').count() === 1, t.replace(/\n/g, ' | ')); await fits(s, `${l} 320`, '.vil-sheet'); await s.shot(`fiche-${l}-320`); await trial(s, `${l}-320`, false); }
      await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.village(); await s.coins(); await s.village(); await s.parcel(3, 1); await s.page.click('.vil-parcel-go'); await s.page.click('.vil-confirm .vil-btn-primary'); await s.page.waitForSelector('[data-pw="3,1"]'); await pause(500); await s.shot('pc'); await fits(s, 'PC', '.vil-sheet'); await trial(s, 'pc', false); await s.ctx.close();
    },
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n').slice(0, 3).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.slice(0, 4).join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
