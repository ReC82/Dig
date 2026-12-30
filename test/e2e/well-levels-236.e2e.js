/**
 * Parcours Chromium #236 — puits évolutif (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : améliorer, collecter pendant les travaux,
 * quantité figée, 2 puis 5 seaux, niveau maximum, double appui ; essai rapide complet ; 320 / 390 / PC, 4 langues.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-236.sqlite PORT=3136 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3136 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/well-levels-236.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const openTrial = require('./_trial-hub');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3136', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + extra : ''}`); };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push('pageerror ' + e.message); }); page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/'); const name = `pui${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const [t, x, w] of [['maison', 12, 4], ['puits', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, w, w);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0, coins = () => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents;
  const level = lv => db.prepare("UPDATE village_buildings SET level = ? WHERE user_id = ? AND type = 'puits'").run(lv, uid);
  const age = () => db.prepare('UPDATE village_wells SET started_ms = started_ms - 1800000, ready_ms = ready_ms - 1800000 WHERE raised_ms IS NULL').run();
  const built = () => db.prepare("UPDATE village_buildings SET work_started_ms = work_started_ms - 20000000, work_ends_ms = work_ends_ms - 20000000 WHERE user_id = ? AND work_ends_ms IS NOT NULL").run(uid);
  const open = async (p = page) => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(300); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(400); await p.evaluate(() => DigVillage.goTo('puits')); await p.waitForSelector('.vil-well'); await pause(300); };
  const text = () => page.innerText('.vil-bscreen'), buckets = () => page.locator('.vil-well-bucket').count(), act = () => page.locator('.vil-well-act');
  const shots = async (n, box = '.vil-bscreen', seen = '.vil-well-act') => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(250);
      const bad = await page.evaluate(b => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(`${b} *`)].map(e => e.getBoundingClientRect().right - innerWidth)].some(x => x > 1), box);
      check(`${n} ${tag} : aucun débordement`, !bad);
      const fits = await page.evaluate(() => { const s = document.querySelector('.vil-well'); if (!s) return true; const r = s.getBoundingClientRect(); return [...s.querySelectorAll('.vil-well-bucket')].every(b => { const q = b.getBoundingClientRect(); return q.left >= r.left && q.right <= r.right; }); }); check(`${n} ${tag} : tous les seaux dans le puits`, fits);
      if (seen && await page.locator(seen).count()) check(`${n} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, seen));
      await page.screenshot({ path: `${SHOTS}/p236-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  // La sauvegarde du navigateur fait foi au départ : pièces données par elle
  await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1500);
  const row = db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid), save = row ? JSON.parse(row.data) : null;
  check('sauvegarde présente', !!save); if (save) { await page.goto('about:blank'); await pause(500); save.coinsCents = 20_000_000; save.coins = 200_000; db.prepare('UPDATE user_saves SET data = ?, version = version + 1 WHERE user_id = ?').run(JSON.stringify(save), uid); }
  for (const [k, q] of [['pierre', 300], ['argile', 10], ['planche_bois', 18], ['lingot_fer', 6]]) put(k, q);

  await open(); let t = await text();
  check('niveau 1 : un seau, prochain niveau, coût et durée', /Descendre le seau · ⏱ 30 min · 💧 1/.test(t) && /1\s*→\s*2/.test(t) && /8\s?000/.test(t) && /30 min/.test(t) && await buckets() === 1, t); await shots('niv1');
  const c0 = coins(); await act().click(); await pause(2200); await page.locator('.vil-up-go').click(); await pause(300); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(900); t = await text();
  check('amélioration lancée pendant la collecte : débit exact', c0 - coins() === 800_000 && own('pierre') === 260 && own('argile') === 0, `${c0 - coins()} ${own('pierre')}`); check('puits utilisable, dit une fois', /reste utilisable/.test(t) && /Le seau se remplit/.test(t), t); await shots('travaux', '.vil-bscreen', null);
  built(); age(); await open(); t = await text(); check('niveau 2 atteint, cycle d\'avant : un seau', /Seau plein/.test(t) && /Remonter le seau/.test(t) && /2\s*\/\s*5/.test(t), t); await act().click(); await pause(1900); check('un seul seau crédité', own('seau_eau') === 1);
  t = await text(); check('collecte suivante : deux seaux', /Descendre 2 seaux · ⏱ 30 min/.test(t), t); await act().click(); await pause(1800); check('deux seaux se remplissent', /2 seaux se remplissent/.test(await text()) && await buckets() === 2); await shots('niv2-descente', '.vil-bscreen', null);
  age(); await open(); check('Récupérer ×2', /Récupérer ×2/.test(await text()));
  await page.evaluate(() => { const b = document.querySelector('.vil-well-act'); b.click(); b.click(); }); await pause(1900); check('double appui : une seule récolte', own('seau_eau') === 3, String(own('seau_eau')));
  level(3); await open(); await page.evaluate(() => document.querySelector('.vil-up-sec').scrollIntoView()); await pause(200); t = await text(); check('niveau 3 → 4 : planches et lingots nommés', /Planche/i.test(t) && /Lingot de fer/i.test(t), t); await page.screenshot({ path: `${SHOTS}/p236-cout4-390.png` });
  level(5); await open(); t = await text(); check('niveau 5 : cinq seaux, maximum', /Descendre 5 seaux/.test(t) && /maximum/i.test(t) && await buckets() === 5, t); await shots('niv5'); await act().click(); await pause(700); await page.screenshot({ path: `${SHOTS}/p236-anim-390.png` }); await pause(1200);
  age(); await open(); await shots('niv5-pret'); await act().click(); await pause(1700); await page.screenshot({ path: `${SHOTS}/p236-gain-390.png` }); check('+5', own('seau_eau') === 8, String(own('seau_eau')));
  for (const [l, re] of [['en', /Lower 5 buckets/], ['nl', /5 emmers laten zakken/], ['es', /Bajar 5 cubos/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await page.setViewportSize({ width: 320, height: 640 }); await open(); check(`langue ${l}`, re.test(await text())); await page.screenshot({ path: `${SHOTS}/p236-${l}-320.png` }); }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.setViewportSize({ width: 390, height: 844 }); await open();

  // Essai rapide : niveau 1 → 5
  const real = () => [own('pierre'), own('planche_bois'), own('lingot_fer'), own('seau_eau'), coins(), JSON.stringify(db.prepare('SELECT * FROM village_buildings WHERE user_id = ?').all(uid))].join('|'), before = real(), t0 = Date.now();
  await openTrial(page, 'well_trial'); await page.waitForSelector('.fyd-pic'); await shots('essai', '.fyd-box', '.fyd-box [data-k="main"]');
  for (let i = 0; i < 260 && !/remonte 5 seaux/.test(await page.innerText('.fyd-box')); i++) { for (const k of ['up', 'main']) { const b = page.locator(`.fyd-box [data-k="${k}"]:not([disabled])`); if (await b.count()) await b.first().click({ timeout: 1000 }).catch(() => {}); await pause(150); } if (i === 1) await page.screenshot({ path: `${SHOTS}/p236-essai-ensemble-390.png` }); }
  check('essai : cinq seaux', /remonte 5 seaux/.test(await page.innerText('.fyd-box')), await page.innerText('.fyd-box')); check('essai : moins de 90 s', Date.now() - t0 < 90_000, `${Date.now() - t0} ms`); results.push(`INFO essai complet : ${Math.round((Date.now() - t0) / 1000)} s`);
  await shots('essai-fin', '.fyd-box', null); check('essai : rien de réel', real() === before);
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 400)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
