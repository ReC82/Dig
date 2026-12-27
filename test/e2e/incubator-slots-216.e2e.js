/**
 * Parcours Chromium réel #216 — incubateur à plusieurs œufs (serveur de TEST, base neuve) : deux œufs placés au toucher, chaleur commune,
 * caresser tous les œufs, œuf prêt / en cours, éclosion individuelle, place libérée, niveau 2 → 3 places, jauge de la carte, 4 langues, 320/390/PC.
 *
 *   RATE_LIMIT=off DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/incubator-slots-216.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const SIZES = [[320, 640, '320'], [1280, 900, 'pc'], [390, 844, '390']];
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) });
const H = 3_600_000;

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #216' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const newPage = async state => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, ...(state ? { storageState: state } : {}) });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    return { ctx, page };
  };
  const ready = async page => {
    await page.waitForSelector('#block-name:not(:empty)');
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 15_000 });
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' });
  };
  const { ctx, page } = await newPage();
  const USER = `g216${Date.now().toString(36).slice(-5)}`;
  await page.goto(BASE + '/');
  await page.evaluate(async u => { await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }); }, USER);
  await page.goto(BASE + '/'); await ready(page);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'quartz', 'obsidienne'])
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, 5000, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = 5000").run(uid, it);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }]]) {
    // Extension donnée directement (son coût et ses travaux ne sont pas l'objet du parcours)
    if (b.type === 'incubateur') db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 4, 3, 1)").run(uid);
    const r = await page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, d: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
    if (!r.ok) check(`préparation ${p} ${b.type || ''}`, false, JSON.stringify(r));
  }
  const ORD = db.prepare("SELECT id FROM village_buildings WHERE user_id = ? AND type = 'incubateur'").get(uid).id;
  const egg = (sp, n) => {
    const uuid = require('crypto').randomUUID(), ed = db.prepare("SELECT id FROM creature_editions WHERE species_id = ?").get(sp).id;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, seen_at) VALUES (?, 'real', ?, ?, ?, 'progress', ?, ?, 'stored', datetime('now'))").run(uuid, ed, sp, 900000 + n, uid, uid);
    return uuid;
  };
  const E = [egg('pebbo', 1), egg('glinto', 2), egg('embrik', 3)];
  const open = async () => { await page.evaluate(() => { switchView('dig'); switchView('village'); }); await page.waitForSelector('.vil-canvas'); await pause(700); await page.evaluate(id => DigVillage._test.openScreen(id), ORD); await page.waitForSelector('.vil-incubator .cri-slots'); await pause(500); };
  const shots = async tag => { for (const [w, h, n] of SIZES) { await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => { document.querySelector('.vil-bscreen').scrollTop = 0; }); await pause(250); await page.screenshot({ path: `${SHOTS}/216-${tag}-${n}.png` });
    const o = await page.evaluate(() => { const s = document.querySelector('.vil-bscreen'); return { x: s.scrollWidth - s.clientWidth, cut: [...s.querySelectorAll('.cri button, .cri-slot-sub, .cri-g-val')].filter(b => b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).display !== 'inline').map(b => b.textContent) }; });
    check(`${tag} ${n} : aucun débordement ni texte coupé`, o.x <= 1 && !o.cut.length, JSON.stringify(o)); } };
  const slots = () => page.evaluate(() => [...document.querySelectorAll('.cri-slot')].map(t => `${t.classList.contains('is-free') ? 'libre' : t.classList.contains('is-ready') ? 'prêt' : t.classList.contains('is-wait') ? 'attend' : 'couve'}`).join());
  const coal = () => db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty;

  await open();
  check('niveau 1 : deux places libres, trois œufs proposés', await slots() === 'libre,libre' && await page.locator('.cri-pick').count() === 3, await slots());
  await shots('vide');
  await page.locator('.cri-pick button').nth(0).click(); await page.waitForSelector('.cri-gauges'); await pause(300);
  check('premier œuf placé, sans chaleur', await slots() === 'attend,libre', await slots());
  await page.locator('.cri-slot.is-free').click(); await page.waitForSelector('.cri-pick');
  check('ajout : liste sans grand dôme vide', await page.locator('.cri-scene').count() === 0);
  await shots('ajout');
  await page.locator('.cri-pick button').nth(0).click(); await page.waitForSelector('.cri-gauges'); await pause(300);
  check('deux œufs, plus de place', await slots() === 'attend,attend', await slots());
  const c0 = coal();
  await page.locator('.is-heat .cri-btn').nth(1).click(); await pause(700);
  const rate = await page.locator('.is-heat .cri-muted').innerText();
  check('remplir : charbon juste nécessaire aux deux œufs (26), débité une fois', c0 - coal() === 26 && /^2 /.test(rate) && await slots() === 'couve,couve', `${c0 - coal()} ${rate} ${await slots()}`);
  check('remplir : plus rien à ajouter', await page.locator('.is-heat .cri-btn').nth(1).isDisabled());
  await page.locator('.cri-pet-all').click(); await pause(500);
  check('caresser tous : les deux œufs', db.prepare("SELECT COUNT(*) n FROM creature_incubations WHERE user_id = ? AND cares = 1").get(uid).n === 2 && await page.locator('.cri-msg').count() === 1);
  await shots('deux-oeufs');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const l of ['en', 'nl', 'es', 'fr']) {
    await page.evaluate(x => I18n.setLang ? I18n.setLang(x) : I18n.set(x), l); await open();
    const o = await page.evaluate(() => { const s = document.querySelector('.vil-bscreen'); return { x: s.scrollWidth - s.clientWidth, t: document.querySelector('.cri-pet-all').textContent, u: document.querySelector('.vil-up-sec h4').textContent, raw: /\{[a-z]\}/.test(s.textContent) }; });
    check(`${l} 320 : textes complets, aucun débordement`, o.x <= 1 && !o.raw, JSON.stringify(o)); await page.screenshot({ path: `${SHOTS}/216-langue-${l}-320.png` });
  }
  // Pebbo terminé hors ligne : prêt, l'autre continue
  db.prepare('UPDATE creature_incubations SET progress_ms = ? WHERE egg_uuid = ?').run(2 * H, E[0]);
  await open();
  check('un œuf prêt, un en cours ; le prêt est affiché d\'abord', await slots() === 'prêt,couve' && await page.locator('.cri-hatch').count() === 1, await slots());
  await shots('pret');
  await page.locator('.cri-slot').nth(1).click(); await pause(300);
  check('toucher l\'autre œuf : son soin, pas d\'éclosion', await page.locator('.cri-hatch').count() === 0 && await page.locator('.cri-pet').count() === 1);
  await page.locator('.vil-scr-back').click(); await pause(600);
  const m = await page.evaluate(() => DigVillage._test.incs());
  check('carte : prêt, 2 œufs', m.length === 1 && m[0].state === 'ready' && m[0].count === 2, JSON.stringify(m));
  await page.setViewportSize({ width: 390, height: 844 }); await pause(400); await page.screenshot({ path: `${SHOTS}/216-carte-390.png` });
  await page.evaluate(id => DigVillage._test.openScreen(id), ORD); await page.waitForSelector('.cri-hatch'); await pause(400);
  await page.locator('.cri-hatch').click(); await page.waitForSelector('.cri-close', { timeout: 10_000 }); await pause(400);
  check('éclosion : un seul Digling', db.prepare('SELECT COUNT(*) n FROM creatures WHERE owner_id = ?').get(uid).n === 1);
  await page.locator('.cri-close').click(); await pause(400);
  check('place libérée, l\'autre œuf continue', await slots() === 'couve,libre', await slots());
  // Amélioration : 3 places
  await page.locator('.vil-up-go').click(); await pause(300); await page.locator('.vil-confirm .vil-btn-primary, .vil-bscreen .vil-btn-primary').first().click(); await pause(900);
  const work = db.prepare('SELECT work_target t FROM village_buildings WHERE id = ?').get(ORD).t;
  check('amélioration lancée vers le niveau 2', work === 2, String(work));
  db.prepare('UPDATE village_buildings SET work_ends_ms = ? WHERE id = ?').run(Date.now() - 1000, ORD);
  await page.evaluate(() => DigVillage.refreshWallet && 0); await page.goto(BASE + '/'); await ready(page); await open();
  check('niveau 2 : trois places', (await slots()) === 'couve,libre,libre', await slots());
  await shots('niveau-2');

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
