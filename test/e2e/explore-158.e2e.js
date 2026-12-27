/**
 * Parcours Chromium réel du ticket #158 (serveur de TEST seulement, base neuve, décisions appliquées au démarrage) :
 *  - compte de recette « lody » (ID 1), œuf expérimental attribué par le panel, créature de recette éclose (insérée dans la
 *    base de TEST : l'éclosion elle-même est couverte par #157) ;
 *  - exploration FERMÉE avant le GO (fiche sans bloc d'exploration) ; ouverture par le panel (GO + note) ;
 *  - fiche : zones illustrées, départ, phases animées (départ / exploration / retour / rentrée), récupération du butin de
 *    recette (non crédité, inventaire réel intact), double clic sans double butin, fatigue ;
 *  - captures 320 / 390 / 1280 de chaque état, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/explore-158.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

(async () => {
  for (const key of ['inventory', 'village']) {
    const r0 = await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #158' });
    if (r0.status !== 200) throw new Error(`drapeau ${key} : ${r0.status}`);
  }
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
  const toCard = async () => { await page.evaluate(() => document.querySelector('.crx, .cr-creature')?.scrollIntoView({ block: 'start' })); };
  const shots = async name => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await pause(350);
      await toCard();
      await pause(150);
      await page.screenshot({ path: `${SHOTS}/explore158-${name}-${tag}.png`, fullPage: false });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await page.goto(BASE + '/');
  const reg = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'lody', email: 'lody@example.invalid', password: 'secret123' }) })).status);
  check('inscription du compte de recette « lody »', reg === 200, String(reg));
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await pause(800);
  const uid = db.prepare("SELECT id FROM users WHERE username = 'lody'").get().id;
  check('compte de recette = ID 1', uid === 1, String(uid));
  db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (1, 'pierre', 100, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = 100").run();
  const g = await admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO', attempt: 0 });
  check('panel : œuf expérimental attribué', g.status === 200 && g.body.egg && g.body.egg.test);
  const cu = crypto.randomUUID();
  db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 1, ?, 'recette', 'opalisse', 1, 1, 1, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":["boule_opale"],"passive":["ecailles_irisees"]}', 100, 100, 1)`).run(cu, g.body.egg.uuid);
  db.prepare("UPDATE creature_eggs SET status = 'hatched', creature_uuid = ? WHERE uuid = ?").run(cu, g.body.egg.uuid);

  const openCreatures = async () => {
    await page.evaluate(() => switchView('collection'));
    await pause(600);
    await page.evaluate(async () => { await DigCreatures.load(); });
    const inv = page.locator('button', { hasText: '🎒' }).first();
    if (await inv.count()) await inv.click().catch(() => null);
    await pause(500);
    await page.locator('.mon-tab', { hasText: 'Diglings' }).click();
    await page.waitForSelector('.cr-creature', { timeout: 8000 });
    await pause(500);
  };
  await openCreatures();
  let st = await page.evaluate(() => ({ crx: !!document.querySelector('.crx'), soon: /Bientôt/.test(document.querySelector('.cr-pane').textContent) }));
  check('avant le GO : aucun bloc d\'exploration, mention « bientôt »', !st.crx && st.soon, JSON.stringify(st));
  await shots('ferme');
  let r = await admin('PUT', '/api/admin/creatures/explore', { test: { enabled: true }, go: 'GO', note: 'e2e : éclosion confirmée' });
  check('panel : exploration de recette ouverte (GO + note)', r.status === 200 && r.body.exploration.settings.test.enabled);
  await openCreatures();
  await page.waitForSelector('.crx-zone', { timeout: 8000 });
  await pause(800);
  st = await page.evaluate(() => ({ zones: document.querySelectorAll('.crx-zone').length, thumbs: [...document.querySelectorAll('.crx-thumb')].map(t => /zones\/v1/.test(t.style.backgroundImage)),
    loot: document.querySelector('.crx-loot').textContent, go: document.querySelector('.crx-go').textContent, tag: document.querySelector('.crx .cri-tag').textContent }));
  check('fiche : 2 zones illustrées, butin possible, coût et durée', st.zones === 2 && st.thumbs.every(Boolean) && /Bois/.test(st.loot) && /30 min/.test(st.go) && /⚡30/.test(st.go), JSON.stringify(st));
  await shots('zones');
  const go = page.locator('.crx-go').first();
  await Promise.all([go.click(), go.click({ timeout: 1500 }).catch(() => null)]);
  await page.waitForSelector('.crx-live', { timeout: 8000 });
  await pause(700);
  const nExp = db.prepare('SELECT COUNT(*) n FROM creature_explorations').get().n;
  check('double clic sur « Partir » : une seule exploration', nExp === 1, String(nExp));
  st = await page.evaluate(() => ({ state: document.querySelector('.crx-state').textContent, left: document.querySelector('.crx-left').textContent, sc: document.querySelector('.crx-scene').className,
    bg: /lisiere-640/.test(document.querySelector('.crx-scene').style.backgroundImage), walker: !!document.querySelector('.crx-walker img'), sta: document.querySelector('.cr-creature .cr-line').textContent }));
  check('départ : scène illustrée, créature animée, retour dans ~30 min, stamina 70', /En chemin/.test(st.state) && /is-depart/.test(st.sc) && st.bg && st.walker && /Retour dans (29|30) min/.test(st.left) && /70 \/ 100/.test(st.sta), JSON.stringify(st));
  await shots('depart');
  const shift = ms => { db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen'); db.prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE status = 'away'").run(ms, ms); };
  shift(12 * 60_000);
  await openCreatures(); await page.waitForSelector('.crx-live'); await pause(1300);
  st = await page.evaluate(() => ({ state: document.querySelector('.crx-state').textContent, sc: document.querySelector('.crx-scene').className }));
  check('exploration : « Explore Lisière des bois »', /Explore Lisière des bois/.test(st.state) && /is-explore/.test(st.sc), JSON.stringify(st));
  await shots('explore');
  shift(16 * 60_000);
  await openCreatures(); await page.waitForSelector('.crx-live'); await pause(1300);
  st = await page.evaluate(() => ({ state: document.querySelector('.crx-state').textContent, sc: document.querySelector('.crx-scene').className }));
  check('retour : « Sur le retour… »', /retour/.test(st.state) && /is-return/.test(st.sc), JSON.stringify(st));
  await shots('retour');
  // Retour dans 3 s (base de TEST), relu par la fiche : le compte à rebours passe seul à « rentrée » et relit le serveur
  const endsMs = db.prepare("SELECT ends_ms FROM creature_explorations WHERE status = 'away'").get().ends_ms;
  shift(endsMs - (Date.now() + 3000));
  await openCreatures(); await page.waitForSelector('.crx-live');
  await pause(5000);
  await page.waitForSelector('.crx-claim', { timeout: 8000 });
  st = await page.evaluate(() => ({ state: document.querySelector('.crx-state').textContent, btn: document.querySelector('.crx-claim').textContent }));
  check('rentrée : bouton « Récupérer le butin » sans recharger la page', /Rentrée/.test(st.state) && /Récupérer/.test(st.btn), JSON.stringify(st));
  await shots('rentree');
  const stock0 = db.prepare("SELECT COALESCE(SUM(qty),0) n FROM inventory_stock WHERE user_id = 1").get().n;
  const cl = page.locator('.crx-claim');
  await Promise.all([cl.click(), cl.click({ timeout: 1500 }).catch(() => null)]);
  await page.waitForSelector('.crx-zone', { timeout: 8000 });
  await pause(800);
  const loots = db.prepare('SELECT COUNT(DISTINCT exploration_id) n, SUM(qty) q FROM creature_explore_loot').get();
  const stock1 = db.prepare("SELECT COALESCE(SUM(qty),0) n FROM inventory_stock WHERE user_id = 1").get().n;
  st = await page.evaluate(() => ({ msg: (document.querySelector('.crx .cri-msg') || {}).textContent, tot: (document.querySelector('.crx-testloot') || {}).textContent }));
  check('butin de recette affiché (non crédité), un seul butin malgré le double clic', loots.n === 1 && /non crédité/.test(st.msg || '') && /Bois/.test(st.tot || ''), JSON.stringify({ loots, st }));
  check('inventaire réel intact', stock0 === stock1, `${stock0} → ${stock1}`);
  await shots('butin');
  // Fatigue : stamina à 10 → bouton désactivé avec le délai de repos
  db.prepare('UPDATE creatures SET stamina = 10, stamina_ms = ? WHERE uuid = ?').run(Date.now(), cu);
  await openCreatures(); await page.waitForSelector('.crx-zone'); await pause(500);
  st = await page.evaluate(() => ({ tired: (document.querySelector('.crx .is-warn') || {}).textContent, dis: document.querySelector('.crx-go').disabled }));
  check('fatiguée : repos annoncé, départ désactivé', /Repos/.test(st.tired || '') && st.dis, JSON.stringify(st));
  await page.evaluate(() => document.querySelector('.crx details')?.setAttribute('open', ''));
  await shots('fatigue-regles');
  // Langues : EN
  await page.evaluate(() => { I18n.setLang('en'); }); await pause(600);
  await page.evaluate(() => switchView('collection')); await pause(500);
  await page.evaluate(async () => { await DigCreatures.load(); });
  const inv = page.locator('button', { hasText: '🎒' }).first(); if (await inv.count()) await inv.click().catch(() => null);
  await pause(400);
  await page.locator('.mon-tab', { hasText: 'Diglings' }).click();
  await page.waitForSelector('.crx'); await pause(400);
  st = await page.evaluate(() => document.querySelector('.crx').textContent);
  check('anglais : textes de l\'exploration traduits', /Exploration/.test(st) && /Woodland edge/.test(st) && /Resting/.test(st), st.slice(0, 120));
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
