/**
 * Parcours Chromium réel #227 — graine à la récolte : chance affichée avant de planter, récolte avec et sans graine, stock vide, chance d'un carnivore de
 * niveau 5 en expédition, essai rapide « graine retrouvée puis replantée ». Serveur de TEST seulement, base neuve, décisions de démarrage actives.
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-227.sqlite PORT=3127 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3127 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/seeds-227.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3127';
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
  const USER = `sd227${Date.now() % 1e6}`;
  await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const egg = crypto.randomUUID(), cu = crypto.randomUUID();
  db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
    VALUES (?, 'real', 0, 'fossile_glace', 'sleeto', 1, 'admin', ?, ?, 'hatched', ?, 0)`).run(egg, uid, uid, cu);
  db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp)
    VALUES (?, 'real', 0, ?, 'fossile_glace', 'sleeto', 1, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0, 5, 140)`).run(cu, egg, uid, uid);
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
    addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message)); page.on('response', r => { if (r.status() >= 400 && /assets|\/api\//.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(BASE + '/');
  await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), USER);
  const village = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(600); };
  const sheet = () => page.innerText('.vil-sheet');
  const sizes = async n => { for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) { await page.setViewportSize({ width: w, height: h }); await pause(300);
    const bad = await page.evaluate(() => (document.documentElement.scrollWidth > innerWidth + 1 ? 'page' : [...document.querySelectorAll('.vil-sheet *, .fyd-box *, .crx-zone *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className).slice(0, 3).join()));
    check(`${n} ${tag} : aucun débordement`, !bad, bad); await page.screenshot({ path: `${SHOTS}/s227-${n}-${tag}.png` }); } await page.setViewportSize({ width: 390, height: 844 }); await pause(200); };

  // Stock vide : chance d'expédition et lieux
  await village(); await page.click('.vil-crops-open'); await pause(250); await page.click('.vil-sheet .vil-btn-wide:has-text("Planter")'); await pause(300);
  let t = await sheet();
  check('stock vide : tous les Diglings, chance et lieux', /Envoie un Digling récolter des ressources/.test(t) && /6,25 % de chance par sortie, jusqu'à \+2,25/.test(t) && /Lisière/.test(t), t.slice(0, 200)); await sizes('vide');
  // Avec graines : chance avant de planter, puis récoltes
  put('graine_ble', 2); put('seau_eau', 2); await village(); await page.click('.vil-crops-open'); await pause(250); await page.click('.vil-sheet .vil-btn-wide:has-text("Planter")'); await pause(300);
  check('choix : chance affichée', /🌱\s60\s%/.test(await sheet())); await sizes('choix');
  const cycle = async (force, tag) => {
    await page.click('.vil-crop-list .vil-btn-small:not([disabled])'); await pause(200); t = await sheet(); check(`${tag} : chance dans la confirmation`, /60 % de chance de retrouver la graine/.test(t));
    await page.click('.vil-sheet .vil-btn-primary:visible >> nth=0'); await page.waitForSelector('.vil-crop-acts'); await page.click('.vil-crop-acts .vil-btn-primary'); await pause(500);
    if (tag === 'graine') await sizes('pousse');
    db.prepare('UPDATE village_crops SET grown_ms = duration_ms, seed_pct = ? WHERE user_id = ? AND ended_ms IS NULL').run(force, uid);   // pousse finie et tirage imposé
    const px = db.prepare('SELECT id FROM village_crops WHERE user_id = ? AND ended_ms IS NULL').get(uid).id;
    await village(); await page.click('.vil-crops-open'); await pause(250); await page.click('.vil-crop-row:not(.vil-well-row)'); await pause(300);
    await page.locator('.vil-crop-acts .vil-btn-primary').dblclick(); await page.waitForSelector('.vil-crop-gain'); t = await sheet();
    await page.screenshot({ path: `${SHOTS}/s227-recolte-${tag}.png` }); return { t, id: px };
  };
  let r = await cycle(100, 'graine'); check('récolte : graine annoncée et créditée une fois', /\+1 Graine de blé/.test(r.t) && own('graine_ble') === 2, own('graine_ble'));
  check('récolte : une seule écriture', db.prepare("SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ? AND kind = 'crop_seed_back'").get(uid).n === 1);
  await sizes('gain');
  r = await cycle(0, 'sans'); check('récolte sans graine : dit simplement', /Pas de graine cette fois/.test(r.t) && own('graine_ble') === 1, own('graine_ble'));
  // Expédition d'un carnivore de niveau 5
  await pause(800); await village(); const h = db.prepare("SELECT id FROM village_buildings WHERE user_id = ? AND type = 'maison'").get(uid).id;
  await page.evaluate(() => DigVillage.goTo('maison')); await pause(900);
  const api = await page.evaluate(() => fetch('/api/creatures').then(x => x.json())).catch(() => null);
  const z = JSON.stringify(api || {}); check('carnivore niveau 5 : 7,25 % annoncés', /"seedChancePct":7\.25/.test(z) && /"seedBonus":1/.test(z), `maison ${h}`);
  // Essai rapide
  const t0 = Date.now(); await village(); await page.click('.vil-crops-open'); await pause(300); await openTrial(page, 'crops_trial'); await page.waitForSelector('.fyd-pic');
  const press = async re => { await page.waitForFunction(x => new RegExp(x).test(document.querySelector('.fyd-box [data-k="main"]')?.textContent || ''), re, { timeout: 35000 }); await page.click('.fyd-box [data-k="main"]'); };
  for (const s of ['Planter', 'Descendre', 'Remonter', 'Arroser', 'Récolter']) await press(s);
  await page.waitForSelector('.fyd-done'); await pause(400); t = await page.innerText('.fyd-box');
  check('essai : graine assurée, chance réelle dite', /Graine de blé/.test(t) && /En vrai : 60 % de chance/.test(t), t.slice(0, 160)); check('essai : moins de 60 s', Date.now() - t0 < 60000, `${Math.round((Date.now() - t0) / 1000)} s`); await sizes('essai');
  await press('Replanter'); await pause(500); check('essai : le cycle repart', /2\. Le puits/.test(await page.innerText('.fyd-box'))); check('essai : stock réel intact', own('graine_ble') === 1);
  for (const [l, re] of [['en', /chance per trip|🌱\s60%/], ['nl', /🌱\s60%/], ['es', /🌱\s60\s%/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(); await page.click('.vil-crops-open'); await pause(250); await page.click('.vil-sheet .vil-btn-primary.vil-btn-wide >> nth=0'); await pause(300); t = await sheet(); check(`${l} : chance traduite`, re.test(t) && !/undefined|\{/.test(t), t.slice(0, 90)); await page.setViewportSize({ width: 320, height: 640 }); await page.screenshot({ path: `${SHOTS}/s227-${l}-320.png` }); await page.setViewportSize({ width: 390, height: 844 }); }
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 300)}`); }).finally(() => { console.log(results.join('\n')); console.log(`${results.filter(r => r.startsWith('OK')).length} OK, ${results.filter(r => r.startsWith('FAIL')).length} FAIL`); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
