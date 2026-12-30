/**
 * Parcours Chromium #241 — verger (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : fenêtre de découverte (avec et sans village),
 * préparation, plantation, eau, engrais, pousse, fruits, récolte, retrait, carte, recettes, inventaire, essai rapide ; 320 / 390 / PC, 5 langues.
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-241.sqlite PORT=3141 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3141 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/orchard-241.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3141', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms)), check = (n, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && extra !== '' ? ' — ' + extra : ''}`);
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']], H = 3_600_000;

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
    addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/'); const name = `or${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const find = (seed, depth, exact) => db.prepare('INSERT INTO orchard_finds (user_id, seed, depth, exact, block_no, found_ms) VALUES (?, ?, ?, ?, 1, ?)').run(uid, seed, depth, exact, Date.now());
  const boot = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); }, village = async () => { await boot(); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await page.evaluate(() => switchView('village')); await pause(700); };
  const sheet = () => page.innerText('.vil-sheet'), yes = async () => { await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(700); };
  const crops = async () => { await page.click('.vil-crops-open'); await pause(250); }, row = async () => { await crops(); await page.locator('.vil-or-row').first().click(); await pause(250); };
  const shots = async (n, box = '.vil-sheet') => { for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(200);
    check(`${n} ${tag} : aucun débordement`, !await page.evaluate(b => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(`${b} *`)].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().right - innerWidth)].some(x => x > 1), box));
    await page.screenshot({ path: `${SHOTS}/o241-${n}-${tag}.png` }); } await page.setViewportSize({ width: 390, height: 844 }); await pause(120); };
  const orchard = () => db.prepare('SELECT * FROM village_orchards WHERE user_id = ? AND ended_ms IS NULL ORDER BY id').get(uid), set = (sql, ...a) => db.prepare(`UPDATE village_orchards SET ${sql} WHERE user_id = ? AND ended_ms IS NULL`).run(...a, uid);
  const disc = async () => { await page.waitForSelector('#discovery-modal:not([hidden])', { timeout: 12_000 }); await pause(1000); };

  // Découverte sans village, rechargée tant qu'elle n'est pas fermée
  find('graine_nebelis', 87, 1); put('graine_nebelis', 1); await boot(); await disc(); let t = await page.innerText('#discovery-modal');
  check('fenêtre : graine nommée, profondeur, conseil sans village', /graine de nébélis/i.test(t) && /87 m/.test(t) && /Il te faudra un village/.test(t), t); check('image chargée', await page.evaluate(() => document.querySelector('#discovery-art img').naturalWidth > 0)); await shots('decouverte', '#discovery-modal');
  await boot(); await disc(); check('rechargement avant fermeture : fenêtre revenue', true); await page.click('#btn-discovery-close'); await pause(500); check('vue après fermeture', db.prepare('SELECT seen_ms FROM orchard_finds WHERE user_id = ?').get(uid).seen_ms > 0);

  // Village et seconde espèce : la fenêtre mène à la préparation
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3], [3, 4], [2, 4], [4, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const [ty, x, y, w, h] of [['maison', 12, 12, 4, 4], ['composteur', 16, 12, 2, 1], ['alchimie', 18, 12, 2, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, ty, x, y, w, h);
  { const s = JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data); s.coins = 9000; s.coinsCents = 900000; await page.goto(BASE + '/health'); db.prepare('UPDATE user_saves SET data = ? WHERE user_id = ?').run(JSON.stringify(s), uid); }
  put('terre_meuble', 30); put('seau_eau', 6); put('engrais', 2); put('graine_eclatier', 1); find('graine_eclatier', 120, 0); await boot(); await disc(); check('seconde espèce, profondeur approchée', /éclatier/i.test(await page.innerText('#discovery-modal')) && /vers 120 m/.test(await page.innerText('#discovery-modal')));
  await page.click('#btn-discovery-alt'); await page.waitForSelector('.vil-or-go'); t = await sheet(); check('préparation : graines, coût, durée, rien de débité', /Nébélis ×1/.test(t) && /250/.test(t) && /30.min/.test(t) && own('terre_meuble') === 30, t); await shots('preparer');
  await page.click('.vil-or-go'); await pause(200); await yes(); check('terrain en préparation, coût débité une fois', own('terre_meuble') === 25 && /Préparation/.test(await sheet()), await sheet()); await shots('preparation');
  set('prep_ms = prep_ms - 1800000, ready_ms = ready_ms - 1800000'); await village(); await row(); check('prêt : deux graines au choix', await page.locator('.vil-or-plant').count() === 2, await sheet()); await shots('graines');
  await page.locator('.vil-crop-list li', { hasText: 'Éclatier' }).locator('button').click(); await pause(150); check('confirmation claire', /restera sur cette parcelle/.test(await page.innerText('.vil-confirm'))); await yes(); check('planté', orchard().plant === 'eclatier' && own('graine_eclatier') === 0);
  await page.locator('.vil-crop-acts .vil-btn-primary').first().click(); await pause(600); check('un seau versé, engrais proposé', own('seau_eau') === 5 && await page.locator('.vil-fert-use').count() === 1, await sheet()); await shots('pousse');
  await page.click('.vil-fert-use'); await pause(150); await yes(); check('un seul engrais', own('engrais') === 1 && await page.locator('.vil-fert-use').count() === 0 && /Engrais utilisé/.test(await sheet()), await sheet());
  // Seconde plante, côte à côte, à tous les stades de la carte
  db.prepare(`INSERT INTO village_orchards (user_id, px, py, prep_ms, ready_ms, plant, version, grow_ms, fruit_ms, yield_min, yield_max, water_needed, water_given, grown_ms, since_ms, planted_ms) VALUES (?, 3, 4, 1, 2, 'nebelis', 0, ?, ?, 1, 2, 1, 1, 0, ?, ?)`).run(uid, 6 * H, 4 * H, Date.now(), Date.now());
  await village(); await pause(600); await page.screenshot({ path: `${SHOTS}/o241-carte-pousse.png` });
  set('water_given = water_needed, grown_ms = grow_ms, since_ms = ?', Date.now()); await village(); await pause(600); await page.screenshot({ path: `${SHOTS}/o241-carte-adulte.png` });
  set('since_ms = ?', Date.now() - 9 * H); await village(); await pause(600); await page.screenshot({ path: `${SHOTS}/o241-carte-mure.png` }); await crops(); t = await sheet(); check('vue Cultures : deux vergers mûrs', (t.match(/Fruits mûrs/g) || []).length === 2, t); await shots('cultures');
  await page.locator('.vil-or-row', { hasText: 'Éclatier' }).click(); await pause(250); check('fruits mûrs : pas de retrait proposé', await page.locator('.vil-or-remove').count() === 0); await page.locator('.vil-or-harvest').dblclick(); await page.waitForSelector('.vil-crop-gain'); t = await sheet();
  check('récolte unique, plante conservée', own('fruit_eclat') >= 1 && own('fruit_eclat') <= 2 && db.prepare("SELECT cycles FROM village_orchards WHERE user_id = ? AND plant = 'eclatier'").get(uid).cycles === 1 && /Fruits en pousse/.test(t) && /reste en place/.test(t), t); await shots('recolte');
  // Usages
  put('fruit_eclat', 4); put('charbon', 20); put('nebelique', 3); put('herbes', 3); await village(); await page.evaluate(() => DigVillage.goTo('alchimie')); await page.waitForSelector('.vil-alch-kind'); await page.locator('.vil-alch-kind button', { hasText: 'Du verger' }).first().click(); await pause(200); check('atelier : fruit nommé', /Fruit d'éclat/.test(await page.innerText('.vil-bscreen'))); await shots('alchimie', '.vil-bscreen');
  await village(); await page.evaluate(() => DigVillage.goTo('composteur')); await page.waitForSelector('.vil-cp-act'); await page.locator('.vil-alch-kind button', { hasText: 'Nébélique' }).click(); await pause(200); check('composteur : recette du verger, image chargée', await page.evaluate(() => document.querySelector('.vil-bscreen .vil-line img').naturalWidth > 0)); await shots('compost', '.vil-bscreen');
  // Retrait
  await village(); await crops(); await page.locator('.vil-or-row', { hasText: 'Éclatier' }).click(); await pause(200); await page.click('.vil-or-remove'); await pause(150); check('retrait : perte et terrain gardé annoncés', /perdues/.test(await page.innerText('.vil-confirm')) && /reste à toi/.test(await page.innerText('.vil-confirm'))); await page.screenshot({ path: `${SHOTS}/o241-retrait-390.png` }); await yes(); check('retiré, terrain conservé', db.prepare("SELECT ended_ms FROM village_orchards WHERE user_id = ? AND plant = 'eclatier'").get(uid).ended_ms > 0 && db.prepare('SELECT COUNT(*) n FROM village_parcels WHERE user_id = ?').get(uid).n === 6);
  // Langues, 320 px
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of [['en', /Ripe fruit/], ['nl', /Rijpe vruchten/], ['es', /Frutos maduros/], ['it', /Frutti maturi/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(); await row(); t = await sheet(); check(`${l} : textes traduits`, re.test(t) && !/Récolt|Fruits mûrs/.test(t), t);
    check(`${l} 320 : aucun débordement`, !await page.evaluate(() => [...document.querySelectorAll('.vil-sheet *')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1))); await page.screenshot({ path: `${SHOTS}/o241-fiche-${l}-320.png` }); }
  // Essai rapide complet
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.setViewportSize({ width: 390, height: 844 }); const before = JSON.stringify([db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM village_orchards').all()]);
  await boot(); const t0 = Date.now(); await page.evaluate(() => DigActivityTrials.open('orchard')); const main = '.wc-go:visible'; for (const k of ['terrain', 'graine', 'eau', 'fruits1', 'fruits2']) { await page.waitForSelector(main, { timeout: 60_000 }); await page.screenshot({ path: `${SHOTS}/o241-essai-${k}.png` }); await page.locator(main).first().click(); await pause(400); }
  await page.waitForSelector('.fyd-loot'); const sec = Math.round((Date.now() - t0) / 1000); check(`essai rapide joué en ${sec} s, plante toujours là`, sec < 120 && /toujours là/.test(await page.innerText('.fyd-card'))); await page.screenshot({ path: `${SHOTS}/o241-essai-fin.png` });
  check('essai : stock et verger réels inchangés', JSON.stringify([db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM village_orchards').all()]) === before);
  check('aucune erreur de page ni image absente', !errors.length, errors.join(' | '));
  await browser.close(); db.close(); console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.length - bad}/${results.length}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
