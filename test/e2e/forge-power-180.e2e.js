/**
 * Parcours Chromium réel #180 — essai rapide du +1 dégât de la Forge. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 * Comptes en parallèle : 390 parcours complet pendant un vrai chantier · 320 sans Forge (catalogue) · PC sans village (clavier) · 320 en/nl/es.
 *   RATE_LIMIT=off DB_FILE=test-180.sqlite PORT=3180 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3180 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/forge-power-180.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3180';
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
  const prepare = async (tag, buildings) => {
    const USER = `puis180${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    if (buildings) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      for (const [t, x, y, w] of [['maison', 12, 12, 4], ...buildings]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, 1)").run(uid, t, x, y, w, w);
      db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 12)").run(uid);
    }
    return { USER, uid };
  };
  const real = uid => JSON.stringify(['inventory_stock', 'inventory_ledger', 'village_buildings', 'village_tracks', 'village_ops'].map(t => db.prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(uid)).concat([(({ lastSaveTime, pickaxe: { at, ...pickaxe } = {}, ...d }) => ({ ...d, pickaxe }))(JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid)?.data ?? '{}'))]));   // la sauvegarde automatique ne change que ses horloges
  const A = { a: await prepare('a', [['forge', 16, 12, 3]]), b: await prepare('b', []), c: await prepare('c', null), d: await prepare('d', [['forge', 16, 12, 3]]) };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async sel => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector(sel || '.vil-dock'); await pause(700);
    };
    const forge = async () => { await page.evaluate(() => DigVillage.goTo('forge')); await page.click('[data-track="pierre"]'); await page.locator('.vil-power-go').scrollIntoViewIfNeeded(); };
    const start = async () => { await page.click('.vil-power-go'); await page.waitForSelector('.fyd-block'); await pause(400); };
    const txt = s => page.innerText(s || '.fyd-box'), k = n => page.click(`.fyd-box [data-k="${n}"]`);
    const brk = async n => { for (let i = 0; i < n; i++) await k('block'); return txt('.fyd-got'); };
    return { ctx, page, village, forge, start, txt, k, brk, shot: n => page.screenshot({ path: `${SHOTS}/f180-${n}.png` }) };
  };
  /** Aucun débordement horizontal, boutons d'au moins 44 px, rien de coupé ; `fold` : cette action visible sans défiler. */
  const fits = async (s, name, fold = 'block') => { const r = await s.page.evaluate(f => {
    const box = document.querySelector('.fyd-box'), main = box.querySelector(`[data-k="${f}"]`);
    if (box.scrollWidth > box.clientWidth || document.documentElement.scrollWidth > innerWidth) return 'déborde';
    const low = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length && b.offsetHeight < 43).map(b => b.textContent); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, li, b, span')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    return !main ? `absent : ${f}` : main.getBoundingClientRect().bottom <= innerHeight || `sous l'écran : ${f} ${Math.round(main.getBoundingClientRect().bottom)}`;
  }, fold); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const jobs = {
    a: async () => {
      const now = Date.now(); db.prepare("INSERT INTO village_tracks (scope, user_id, track, level, work_target, work_started_ms, work_ends_ms) VALUES ('real', ?, 'pierre', 0, 1, ?, ?)").run(A.a.uid, now, now + 4 * 3600e3);
      const s = await open(A.a.USER, 390, 844, true); await s.village(); await s.forge(); await pause(1500); const before = real(A.a.uid); await s.shot('forge-390');
      check('vrai chantier affiché à côté de l\'essai', /3 h 59|4 h/.test(await s.txt('.vil-fg-card'))); const t0 = Date.now(); await s.start();
      check('phrase d\'essai à l\'entrée', /Essai gratuit : aucune ressource réelle/.test(await s.txt())); await fits(s, '390 départ', 'main'); await s.shot('depart-390');
      check('avant : 2 dégâts, 6 coups', /Cassé en 6 coups/.test(await s.brk(6)) && /\b2$/.test((await s.txt('.fyd-stock')).trim()));
      await s.page.locator('[data-k="main"]').dblclick(); await s.page.waitForSelector('.fyd-busy'); await s.shot('incantation-390');
      await s.page.waitForFunction(() => /Récupérer/.test(document.querySelector('.fyd-box').innerText)); await s.shot('pierre-390'); await s.k('main'); await s.page.waitForFunction(() => /2\. Forger/.test(document.querySelector('.fyd-box').innerText));
      check('vrais coûts affichés, aucun identifiant brut', !/affinite_/.test(await s.txt()) && /100.000/.test(await s.txt('.fyd-cost')) && /En vrai : 4 h · Ici : 20 s/.test(await s.txt())); await fits(s, '390 forge', 'main'); await s.shot('couts-390');
      await s.k('main'); await s.page.waitForSelector('.fyd-busy'); await pause(3000); await s.shot('travaux-390');
      await s.page.goBack(); await pause(500); check('Retour du téléphone : ferme l\'essai, Forge intacte', await s.page.locator('#forge-power-modal').count() === 0 && await s.page.locator('.vil-fg-card').count() === 1); await s.start();
      check('reprise : travail toujours en cours', await s.page.locator('.fyd-busy').count() === 1); await s.page.waitForSelector('.fyd-done', { timeout: 30000 });
      check('+1 dégât annoncé, 3 par coup', /\+1 dégât sur la Pierre/.test(await s.txt()) && /\b3$/.test((await s.txt('.fyd-stock')).trim())); check('après : 4 coups', /Cassé en 4 coups/.test(await s.brk(4)));
      check('cycle complet en moins de 90 s', Date.now() - t0 < 90000, `${Math.round((Date.now() - t0) / 1000)} s`); await fits(s, '390 fin', 'main'); await s.shot('fin-390');
      const x = JSON.parse(before), y = JSON.parse(real(A.a.uid)), diff = x.map((t, i) => (JSON.stringify(t) === JSON.stringify(y[i]) ? '' : `table ${i} : ${JSON.stringify(t).slice(0, 700)} → ${JSON.stringify(y[i]).slice(0, 700)}`)).filter(Boolean).join(' | '); check('vrai chantier, stock et sauvegarde identiques', !diff, diff); await s.k('main'); await pause(500); check('recommencer : retour à l\'étape 1', /1\. Pierre d'affinité/.test(await s.txt())); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true); await s.village(); await s.page.click('.vil-bub-build'); await s.page.click('[data-tab="craft"]'); await pause(300);
      await s.page.locator('.vil-power-go').scrollIntoViewIfNeeded(); await s.shot('catalogue-320'); await s.start(); await fits(s, '320 départ', 'main'); await s.shot('depart-320'); await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.village('.vil-acq'); await s.shot('terrain-pc'); await s.start(); await fits(s, 'PC', 'main'); await s.shot('pc');
      await s.page.focus('[data-k="block"]'); for (let i = 0; i < 6; i++) await s.page.keyboard.press('Enter'); check('sans village, au clavier : bloc cassé', /6 coups/.test(await s.txt('.fyd-got')));
      await s.page.keyboard.press('Escape'); await pause(200); check('Échap ferme', await s.page.locator('#forge-power-modal').count() === 0); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true);
      for (const l of ['en', 'nl', 'es']) { await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village(); await s.forge(); await s.shot(`forge-${l}-320`); await s.start(); await fits(s, `${l} départ`, 'main'); await s.shot(`depart-${l}-320`); }
      await s.ctx.close();
    },
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n')[0]))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
