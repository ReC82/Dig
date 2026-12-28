/**
 * Parcours Chromium réel #203 — vraie Fonderie. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 * Quatre comptes en parallèle : 390 droit gratuit, pose, fonte unitaire, stock plein, amélioration · 320 village plein · PC sans Forge · 320 en/nl/es.
 *   RATE_LIMIT=off DB_FILE=test-203.sqlite PORT=3203 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3203 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/foundry-203.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3203';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000, results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const prepare = async (tag, parcels, buildings = []) => {
    const USER = `gieterij${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    if (parcels) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      parcels.forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      for (const [t, x, y, w] of [['maison', 12, 12, 4], ...buildings]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, 1)").run(uid, t, x, y, w, w);
      for (const [k, q] of [['minerai_fer', 60], ['charbon', 60], ['pierre', 40], ['granite', 40]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    }
    return { USER, uid };
  };
  const F = [['forge', 16, 12, 3]], P3 = [[3, 3], [4, 3], [3, 4]];
  const A = { a: await prepare('a', P3, F), b: await prepare('b', [[3, 3], [4, 3]], F), c: await prepare('c', P3), d: await prepare('d', P3, [...F, ['fonderie', 12, 16, 2]]) };
  /** Le temps passe : toutes les heures du lot et du chantier reculent d'autant. */
  const later = (uid, min) => {
    const ms = min * 60000;
    db.prepare('UPDATE village_smelts SET started_ms = started_ms - ?, ready_ms = ready_ms - ?, unit_start_ms = unit_start_ms - ?, paused_ms = paused_ms - ?, stop_ms = stop_ms - ? WHERE user_id = ? AND collected_ms IS NULL').run(ms, ms, ms, ms, ms, uid);
    db.prepare('UPDATE village_buildings SET work_started_ms = work_started_ms - ?, work_ends_ms = work_ends_ms - ? WHERE user_id = ? AND work_ends_ms IS NOT NULL').run(ms, ms, uid);
  };
  const money = uid => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coins;
  const inv = (uid, item) => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async () => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(700);
    };
    const coins = async v => { await village(); await page.evaluate(async x => { GameState.coins = x; Save.save(); await _syncToCloud(); }, v); };
    const go = async type => { await village(); await page.evaluate(t => DigVillage.goTo(t), type); await page.waitForSelector('.vil-bscreen, .vil-cat-detail'); await pause(400); };
    const txt = () => page.innerText('#view-village');
    return { ctx, page, village, coins, go, txt, shot: n => page.screenshot({ path: `${SHOTS}/r203-${n}.png` }) };
  };
  /** Aucun débordement horizontal ni texte coupé, boutons d'au moins 44 px ; `main` : action visible sans défiler. */
  const fits = async (s, name, main) => { const r = await s.page.evaluate(sel => {
    const box = document.querySelector('.vil-bscreen') || document.querySelector('#view-village');
    if (box.scrollWidth > box.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) return 'déborde';
    const low = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length && b.offsetHeight < 40).map(b => b.textContent); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, b, h2')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    const m = sel && document.querySelector(sel); return !sel || (m && m.getBoundingClientRect().bottom <= innerHeight) || `action sous l'écran : ${m ? Math.round(m.getBoundingClientRect().bottom) : 'absente'}`;
  }, main); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true), u = A.a.uid, p = s.page, yes = async () => { await pause(450); await p.click('.vil-modal-yes'); await pause(800); }; await s.coins(50000); await s.go('forge');
      check('Forge : pose gratuite proposée', await p.locator('.vil-fo-place').count() === 1); await fits(s, '390 Forge'); await s.shot('forge-390');
      await p.click('.vil-fg-smelt'); await pause(300); check('fonte toujours accessible dans la Forge', await p.locator('.vil-smelt-act').count() === 1); await fits(s, '390 fonte Forge', '.vil-smelt-act'); await s.shot('fonte-forge-390');
      await p.click('.vil-smelt-act'); await yes(); check('lot lancé à la Forge', /Prochain lingot/.test(await s.txt()));
      await p.click('.vil-fo-place'); await pause(400); check('fiche : offerte, aucun coût', /Offerte avec ta Forge/.test(await s.txt()) && await p.locator('.vil-cat-cost').count() === 0); await s.shot('fiche-390');
      await p.click('.vil-cat-go'); await pause(400); await s.shot('pose-390'); await p.click('.vil-place-go .vil-btn:not(.vil-btn-primary)'); await pause(300);
      check('pose annulée : rien de construit, droit intact', /Offerte/.test(await s.txt()) && !db.prepare("SELECT 1 FROM village_buildings WHERE user_id = ? AND type = 'fonderie'").get(u));
      await p.click('.vil-cat-go'); await pause(300); await p.locator('.vil-place-go .vil-btn-primary').dblclick(); await pause(900); await s.shot('carte-390');
      check('une seule Fonderie, pièces intactes', db.prepare("SELECT COUNT(*) n FROM village_buildings WHERE user_id = ? AND type = 'fonderie'").get(u).n === 1 && money(u) >= 50000);
      await s.go('fonderie'); check('même lot dans la Fonderie', /Prochain lingot[\s\S]*Lot : 0 \/ 1/.test(await s.txt())); await fits(s, '390 fonte en cours');
      later(u, 15); await s.go('fonderie'); await p.click('.vil-smelt-take'); await pause(900); check('récupéré ×1', inv(u, 'lingot_fer') === 1 && /Inventaire : 1/.test(await s.txt())); await s.shot('gain-390');
      for (let i = 0; i < 6; i++) await p.click('.vil-alch-step >> nth=1'); await s.shot('choix-390'); await p.click('.vil-alch-go'); await pause(300); await s.shot('confirme-390'); await yes();
      later(u, 31); await s.go('fonderie'); check('2 prêts pendant la production', /Stock prêt : 2 \/ 5[\s\S]*Récupérer ×2[\s\S]*Prochain lingot[\s\S]*Lot : 2 \/ 7/.test(await s.txt())); await fits(s, '390 production', '.vil-smelt-take'); await s.shot('production-390');
      later(u, 600); await s.go('fonderie'); check('stock plein, en pause', /Stock prêt : 5 \/ 5[\s\S]*Stock plein[\s\S]*Lot : 5 \/ 7/.test(await s.txt())); await s.shot('plein-390');
      await p.click('.vil-smelt-take'); await pause(900); check('récupéré ×5, la fonte repart', inv(u, 'lingot_fer') === 6 && /Prochain lingot/.test(await s.txt()));
      const up = p.locator('.vil-up-go'); await up.scrollIntoViewIfNeeded(); check('amélioration : effet et coût avant achat', /8 lingots en stock, 15 min par lingot/.test(await s.txt())); await s.shot('niveau-390'); await up.click(); await pause(300); await p.click('.vil-confirm .vil-btn-primary'); await pause(900);
      later(u, 30); await s.go('fonderie'); check('niveau 2 : stock 8', /\/ 8/.test(await s.txt()));
      await p.click('.vil-scr-back'); await pause(300); await s.go('forge'); check('Forge : raccourci, plus de pose proposée', await p.locator('.vil-fo-place').count() === 0); await p.click('.vil-fg-smelt'); await pause(400); check('raccourci vers la Fonderie', /Fonderie/.test(await p.innerText('.vil-title-scr')));
      await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true); await s.go('forge'); await fits(s, '320 Forge'); await s.page.click('.vil-fg-smelt'); await pause(300); await fits(s, '320 fonte Forge'); await s.shot('fonte-forge-320');
      await s.page.click('.vil-fo-place'); await pause(400); check('village plein : droit gardé, manque de place dit', /Offerte[\s\S]*/.test(await s.txt()) && await s.page.locator('.vil-cat-tip').count() === 1 && await s.page.locator('.vil-cat-go').isDisabled()); await fits(s, '320 fiche'); await s.shot('plein-320');
      await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.coins(10000); await s.go('fonderie'); check('sans Forge : prix affiché', /3\s?000/.test(await s.txt()) && await s.page.locator('.vil-fo-free').count() === 0); await s.shot('prix-pc');
      await s.page.click('.vil-cat-go'); await pause(300); await s.page.click('.vil-place-go .vil-btn-primary'); await pause(900); check('payée', Math.round(money(A.c.uid)) === 7000);
      await s.go('fonderie'); await fits(s, 'PC fonderie'); await s.shot('fonderie-pc'); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true), t = Date.now();
      db.prepare("INSERT INTO village_smelts (scope, user_id, recipe, output, qty, cost, version, started_ms, ready_ms) VALUES ('real', ?, 'lingot_fer', 'lingot_fer', 10, '{}', 0, ?, ?)").run(A.d.uid, t - 95 * 60000, t + 55 * 60000);
      for (const l of ['fr', 'en', 'nl', 'es']) { await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.go('fonderie'); await fits(s, `320 ${l}`, '.vil-smelt-take'); await s.shot(`fonderie-${l}-320`); }
      check('lot antérieur au-dessus de 5', /6 \/ 5/.test(await s.txt())); await s.page.locator('.vil-up-sec').scrollIntoViewIfNeeded(); await s.shot('niveau-es-320');
      await s.ctx.close();
    },
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n')[0]))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
