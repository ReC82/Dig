/**
 * Parcours Chromium réel #219 — essais rapides de la sacoche, du camp et des cultures. Serveur de TEST seulement (base neuve, décisions appliquées :
 * sans NODE_ENV=test). Comptes en parallèle : 390 trois cycles complets depuis les bâtiments · 320 catalogue et cultures sans bâtiment · PC sans
 * village (clavier) · 320 en/nl/es.
 *   RATE_LIMIT=off DB_FILE=test-219.sqlite PORT=3119 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3119 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/activity-trials-219.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3119';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000, results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const ALL = [['maroquinerie', 16, 12, 2], ['camp_entrainement', 18, 12, 2], ['puits', 16, 14, 1], ['incubateur', 18, 14, 2]];

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const prepare = async (tag, buildings) => {
    const USER = `act219${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    if (buildings) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      for (const [t, x, y, w] of [['maison', 12, 12, 4], ...buildings]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, 1, '2026-12-01 00:00:00')").run(uid, t, x, y, w, w);
      db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 12)").run(uid);
    }
    return { USER, uid };
  };
  const real = uid => JSON.stringify(['inventory_stock', 'inventory_ledger', 'village_buildings', 'village_ops', 'village_crops', 'village_wells', 'leather_crafts', 'leather_gear', 'training_sessions', 'creature_explorations'].map(t => db.prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(uid))
    .concat([(({ lastSaveTime, pickaxe: { at, ...pickaxe } = {}, ...d }) => ({ ...d, pickaxe }))(JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid)?.data ?? '{}'))]));
  const A = { a: await prepare('a', ALL), b: await prepare('b', []), c: await prepare('c', null), d: await prepare('d', ALL) };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /quick-trial|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async sel => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector(sel || '.vil-dock'); await pause(700);
    };
    const start = async k => { const b = page.locator(`.vil-quick-go[data-trial="${k}"]:visible`).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForSelector('.fyd-pic'); await pause(500); };
    const txt = s => page.innerText(s || '.fyd-box');
    const press = async re => { await page.waitForFunction(r => new RegExp(r).test(document.querySelector('.fyd-box [data-k="main"]')?.textContent || ''), re, { timeout: 35000 }); await page.click('.fyd-box [data-k="main"]'); };
    const close = async () => { await page.click('.fyd-box [data-k="close"]'); await pause(200); };
    return { ctx, page, village, start, txt, press, close, shot: n => page.screenshot({ path: `${SHOTS}/a219-${n}.png` }) };
  };
  /** Aucun débordement, boutons d'au moins 44 px, rien de coupé, images chargées, action principale visible sans défiler. */
  const fits = async (s, name, main = true) => { const r = await s.page.evaluate(m => {
    const box = document.querySelector('.fyd-box'), go = box.querySelector('[data-k="main"]');
    if (box.scrollWidth > box.clientWidth || document.documentElement.scrollWidth > innerWidth) return 'déborde';
    const low = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length && b.offsetHeight < 43).map(b => b.textContent); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, li, b, span')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    const bad = [...box.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src); if (bad.length) return `image : ${bad.join()}`;
    if (/\b(sacoche_recolte|graine_|seau_eau|undefined|NaN|BÊTA|TEST)\b/.test(box.innerText)) return `texte brut : ${box.innerText}`;
    return !m || (go && go.getBoundingClientRect().bottom <= innerHeight) || 'action sous l\'écran';
  }, main); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  /** Accès (retour du 29/12) : encart d'essai entièrement visible sans défiler, avant le lancement réel, avec le rappel de durée. */
  const entry = async (s, k, name, launch) => { const r = await s.page.evaluate(([key, sel]) => {
    const g = [...document.querySelectorAll(`.vil-quick-go[data-trial="${key}"]`)].find(b => b.getClientRects().length), box = g && g.closest('.fyd-try'); if (!box) return 'encart absent';
    const x = box.getBoundingClientRect(), go = sel && [...document.querySelectorAll(sel)].find(b => b.getClientRects().length);
    if (box.scrollWidth > box.clientWidth || document.documentElement.scrollWidth > innerWidth) return 'déborde';
    if (g.offsetHeight < 43) return `petit : ${g.offsetHeight}`;
    if (!/vraie durée ne change pas|real duration stays|echte duur blijft|duración real no cambia/.test(box.innerText)) return `texte : ${box.innerText}`;
    if (sel && !go) return `lancement absent : ${sel}`;
    if (go && go.getBoundingClientRect().top < x.bottom) return 'après le lancement réel';
    const hit = document.elementFromPoint(x.left + x.width / 2, x.bottom - 4); return (x.top >= 0 && x.bottom <= innerHeight && box.contains(hit)) || `hors écran : ${Math.round(x.top)}–${Math.round(x.bottom)} / ${innerHeight}`;
  }, [k, launch]); check(`accès ${name}`, r === true, r === true ? '' : String(r)); };
  const LAUNCH = { satchel: '.vil-mq-act', crops: '.vil-well-act', camp: null };
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true); await s.village(); await pause(1200); const before = real(A.a.uid);
      const go = async (type, k) => { await s.page.evaluate(t => DigVillage.goTo(t), type); await pause(500); await entry(s, k, `${k} 390`, LAUNCH[k]); await s.shot(`${k}-entree-390`); const t0 = Date.now(); await s.start(k); check(`${k} : phrase d'essai`, /Essai gratuit : aucune ressource réelle/.test(await s.txt())); await fits(s, `${k} départ`); await s.shot(`${k}-depart-390`); return t0; };
      const end = async (k, t0) => { await s.page.waitForSelector('.fyd-done'); await pause(500); await fits(s, `${k} fin`); await s.shot(`${k}-fin-390`); check(`${k} : cycle en moins de 60 s`, Date.now() - t0 < 60000, `${Math.round((Date.now() - t0) / 1000)} s`); };
      let t = await go('maroquinerie', 'satchel');
      await s.page.locator('.fyd-box [data-k="main"]').dblclick(); await s.page.waitForSelector('.fyd-busy'); await s.shot('satchel-attente-390'); await s.press('Récupérer la sacoche'); await s.press('Mettre'); await s.page.waitForSelector('.fyd-over'); await s.shot('satchel-portee-390'); await s.press('Partir');
      await s.page.waitForSelector('.fyd-busy'); await s.page.goBack(); await pause(400); check('Retour du téléphone : ferme l\'essai, bâtiment intact', await s.page.locator('#trial-satchel-modal').count() === 0 && await s.page.locator('.vil-quick-go:visible').count() === 1);
      await s.start('satchel'); await s.press('butin'); await end('satchel', t); check('sacoche : +1 bois expliqué', /Dont \+1 bois grâce à la sacoche/.test(await s.txt())); await s.close();
      t = await go('camp_entrainement', 'camp'); check('camp : vraies durées affichées', /En vrai : 10 min · Ici : 3 s/.test(await s.txt()));
      await s.press('Construire'); await s.press('Entraîner'); await s.press('Récupérer \\+10 XP'); await s.page.waitForFunction(() => /Niveau 4 atteint/.test(document.querySelector('.fyd-box').innerText)); await fits(s, 'camp niveau'); await s.shot('camp-niveau-390');
      await s.press('Partir'); await s.press('butin'); await end('camp', t); check('camp : bois du niveau expliqué', /Dont \+1 bois grâce au niveau 4/.test(await s.txt())); await s.close();
      t = await go('puits', 'crops'); await s.press('Planter'); await s.press('Descendre'); await s.press('Remonter'); await s.press('Arroser'); await s.page.waitForSelector('.fyd-busy'); await pause(6000); await s.shot('crops-pousse-390');
      await s.page.reload(); await s.village(); await s.page.evaluate(() => DigVillage.goTo('puits')); await s.start('crops'); check('rechargement : la pousse continue', /Pousse :|Récolter/.test(await s.txt()));
      await s.press('Récolter'); await end('crops', t); check('cultures : récolte annoncée', /\+[3-5] blé/.test(await s.txt()));
      const x = JSON.parse(before), y = JSON.parse(real(A.a.uid)), diff = x.map((v, i) => (JSON.stringify(v) === JSON.stringify(y[i]) ? '' : `table ${i} : ${JSON.stringify(v).slice(0, 400)} → ${JSON.stringify(y[i]).slice(0, 400)}`)).filter(Boolean).join(' | '); check('stock, bâtiments, travaux et sauvegarde réels identiques', !diff, diff);
      await s.page.locator('.fyd-box button', { hasText: 'Recommencer l' }).click(); await pause(500); check('recommencer : retour à l\'étape 1', /1\. La graine/.test(await s.txt())); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true); await s.village();
      await s.page.click('.vil-crops-open'); await pause(300); await entry(s, 'crops', 'cultures 320', '.vil-sheet .vil-btn-primary'); await s.page.locator('.vil-quick-go').first().scrollIntoViewIfNeeded(); await s.shot('cultures-320'); await s.page.locator('.vil-sheet .vil-btn-primary').first().click(); await pause(400); await entry(s, 'crops', 'choix de la graine 320', '.vil-crop-list'); await s.shot('graine-320'); await s.start('crops'); await fits(s, '320 cultures'); await s.shot('crops-320'); await s.close();
      for (const [type, k] of [['maroquinerie', 'satchel'], ['camp_entrainement', 'camp']]) { await s.page.evaluate(t => DigVillage.goTo(t), type); await pause(400); await entry(s, k, `catalogue ${k} 320`, '.vil-cat-go'); await s.shot(`catalogue-${k}-320`); await s.start(k); await fits(s, `320 ${k} sans bâtiment`); await s.shot(`${k}-320`); await s.close(); }
      await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.village('.vil-acq'); check('sans village : essais repliés', await s.page.locator('.vil-quick-go:visible').count() === 0); await s.page.click('.vil-quick-all summary'); await s.shot('terrain-pc'); await s.start('satchel'); await fits(s, 'PC'); await s.shot('pc');
      await s.page.keyboard.press('Enter'); await s.page.waitForFunction(() => /Récupérer/.test(document.querySelector('.fyd-box').innerText)); check('sans village, au clavier : sacoche fabriquée', true); await s.page.keyboard.press('Escape'); await pause(200); check('Échap ferme', await s.page.locator('#trial-satchel-modal').count() === 0); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true);
      for (const l of ['en', 'nl', 'es']) { await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village(); for (const [type, k] of [['maroquinerie', 'satchel'], ['camp_entrainement', 'camp'], ['puits', 'crops']]) { await s.page.evaluate(t => DigVillage.goTo(t), type); await pause(300); await entry(s, k, `${l} ${k} 320`, LAUNCH[k]); await s.shot(`${k}-entree-${l}-320`); await s.start(k); await fits(s, `${l} ${k}`); await s.shot(`${k}-${l}-320`); await s.close(); } }
      await s.page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await s.village(); await s.page.evaluate(() => DigVillage.goTo('incubateur')); await pause(500); await entry(s, 'hunt', 'incubateur 320'); await s.shot('incubateur-320');
      await s.ctx.close();
    },
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n').slice(0, 3).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
