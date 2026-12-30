/**
 * Parcours Chromium réel #238 — Citerne : liste Cultures, fiche gratuite « fonction à venir », pose, F5, second appareil, fiche, déplacement, langues ; eau et
 * portefeuille inchangés. Trois comptes en parallèle (320, 390, PC). Serveur de TEST seulement, base neuve.
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-238.sqlite PORT=3138 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3138 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/cistern-238.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3138';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (tag, w, h, touch) => {
    const USER = `ci${tag}${Date.now() % 1e6}`;
    await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, s] of [['maison', 12, 4], ['puits', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, s, s);
    for (const [k, q] of [['seau_eau', 4], ['pierre', 9]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, k, q);
    const stock = () => JSON.stringify(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid)), st0 = stock();
    const row = () => db.prepare("SELECT id, x, y FROM village_buildings WHERE user_id = ? AND type = 'citerne'").all(uid);
    const device = async () => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
      await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
        addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); });
      const page = await ctx.newPage(); page.setDefaultTimeout(12000);
      page.on('pageerror', e => errors.push(`${tag} ${e.message}`)); page.on('response', r => { if (r.status() >= 500 || (r.status() === 404 && /assets/.test(r.url()))) errors.push(`${r.status()} ${r.url()}`); });
      await page.goto(BASE + '/');
      await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), USER);
      return page;
    };
    const village = async p => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.waitForFunction(() => DigVillage.isAllowed()); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(700); };
    const page = await device();
    const shot = async n => { await pause(250);
      const bad = await page.evaluate(() => (document.documentElement.scrollWidth > innerWidth + 1 ? 'page' : [...document.querySelectorAll('.vil-sheet *, .vil-bscreen *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className).slice(0, 3).join()));
      check(`${tag} ${n} : aucun débordement`, !bad, bad); await page.screenshot({ path: `${SHOTS}/c238-${n}-${tag}.png` }); };
    const seen = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, sel);

    // Liste Cultures, puis fiche
    await village(page); await page.evaluate(() => DigVillage.goTo('citerne')); await page.waitForSelector('.vil-cat-detail[data-type="citerne"]'); await page.click('.vil-scr-back'); await page.waitForSelector('.vil-cat-item[data-type="citerne"]');
    let t = await page.innerText('.vil-cat-item[data-type="citerne"]'); check(`${tag} liste : gratuite, prête, fonction à venir`, /Citerne · 2×2/.test(t) && /Prêt à construire/.test(t) && /Gratuit/.test(t) && /Fonction à venir/.test(t), t.replace(/\n/g, ' | '));
    check(`${tag} liste : dans Cultures`, await page.getAttribute('.vil-cat-tab.is-on', 'data-tab') === 'crops'); await shot('liste');
    await page.click('.vil-cat-item[data-type="citerne"] .vil-cat-row'); await page.waitForSelector('.vil-cat-detail'); t = await page.innerText('.vil-cat-detail');
    check(`${tag} fiche : gratuite et sans effet, aucun chiffre d'eau`, /Fonction de stockage à venir : aucun effet/.test(t) && /Gratuit, rien à payer/.test(t) && !/seau|capacité|\/ ?\d/i.test(t), t.replace(/\n/g, ' | ')); check(`${tag} fiche : Construire visible`, await seen('.vil-cat-go')); await shot('fiche');
    // Pose, au bord du puits : le serveur propose une place libre
    await page.click('.vil-cat-go'); await page.waitForSelector('.vil-place-go'); await pause(300); t = await page.innerText('.vil-sheet'); check(`${tag} pose : gratuit annoncé avant de confirmer`, /Gratuit/.test(t) && !row().length); await shot('pose');
    await page.click('.vil-place-go .vil-btn-primary'); await page.waitForFunction(() => !document.querySelector('.vil-place-go')); await pause(500); check(`${tag} construite une fois`, row().length === 1, JSON.stringify(row())); await shot('carte');
    // F5 puis fiche du bâtiment
    await village(page); const id = row()[0].id; await page.evaluate(() => DigVillage.goTo('citerne')); await page.waitForSelector('.vil-bscreen .vil-hero-img'); await page.waitForFunction(() => document.querySelector('.vil-hero-img').naturalWidth > 0); t = await page.innerText('.vil-bscreen');
    check(`${tag} bâtiment : fonction à venir, aucun stock ni amélioration`, /Fonction de stockage à venir/.test(t) && !/seau|stock :|améliorer|\d+ ?\/ ?\d+/i.test(t), t.replace(/\n/g, ' | ')); check(`${tag} bâtiment : Déplacer visible`, await seen('.vil-scr-foot .vil-btn')); await shot('batiment');
    // Déplacement réel, puis second appareil
    const from = row()[0]; await page.click('.vil-scr-foot .vil-btn'); await page.waitForSelector('.vil-pad'); await page.click('.vil-pad .vil-cbtn:nth-child(3)'); await pause(200); await page.click('.vil-place-go .vil-btn-primary'); await pause(900);
    check(`${tag} déplacée d'une case`, row()[0].id === id && row()[0].y === from.y + 1, JSON.stringify([from, row()[0]]));
    if (tag === '390') { const two = await device(); await village(two); const b = await two.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.filter(x => x.type === 'citerne').map(x => [x.x, x.y])); check('second appareil : même citerne, même place', JSON.stringify(b) === JSON.stringify([[row()[0].x, row()[0].y]]), JSON.stringify(b)); await two.context().close(); }
    // Langues
    for (const [l, name, re] of [['en', 'Cistern', /to come/], ['nl', 'Waterton', /volgt later/], ['es', 'Cisterna', /por venir/], ['it', '', /to come|in arrivo/]]) {
      await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(page); await page.evaluate(() => DigVillage.goTo('citerne')); await page.waitForSelector('.vil-bscreen'); await pause(200); t = `${await page.innerText('.vil-title-scr')} ${await page.innerText('.vil-bscreen')}`;
      check(`${tag} ${l}`, t.includes(name) && re.test(t), t.slice(0, 90).replace(/\n/g, ' | ')); if (l === 'nl') await shot('nl'); }
    check(`${tag} eau et matériaux inchangés`, stock() === st0);
    check(`${tag} coût journalisé : rien`, (JSON.parse(db.prepare("SELECT cost FROM village_ops WHERE user_id = ? AND kind = 'build'").get(uid).cost) || {}).coins === 0);
    await page.context().close();
  };
  const all = await Promise.allSettled([run('320', 320, 640, true), run('390', 390, 844, true), run('pc', 1280, 900, false)]);
  for (const r of all) if (r.status === 'rejected') check('parcours terminé', false, r.reason.message.slice(0, 300));
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.length - bad}/${results.length}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
