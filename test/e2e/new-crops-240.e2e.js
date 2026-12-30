/**
 * Parcours Chromium #240 — nouvelles plantes (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : choix de graine compact, usage et lieu, semer puis
 * voir les trois stades, récolter, composter, catalyseur « cultivé », inventaire ; 320 / 390 / PC, 4 langues.
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-240.sqlite PORT=3140 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3140 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/new-crops-240.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3140', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms)), check = (n, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && extra !== '' ? ' — ' + extra : ''}`);
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
    addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/'); const name = `np${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3], [3, 4], [2, 4], [4, 4], [3, 2], [2, 2], [4, 2]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const [t, x, y, w, h] of [['maison', 12, 12, 4, 4], ['composteur', 16, 12, 2, 1], ['alchimie', 18, 12, 2, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, h);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const crop = (px, py, id, part) => { const t = Date.now(), D = 86_400_000; db.prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, duration_ms, water_needed, yield_qty, planted_ms, water_given, grown_ms, since_ms, seed_pct) VALUES ('real', ?, ?, ?, ?, ?, ?, ?, 3, 3, ?, 3, ?, ?, 100)").run(uid, px, py, id, `graine_${id}`, id, D, t, Math.round(D * part), t); };
  const village = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await page.evaluate(() => switchView('village')); await pause(800); };
  const cropsView = async () => { await page.click('.vil-crops-open'); await pause(300); }, sheet = () => page.innerText('.vil-sheet'), yes = async () => { await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(800); };
  const shots = async (n, box = '.vil-sheet') => { for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(250);
    check(`${n} ${tag} : aucun débordement`, !await page.evaluate(b => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(`${b} *`)].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().right - innerWidth)].some(x => x > 1), box));
    await page.screenshot({ path: `${SHOTS}/n240-${n}-${tag}.png` }); } await page.setViewportSize({ width: 390, height: 844 }); await pause(150); };
  const pick = async () => { await cropsView(); await page.locator('.vil-sheet .vil-btn-wide', { hasText: /Planter|Plant|Planten|Plantar/ }).last().click(); await pause(300); };

  // Sans graine : tout le catalogue connu, sans indice sur les lieux inconnus
  await village(); await pick(); let t = await sheet();
  check('sans graine : cendrelle et radis d\'ambre avec leur lieu et leur usage', /Graine de cendrelle/.test(t) && /Graine de radis d'ambre/.test(t) && /Sert à : engrais/.test(t) && /Lisière/.test(t), t);
  check('aucun indice sur les plantes de lieux inconnus', !/perle|prismefleur|givretille|sauge/i.test(t), t); await shots('sans-graine');

  // Avec graines : les possédées en vue, les autres repliées
  for (const id of ['cendrelle', 'radis_ambre', 'perle_marais', 'prismefleur', 'givretille', 'sauge_lune']) put(`graine_${id}`, 1); put('seau_eau', 9);
  await village(); await pick(); const rows = page.locator('.vil-sheet > .vil-crop-list > li');
  check('six graines possédées en vue', await rows.count() === 6, String(await rows.count())); check('les autres sont repliées', await page.locator('.vil-crop-more:not([open])').count() === 1 && /Autres graines \(3\)/.test(await sheet()));
  check('images chargées', await page.evaluate(() => [...document.querySelectorAll('.vil-sheet > .vil-crop-list img')].every(i => i.naturalWidth > 0))); await shots('choix');
  await page.click('.vil-crop-more summary'); await pause(200); check('déplié : blé présent', /Graine de blé/.test(await sheet())); await page.click('.vil-crop-more summary'); await pause(150);
  await rows.filter({ hasText: 'cendrelle' }).locator('button').click(); await pause(200); check('confirmation avec la chance de graine', /cendrelle/i.test(await page.innerText('.vil-confirm')) && /60/.test(await page.innerText('.vil-confirm'))); await yes();
  check('semée', own('graine_cendrelle') === 0 && db.prepare("SELECT COUNT(*) n FROM village_crops WHERE user_id = ? AND plant = 'cendrelle'").get(uid).n === 1);
  await page.locator('.vil-crop-acts .vil-btn-primary').first().click(); await pause(700); check('arrosée', own('seau_eau') === 8, await sheet());

  // Les stades sur la carte
  db.prepare('DELETE FROM village_crops WHERE user_id = ?').run(uid); db.prepare('DELETE FROM village_fields WHERE user_id = ?').run(uid);
  [[2, 2, 'cendrelle'], [3, 2, 'radis_ambre'], [4, 2, 'perle_marais'], [2, 3, 'prismefleur'], [2, 4, 'givretille'], [3, 4, 'sauge_lune']].forEach(([x, y, id]) => crop(x, y, id, 0.6)); await village(); await pause(900); await page.screenshot({ path: `${SHOTS}/n240-carte-pousse.png` });
  db.prepare('UPDATE village_crops SET grown_ms = duration_ms WHERE user_id = ?').run(uid); await village(); await pause(900); await page.screenshot({ path: `${SHOTS}/n240-carte-mure.png` });
  await cropsView(); t = await sheet(); check('six cultures mûres nommées', ['Cendrelle', 'Radis d\'ambre', 'Perle des marais', 'Prismefleur', 'Givretille', 'Sauge de lune'].every(x => t.includes(x)), t); await shots('cultures');
  await page.locator('.vil-crop-row', { hasText: 'Prismefleur' }).click(); await pause(300); await page.locator('.vil-crop-acts .vil-btn-primary').dblclick(); await page.waitForSelector('.vil-crop-gain'); t = await sheet();
  check('récolte et graine rendue, une seule fois', /\+3 Prismefleur/.test(t) && own('prismefleur') === 3 && own('graine_prismefleur') === 2, `${own('prismefleur')} ${own('graine_prismefleur')} ${t}`); await shots('recolte');

  // Usages
  for (const [k, q] of [['cendrelle', 4], ['charbon', 20]]) put(k, q);
  await village(); await page.evaluate(() => DigVillage.goTo('composteur')); await page.waitForSelector('.vil-cp-act'); await page.locator('.vil-alch-kind button', { hasText: 'Cendrelle' }).click(); await pause(200);
  { const r = await page.evaluate(() => { const l = document.querySelector('.vil-bscreen .vil-line'), i = l.querySelector('img'); return { t: l.innerText, w: i ? i.naturalWidth : 0 }; }); check('compost : ingrédient nommé et illustré', /Feuille de cendrelle/.test(r.t) && r.w > 0, JSON.stringify(r)); }
  await shots('compost', '.vil-bscreen');
  await page.locator('.vil-cp-act').click(); await pause(200); await yes(); check('compost : deux cendrelles débitées', own('cendrelle') === 2 && /Fermentation/.test(await page.innerText('.vil-bscreen')));
  await village(); await page.evaluate(() => DigVillage.goTo('alchimie')); await page.waitForSelector('.vil-alch-kind'); await page.locator('.vil-alch-kind button', { hasText: 'Cultivée' }).first().click(); await pause(250);
  check('atelier : prismefleur demandée', /Prismefleur/.test(await page.innerText('.vil-bscreen')), await page.innerText('.vil-bscreen')); await shots('alchimie', '.vil-bscreen');
  await page.locator('.vil-alch-go').first().click(); await pause(200); await yes(); check('catalyseur fabriqué, prismefleur et charbon débités', own('prismefleur') === 2 && own('charbon') === 18, `${own('prismefleur')} ${own('charbon')}`);

  // Langues, 320 px
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of [['en', /Emberleaf|Amber radish/], ['nl', /Gloeiblad|Barnsteenradijs/i], ['es', /brasilla|ámbar/], ['it', /bracella|ambra/]]) {
    await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(); await cropsView(); await page.locator('.vil-field-row').first().click(); await pause(300); t = await sheet(); check(`${l} : noms traduits`, re.test(t) && !/Graine|Sert à/.test(t), t);
    check(`${l} 320 : aucun débordement`, !await page.evaluate(() => [...document.querySelectorAll('.vil-sheet *')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1))); await page.screenshot({ path: `${SHOTS}/n240-choix-${l}-320.png` });
  }
  check('aucune erreur de page ni image absente', !errors.length, errors.join(' | '));
  await browser.close(); db.close(); console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.length - bad}/${results.length}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
