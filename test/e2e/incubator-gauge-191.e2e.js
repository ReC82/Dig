/**
 * Parcours Chromium réel #191 — jauge des incubateurs sur la carte et avis « prêt à éclore » (serveur de TEST, base neuve).
 * Vide → en cours → pause → prêt hors ligne ; ✓ conservé après lecture de l'avis ; avis → bon incubateur ; second appareil ;
 * zoom ; toucher et appui long du bâtiment ; éclosion → plus de ✓ ni d'avis ; aucun appel répété ; 4 langues ; 320/390/PC.
 *
 *   RATE_LIMIT=off DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/incubator-gauge-191.e2e.js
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
const READY = { fr: 'Ton œuf est prêt à éclore', en: 'Your egg is ready to hatch', nl: 'Je ei is klaar om uit te komen', es: 'Tu huevo está listo para eclosionar' };
const H = 3_600_000;

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #191' });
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
  const USER = `g191${Date.now().toString(36).slice(-5)}`;
  await page.goto(BASE + '/');
  await page.evaluate(async u => { await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }); }, USER);
  await page.goto(BASE + '/'); await ready(page);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'quartz', 'obsidienne'])
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, 5000, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = 5000").run(uid, it);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], 
    ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }], ['/api/village/build', { type: 'incubateur_evenement', x: 10, y: 12 }]]) {
    // Extensions posées directement : leur coût (ressources fabriquées, #199) n'est pas l'objet du parcours
    const px = { incubateur: 4, incubateur_evenement: 2 }[b.type];
    if (px) db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, 3, ?)").run(uid, px, px === 4 ? 1 : 2);
    const r = await page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, d: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
    if (!r.ok) check(`préparation ${p} ${b.type || ''}`, false, JSON.stringify(r));
  }
  const bid = t => db.prepare('SELECT id FROM village_buildings WHERE user_id = ? AND type = ?').get(uid, t).id;
  const ORD = bid('incubateur'), EVT = bid('incubateur_evenement');

  // Deux œufs réels placés directement (la distribution des œufs n'est pas l'objet du parcours)
  const PARAMS = { durationMs: 2 * H, fuelPerHour: 1, reserveMax: 48, careMs: 24 * H, careExpired: 'pause', slowPct: 0, fuelItem: 'charbon', timeScale: 1 };
  const put = (building, edition, species) => {
    const uuid = require('crypto').randomUUID();
    db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, status) VALUES (?, 'real', ?, ?, ?, 'mining', ?, ?, 'incubating')").run(uuid, edition, species, 900000 + building, uid, uid);
    db.prepare("INSERT INTO creature_incubations (scope, user_id, egg_uuid, building_id, started_ms, last_tick_ms, last_care_ms, progress_ms, fuel_milli, params) VALUES ('real', ?, ?, ?, ?, ?, ?, 0, 0, ?)").run(uid, uuid, building, Date.now(), Date.now(), Date.now(), JSON.stringify(PARAMS));
    return uuid;
  };
  const set = (uuid, progressH, fuel) => db.prepare('UPDATE creature_incubations SET progress_ms = ?, fuel_milli = ?, last_tick_ms = ?, last_care_ms = ? WHERE egg_uuid = ?').run(Math.round(progressH * H), fuel * 1000, Date.now(), Date.now(), uuid);
  const map = async (p = page) => { await p.evaluate(() => { switchView('dig'); switchView('village'); }); await p.waitForSelector('.vil-canvas'); await pause(900); return p.evaluate(() => DigVillage._test.incs()); };
  const st = (list, id) => (list.find(x => x.id === id) || { state: 'empty' }).state;
  const shots = async tag => { for (const [w, h, n] of SIZES) { await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => document.querySelectorAll('.vil-cbtn')[2].click()); await pause(450); await page.screenshot({ path: `${SHOTS}/191-${tag}-${n}.png` }); } };

  check('vides : aucune jauge', (await map()).length === 0);
  await shots('vide');
  const e1 = put(ORD, 'premiers_pas', 'mousselin'), e2 = put(EVT, 'noel_2026', 'givrelutin');
  set(e1, 0.8, 5); set(e2, 1.2, 0);
  let l = await map();
  check('ordinaire en cours, événementiel en pause (sans charbon)', st(l, ORD) === 'run' && st(l, EVT) === 'wait', JSON.stringify(l));
  check('% réels conservés', Math.abs(l.find(x => x.id === ORD).progress - 0.4) < 0.01 && Math.abs(l.find(x => x.id === EVT).progress - 0.6) < 0.01);
  await shots('cours-pause');

  // Fin de l'incubation pendant que la carte est ouverte : une relecture, puis ✓ ; aucun appel répété
  let calls = 0; page.on('request', r => { if (/\/api\/(village|creatures|news)$/.test(r.url())) calls++; });
  set(e2, 2 - 4 / 3600, 5);
  await page.evaluate(() => DigNews.refresh()); await map(); calls = 0;
  await pause(20_000);
  l = await page.evaluate(() => DigVillage._test.incs());
  check('transition carte ouverte : ✓ sans recharger', st(l, EVT) === 'ready', JSON.stringify(l));
  check('peu d\'appels (≤ 4 en 20 s)', calls <= 4, String(calls));
  check('cloche : pastille allumée sans ouvrir', await page.evaluate(() => !document.getElementById('news-badge').hidden));
  await shots('pret');
  await page.evaluate(() => document.querySelectorAll('.vil-cbtn')[3].click()); await pause(300);
  await page.screenshot({ path: `${SHOTS}/191-pret-dezoom-390.png` });
  await page.evaluate(() => document.querySelectorAll('.vil-cbtn')[2].click()); await pause(300);

  // Toucher et appui long inchangés sur le bâtiment (jauge et pastille comprises)
  const pos = await page.evaluate(id => { const c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(), T = 32;
    const f = (x, y) => ({ x: r.left + r.width / 2 + (x * T - c.x) * c.s, y: r.top + r.height / 2 + (y * T - c.y) * c.s }); return { bar: f(11, 13.9), dot: f(11.75, 12.2), id }; }, EVT);
  for (const k of ['bar', 'dot']) {
    await page.mouse.click(pos[k].x, pos[k].y); await pause(500);
    check(`toucher sur ${k} : ouvre l'incubateur événementiel`, await page.evaluate(() => DigVillage._test.screen()) === EVT);
    await page.click('.vil-scr-back'); await pause(500);
  }
  await page.mouse.move(pos.bar.x, pos.bar.y); await page.mouse.down(); await pause(2300); await page.mouse.up();
  check('appui long : déplacement', await page.evaluate(() => DigVillage._test.mode()) === 'move');
  await page.evaluate(() => DigVillage.goUp());

  // Second appareil : même avis, bon incubateur, 4 langues
  const second = await newPage(await ctx.storageState());
  await second.page.goto(BASE + '/'); await ready(second.page); await pause(1200);
  for (const lang of ['en', 'nl', 'es', 'fr']) {
    await second.page.evaluate(x => I18n.setLang ? I18n.setLang(x) : I18n.set(x), lang);
    await second.page.evaluate(() => DigNews.open()); await pause(700);
    const n = await second.page.locator('.news-notice').allInnerTexts();
    check(`${lang} un seul avis`, n.length === 1 && n[0].includes(READY[lang]), JSON.stringify(n));
    for (const [w, h, tag] of lang === 'fr' ? SIZES : [[320, 640, '320']]) {
      await second.page.setViewportSize({ width: w, height: h }); await pause(250);
      check(`${lang} ${tag} aucun débordement`, await second.page.evaluate(() => { const i = document.getElementById('news-panel-inner'); return i.scrollWidth <= i.clientWidth + 1; }));
      await second.page.screenshot({ path: `${SHOTS}/191-cloche-${lang}-${tag}.png` });
    }
    if (lang !== 'fr') await second.page.evaluate(() => DigNews.close());
  }
  await second.page.locator('.news-notice').click(); await pause(1500);
  check('avis → écran du bon incubateur', await second.page.evaluate(() => DigVillage._test.screen()) === EVT);
  await second.page.screenshot({ path: `${SHOTS}/191-incubateur-390.png` });
  await second.page.click('.vil-scr-back'); await pause(500);
  check('avis lu : ✓ conservé sur la carte', st(await second.page.evaluate(() => DigVillage._test.incs()), EVT) === 'ready');
  const again = await second.page.evaluate(async () => (await (await fetch('/api/news')).json()));
  check('avis lu : plus compté, toujours listé', again.unreadNotices === 0 && again.notices.length === 1);

  // Éclosion volontaire depuis la carte : ✓ et avis disparaissent
  await second.page.evaluate(id => DigVillage._test.openScreen(id), EVT);
  await second.page.waitForSelector('.cri-gauges, .vil-incubator button'); await pause(800);
  check('aucune éclosion sans action', db.prepare('SELECT status FROM creature_eggs WHERE uuid = ?').get(e2).status === 'incubating');
  await second.page.locator('.vil-incubator button', { hasText: /éclore/i }).first().click();
  await second.page.waitForFunction(async () => (await (await fetch('/api/creatures')).json()).creatures.length === 1, null, { timeout: 10_000, polling: 700 });
  await pause(4500);
  await second.page.click('.vil-scr-back'); await pause(600);
  l = await second.page.evaluate(() => DigVillage._test.incs());
  check('éclosion : plus de ✓ dès le retour à la carte, l\'autre incubateur continue', st(l, EVT) === 'empty' && st(l, ORD) === 'run', JSON.stringify(l));
  await second.page.evaluate(() => DigNews.open()); await pause(700);
  check('éclosion : plus d\'avis', await second.page.locator('.news-notice').count() === 0);

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
