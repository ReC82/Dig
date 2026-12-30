/**
 * Parcours Chromium #239 — composteur (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : construire depuis le catalogue, composter, récupérer,
 * poser deux engrais à la suite sur un champ (avant → après), refus visibles, essai rapide complet ; 320 / 390 / PC, 4 langues, carte de réglages du panel.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-239.sqlite PORT=3139 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3139 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/compost-239.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const openTrial = require('./_trial-hub');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3139', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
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
  await page.goto(BASE + '/'); const name = `cmp${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0, coins = () => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents;
  const plot = (px, py, given) => { const t = Date.now(); return Number(db.prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, duration_ms, water_needed, yield_qty, planted_ms, water_given, grown_ms, since_ms) VALUES ('real', ?, ?, ?, 'ble', 'graine_ble', 'ble', 14400000, 1, 4, ?, ?, 0, ?)").run(uid, px, py, t, given, t).lastInsertRowid); };
  const boot = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(300); await page.evaluate(() => switchView('village')); await pause(900); };
  const open = async () => { await boot(); await page.evaluate(() => DigVillage.goTo('composteur')); await page.waitForSelector('.vil-bscreen'); await pause(500); };
  const text = () => page.innerText('.vil-bscreen'), yes = async () => { await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(900); };
  const shots = async (n, box = '.vil-bscreen', seen = '.vil-cp-act') => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(250);
      const bad = await page.evaluate(b => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(`${b} *`)].map(e => e.getBoundingClientRect().right - innerWidth)].some(x => x > 1), box);
      check(`${n} ${tag} : aucun débordement`, !bad);
      if (seen && await page.locator(seen).count()) check(`${n} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, seen));
      await page.screenshot({ path: `${SHOTS}/p239-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1500);
  const save = JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data); await page.goto('about:blank'); await pause(500); save.coinsCents = 1_000_000; save.coins = 10_000;
  db.prepare('UPDATE user_saves SET data = ?, version = version + 1 WHERE user_id = ?').run(JSON.stringify(save), uid);
  for (const [k, q] of [['bois', 6], ['pierre', 10], ['terre_meuble', 5], ['herbes', 9], ['baies', 4]]) put(k, q);

  // Construire
  await boot(); await page.evaluate(() => DigVillage.goTo('composteur')); await pause(900); await page.screenshot({ path: `${SHOTS}/p239-catalogue-390.png` });
  const c0 = coins(), built = await page.evaluate(async () => { const v = await (await fetch('/api/village')).json(), d = v.village ?? v; return { rev: d.rev, item: d.catalog?.find(x => x.id === 'composteur') }; });
  check('catalogue : composteur constructible', built.item?.check.ok === true, JSON.stringify(built).slice(0, 200));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'composteur', 16, 12, 2, 1)").run(uid);

  // Composter
  await open(); let t = await text(); check('recette, temps, effet et stock', /Engrais/.test(t) && /0 \/ 10/.test(t) && /20\smin/.test(t) && /−20\s%/.test(t), t); check('aucun mot bêta', !/bêta|\bTEST\b/i.test(t)); await shots('vide');
  await page.locator('.vil-alch-kind button').nth(1).click(); await pause(300); check('paille sans blé : refusée, source indiquée', await page.locator('.vil-cp-act').isDisabled(), await text()); await shots('manque'); await page.locator('.vil-alch-kind button').nth(0).click(); await pause(200);
  await page.locator('.vil-cp-act').click(); await pause(300); check('confirmation avant débit', /Composter .*20 min/s.test(await page.innerText('.vil-confirm')) && own('herbes') === 9); await page.screenshot({ path: `${SHOTS}/p239-confirmation-390.png` }); await yes();
  check('débit exact', own('herbes') === 6 && own('baies') === 2 && coins() === c0, `${own('herbes')} ${own('baies')}`); check('fermentation affichée', /Fermentation/.test(await text()), await text()); await shots('lot');
  db.prepare('UPDATE compost_batches SET started_ms = started_ms - 1200000, ready_ms = ready_ms - 1200000 WHERE user_id = ?').run(uid); await boot(); await page.evaluate(() => { document.querySelector('.vil-sheet')?.scrollTo(0, 0); }); await page.screenshot({ path: `${SHOTS}/p239-carte-390.png` });
  await page.evaluate(() => DigVillage.goTo('composteur')); await page.waitForSelector('.vil-cp-act'); check('prêt', /Engrais prêt/.test(await text())); await shots('pret');
  await page.evaluate(() => { const b = document.querySelector('.vil-cp-act'); b.click(); b.click(); }); await pause(1000); check('double appui : un seul engrais', own('engrais') === 1, String(own('engrais'))); await page.screenshot({ path: `${SHOTS}/p239-gain-390.png` });

  // Appliquer
  const wet = plot(2, 3, 1); plot(3, 4, 0);
  await open(); check('raccourci vers les cultures', await page.locator('.vil-cp-use').count() === 1); await page.locator('.vil-cp-use').click(); await pause(600); await shots('cultures', '.vil-sheet', null);
  const rows = page.locator('.vil-crop-row:not(.vil-compost-row)'); const label = await rows.allInnerTexts(); results.push('INFO ' + JSON.stringify(label));
  await page.locator('.vil-crop-row', { hasText: /reste|encore|3 h|4 h/i }).first().click(); await pause(600); check('bouton engrais avec le stock', await page.locator('.vil-fert-use').count() === 1, await page.innerText('.vil-sheet')); await shots('champ', '.vil-sheet', '.vil-fert-use');
  await page.locator('.vil-fert-use').click(); await pause(300); const ask = await page.innerText('.vil-confirm'); check('avant → après', /(3\sh\s59|4\sh).*→.*3\sh\s1[12].*−4[78]\smin.*Mûr vers \d/s.test(ask) && own('engrais') === 1, ask); await page.screenshot({ path: `${SHOTS}/p239-avant-apres-390.png` }); await yes();
  const r = db.prepare('SELECT * FROM village_crops WHERE id = ?').get(wet); check('engrais débité, culture accélérée', own('engrais') === 0 && r.boost_pct === 20, JSON.stringify(r)); check('stock vide : fabriquer, rappel', await page.locator('.vil-fert-use').count() === 0 && await page.locator('.vil-fert-make').count() === 1 && /Engrais posés : 1 .*20\s%/.test(await page.innerText('.vil-sheet')), await page.innerText('.vil-sheet')); await shots('pose', '.vil-sheet', null);
  put('engrais', 1); await open(); await page.locator('.vil-cp-use').click(); await pause(600); await page.locator('.vil-crop-row', { hasText: /reste|encore|3 h|4 h/i }).first().click(); await pause(600);
  check('deuxième engrais proposé, gain affiché', /Prochain engrais : −3[78]\smin/.test(await page.innerText('.vil-sheet')) && await page.locator('.vil-fert-use').count() === 1, await page.innerText('.vil-sheet')); await shots('deuxieme', '.vil-sheet', '.vil-fert-use');
  const g0 = await page.innerText('.vil-fert-next'); await pause(6500); check('gain à jour en direct', await page.innerText('.vil-fert-next') !== g0, g0);
  await page.locator('.vil-fert-use').click(); await pause(300); check('double appui sur la confirmation : un seul engrais', await page.evaluate(() => { const b = document.querySelector('.vil-confirm .vil-btn-primary'); b.click(); b.click(); return true; })); await pause(1000);
  const r2 = db.prepare('SELECT * FROM village_crops WHERE id = ?').get(wet); check('cumul enregistré', r2.boost_count === 2 && r2.boost_pct === 36 && own('engrais') === 0, JSON.stringify(r2)); check('rappel du cumul', /Engrais posés : 2 .*36\s%/.test(await page.innerText('.vil-sheet')), await page.innerText('.vil-sheet')); await shots('cumul', '.vil-sheet', null);
  for (const [l, re] of [['en', /Fertiliser/], ['nl', /Meststof/], ['es', /Abono/], ['it', /Concime|Fertilizzante/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await page.setViewportSize({ width: 320, height: 640 }); await open(); check(`langue ${l}`, re.test(await text()) && !/cp_|cf_/.test(await text()), await text()); check(`langue ${l} 320 : aucun débordement`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await page.screenshot({ path: `${SHOTS}/p239-${l}-320.png` }); }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.setViewportSize({ width: 390, height: 844 }); await open();

  // Essai rapide
  const real = () => JSON.stringify([db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid), coins(), db.prepare('SELECT * FROM village_crops WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM compost_batches WHERE user_id = ?').all(uid)]), before = real(), t0 = Date.now();
  const box = () => page.innerText('.fyd-box'), ends = /a mûri plus tôt/;
  await openTrial(page, 'compost_trial'); await page.waitForSelector('.fyd-pic'); await shots('essai', '.fyd-box', '.fyd-box [data-k="main"]'); let duo = false;
  for (let i = 0; i < 260 && !ends.test(await box()); i++) { for (const k of ['main', 'h1']) { const b = page.locator(`.fyd-box [data-k="${k}"]:not([disabled])`); if (await b.count()) await b.first().click({ timeout: 1000 }).catch(() => {}); } if (!duo && await page.locator('.fyd-card.is-fert').count()) { duo = true; await shots('essai-duo', '.fyd-box', null); } await pause(300); }
  check('essai : comparaison finie', duo && ends.test(await box()), await box()); check('essai : moins de 90 s', Date.now() - t0 < 90_000, `${Date.now() - t0} ms`); results.push(`INFO essai complet : ${Math.round((Date.now() - t0) / 1000)} s`); await shots('essai-fin', '.fyd-box', null); check('essai : rien de réel', real() === before);
  // Panel : carte de réglages, enregistrement, refus d'une graine
  if (process.env.DIG_E2E_ADMIN) {
    const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); adm.on('pageerror', e => errors.push('admin ' + e.message));
    await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn'); await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#village/crops'; });
    await adm.waitForSelector('#cmp-rows tr'); await adm.locator('#cmp-card').scrollIntoViewIfNeeded(); await adm.fill('#cmp-boostPct', '25'); await adm.click('#cmp-save'); await pause(700);
    check('panel : réglage enregistré', /enregistrés/.test(await adm.innerText('#cmp-msg')) && JSON.parse(db.prepare('SELECT data FROM compost_settings').get().data).boostPct === 25, await adm.innerText('#cmp-msg'));
    await adm.locator('.cmp-recipe').first().fill('graine_ble=1'); await adm.click('#cmp-save'); await pause(700); check('panel : graine refusée', /refusé/.test(await adm.innerText('#cmp-msg')), await adm.innerText('#cmp-msg'));
    await adm.screenshot({ path: `${SHOTS}/p239-panel.png` });
  }
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 400)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
