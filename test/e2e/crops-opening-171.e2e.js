/**
 * (Barème public d'avant #205 : 2 h, ⚡40. Le parcours actuel des sorties de 30 min est expeditions-30min-205.e2e.js.)
 * Parcours Chromium réel #170/#171/#172 — ouverture publique (GO du 26/12/2026), serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES :
 * sans graine → « Voir mes Diglings » → expédition 2 h → graine → puits payé → seau → plantation → arrosage → récolte → inventaire réel ;
 * double clic, second appareil, 320 / 390 / PC, 4 langues, aucun reste de recette, panel.
 *
 *   RATE_PROFILE_MAX=600 DIG_HOLIDAY_GIFT=0 DB_FILE=test-171.sqlite PORT=3171 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3171 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/crops-opening-171.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3171';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [];
  const explore = () => JSON.parse(db.prepare('SELECT data FROM creature_explore_settings').get().data);
  check('démarrage : cultures, puits et butins naturels ouverts ensemble', db.prepare("SELECT mode FROM preview_features WHERE feature_key = 'crops'").get()?.mode === 'public' && explore().forage.public.enabled === true);
  const browser = await chromium.launch({ executablePath: EXE });
  const init = async ctx => {
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await init(ctx);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/');
  const name = `cul${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  put('pierre', 45); put('argile', 15);
  const egg = crypto.randomUUID(), cu = crypto.randomUUID();
  db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
    VALUES (?, 'real', 0, 'fossile_nature', 'fougerol', 1, 'admin', ?, ?, 'hatched', ?, 0)`).run(egg, uid, uid, cu);
  db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'fossile_nature', 'fougerol', 1, ?, ?, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(cu, egg, uid, uid);
  // Chance de graine à 100 % : seule la fréquence change (réglage du panel), le parcours reste celui des joueurs
  const adm = (m, u, b) => fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: b ? JSON.stringify(b) : undefined }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
  check('panel : barème public réglable', (await adm('PUT', '/api/admin/creatures/explore', { forage: { public: { seedChancePct: 100 } } })).status === 200);

  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const coins = () => Math.floor(JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents / 100);
  const home = async (p = page) => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(400); };
  const village = async (p = page) => { await home(p); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(600); };
  const sheet = (p = page) => p.evaluate(() => document.querySelector('.vil-sheet').innerText);
  const screen = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const crop = async () => { await village(); await page.click('.vil-crops-open'); await pause(250); await page.click('.vil-crop-row:not(.vil-well-row)'); await pause(300); };
  const clean = t => !/🧪|[Rr]ecette|de test|undefined|×60/.test(t);
  const shots = async n => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${n} ${tag} : aucun débordement`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.vil-sheet button, .vil-bscreen button')].some(b => b.getBoundingClientRect().right > innerWidth + 1))));
      await page.screenshot({ path: `${SHOTS}/cul171-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  await home();
  await page.evaluate(async () => { GameState.coinsCents = 600_000; renderStats(); Save.save(); await _syncToCloud(); });

  // ── Sans graine : où en trouver, chemin vers les Diglings ──
  await village(); await page.click('.vil-crops-open'); await pause(300);
  check('vue Cultures réelle, sans mention de recette', clean(await sheet()) && /2 parcelle/.test(await sheet()), await sheet());
  await shots('vue-vide');
  await page.locator('.vil-sheet .vil-btn-wide').last().click(); await pause(400);
  const t0 = await sheet();
  check('sans graine : lieux indiqués, durées réelles, rien à planter', /Lisière des bois · Rives du lac/.test(t0) && /4 h/.test(t0) && /24 h/.test(t0) && clean(t0) && await page.locator('.vil-crop-list button:enabled').count() === 0, t0);
  await shots('sans-graine');
  await page.locator('.vil-crop-tip button').click(); await pause(900);
  check('bouton : liste des Diglings', /Fougerol/.test(await screen()), (await screen()).slice(0, 300));
  await page.screenshot({ path: `${SHOTS}/cul171-diglings-390.png` });

  // ── Expédition publique (API du joueur ; l'écran est couvert par #170), retour avancé en base de TEST ──
  const post = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId, ...b }) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [u, b]);
  const go = await post(page, '/api/creatures/explore', { creatureUuid: cu, zoneId: 'lisiere' });
  check('expédition de 2 h partie', go.status === 200 && db.prepare('SELECT ends_ms - started_ms d FROM creature_explorations').get()?.d === 7_200_000, JSON.stringify(go));
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  db.prepare('UPDATE creature_explorations SET started_ms = started_ms - 7260000, ends_ms = ends_ms - 7260000').run();
  const cl = await Promise.all([post(page, '/api/creatures/explore/claim', { creatureUuid: cu }), post(page, '/api/creatures/explore/claim', { creatureUuid: cu })]);
  check('butin : une seule récupération, une seule graine réelle', cl.map(r => r.status).sort().join() === '200,409' && own('graine_ble') + own('graine_roncier') === 1 && own('bois') >= 4, JSON.stringify(cl.map(r => r.status)));
  put('graine_ble', 1); put('graine_roncier', 0);   // culture courte pour la suite

  // ── Puits : payé une fois ──
  await village(); await page.click('.vil-crops-open'); await pause(250); await page.click('.vil-well-row'); await pause(400);
  const wc = await page.locator('.vil-cat-detail[data-type="puits"]').innerText();
  check('puits : coût affiché', /5\s?000/.test(wc) && /Pierre[\s\S]*\/ 40/.test(wc) && clean(wc), wc);
  await page.screenshot({ path: `${SHOTS}/cul171-puits-cout-390.png` });
  const c0 = coins(), rq = crypto.randomBytes(12).toString('hex');
  const built = await page.evaluate(q => Promise.all([0, 1].map(() => _villagePay('/api/village/build', { type: 'puits', x: 16, y: 12, requestId: q }).then(x => !!x?.ok))), rq);
  check('puits construit : 5 000 pièces, 40 pierre, 15 argile, une seule fois', built[0] && c0 - coins() === 5000 && own('pierre') === 5 && own('argile') === 0 && db.prepare("SELECT COUNT(*) n FROM village_buildings WHERE user_id = ? AND type = 'puits' AND state IS NULL").get(uid).n === 1, JSON.stringify([built, c0, coins(), own('pierre')]));

  // ── Plantation, soif, seau ──
  await village(); await page.click('.vil-crops-open'); await pause(250); await page.locator('.vil-sheet .vil-btn-wide').last().click(); await pause(300);
  await shots('graines');
  await page.locator('.vil-crop-list button:enabled').first().click(); await pause(200);
  await page.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(900);
  check('double clic : une culture, une graine débitée', own('graine_ble') === 0 && db.prepare('SELECT COUNT(*) n FROM village_crops').get().n === 1);
  await page.locator('.vil-well-go').click(); await pause(700);
  check('écran du puits réel', clean(await page.evaluate(() => document.querySelector('.vil-bscreen').textContent)) && /30 min/.test(await screen()), (await screen()).slice(0, 300));
  await page.locator('.vil-well-act').dblclick(); await pause(1200);
  check('un seul seau descendu, 30 min', db.prepare('SELECT COUNT(*) n, MAX(ready_ms - started_ms) d FROM village_wells').get().n === 1 && db.prepare('SELECT ready_ms - started_ms d FROM village_wells').get().d === 1_800_000);
  await shots('puits');
  db.prepare('UPDATE village_wells SET started_ms = started_ms - 1800000, ready_ms = ready_ms - 1800000').run();
  await village(); await page.click('.vil-crops-open'); await pause(200); await page.click('.vil-well-row'); await pause(600);
  await page.locator('.vil-well-act').dblclick(); await pause(1500);
  check('seau remonté une seule fois, en stock réel', own('seau_eau') === 1, String(own('seau_eau')));

  // ── Arrosage, pousse hors ligne, second appareil, récolte ──
  await crop(); await page.locator('.vil-crop-acts .vil-btn-primary').click(); await pause(800);
  check('arrosé : un seau débité, environ 4 h', own('seau_eau') === 0 && /En pousse : (3 h 59|4 h)/.test(await sheet()), await sheet());
  await shots('pousse');
  db.prepare('UPDATE village_crops SET since_ms = since_ms - 14400000').run();
  const id = db.prepare('SELECT id FROM village_crops').get().id;
  await crop(); await shots('mure');
  const ctx2 = await browser.newContext({ storageState: await ctx.storageState(), viewport: { width: 1280, height: 900 } }); await init(ctx2);
  const p2 = await ctx2.newPage(); await home(p2);
  const other = await post(p2, '/api/village/crop/harvest', { cropId: id });
  const r2 = await Promise.all([0, 1].map(() => post(page, '/api/village/crop/harvest', { cropId: id })));
  const all = [other, ...r2].map(r => r.status), got = own('ble');
  check('deux appareils : une seule récolte', all.filter(s => s === 200).length === 1 && all.filter(s => s === 409).length === 2 && got >= 3 && got <= 5, `${all} ; blé ${got}`);
  await ctx2.close();
  await village(); await page.click('.vil-crops-open'); await pause(300);
  check('champ conservé, vide (#235)', /Champ vide/.test(await sheet()) && await page.locator('.vil-crop-row:not(.vil-well-row)').count() === 1, await sheet());
  // Inventaire réel : nom et visuel de chaque nouvelle ressource
  put('seau_eau', 2);
  await page.evaluate(async () => { switchView('collection'); }); await pause(500);
  await page.locator('button', { hasText: '🎒' }).first().click().catch(() => null); await pause(900);
  const invTxt = await page.evaluate(() => document.querySelector('#view-collection')?.innerText || document.body.innerText);
  check('inventaire : blé et seau d\'eau nommés', /Blé/.test(invTxt) && /Seau d'eau/.test(invTxt), invTxt.slice(0, 500));
  await page.screenshot({ path: `${SHOTS}/cul171-inventaire-390.png` });

  // ── Langues ──
  await page.setViewportSize({ width: 320, height: 640 }); await village(); await page.click('.vil-crops-open'); await pause(200); await page.locator('.vil-sheet .vil-btn-wide').last().click(); await pause(300);
  for (const [l, re] of Object.entries({ en: /See my Diglings[\s\S]*Woodland edge/, nl: /Mijn Diglings bekijken[\s\S]*Bosrand/, es: /Ver mis Diglings[\s\S]*Linde del bosque/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(400);
    check(`langue ${l}`, re.test(await sheet()) && !/undefined/.test(await sheet()), await sheet());
    await page.screenshot({ path: `${SHOTS}/cul171-${l}-320.png` });
  }
  check('aucun stock de recette créé', db.prepare("SELECT COUNT(*) n FROM preview_sandbox_stock WHERE feature_key = 'crops'").get().n === 0);

  // ── Panel ──
  const ac = await browser.newContext({ viewport: { width: 1280, height: 900 } }), ap = await ac.newPage(); ap.setDefaultTimeout(8000);
  await ap.goto(`${BASE}/admin/`); await ap.fill('#secret-input', process.env.DIG_E2E_ADMIN); await ap.click('#secret-btn');
  await ap.waitForSelector('#admin-app:not(.hidden)'); await ap.evaluate(() => { location.hash = '#village/crops'; }); await ap.waitForSelector('#crp-rows tr');
  check('panel : statut réel', /PUBLIC — réel/.test(await ap.textContent('#crp-status')), await ap.textContent('#crp-status'));
  await ap.screenshot({ path: `${SHOTS}/cul171-panel-pc.png` });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
