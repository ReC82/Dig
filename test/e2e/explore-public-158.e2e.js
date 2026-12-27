/**
 * (Barème public d'avant #205 : 2 h, ⚡40. Le parcours actuel des sorties de 30 min est expeditions-30min-205.e2e.js.)
 * Parcours Chromium réel #158 — expéditions PUBLIQUES de 2 h et cumul de recette clarifié (serveur de TEST seulement, base
 * neuve, décisions appliquées au démarrage : recette ouverte, expéditions publiques ouvertes 2 h / ⚡40 / bois 4–8).
 *  - un compte avec un Digling public (Taupyre) et le Digling de recette (Opalisse, butin historique pierre ×3 + bois ×14) ;
 *  - Digling public : « Partir · 2 h · ⚡40 », départ, retour, « Récupérer », message « ajouté à ton inventaire », bois
 *    réellement crédité une fois (double clic) ;
 *  - Digling de recette : « Dernier butin de recette », « Cumul de tes recettes » (bois seul) et ligne « Anciennes recettes »
 *    (pierre) séparée ;
 *  - captures 320 / 390 / 1280, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3157 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3157 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/explore-public-158.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3157';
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
  for (const key of ['inventory', 'village']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #158' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
  const shots = async (name, sel) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await pause(350);
      await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'start' }), sel);
      await pause(150);
      await page.screenshot({ path: `${SHOTS}/explore158p-${name}-${tag}.png`, fullPage: false });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await page.goto(BASE + '/');
  const reg = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'mineur158', email: 'mineur158@example.invalid', password: 'secret123' }) })).status);
  check('inscription', reg === 200, String(reg));
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await pause(800);
  const uid = db.prepare("SELECT id FROM users WHERE username = 'mineur158'").get().id;
  const s = JSON.parse(db.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data);
  check('décision appliquée : publiques ouvertes 120 min ⚡40 +20/h, Lisière bois 4–8', s.normal.enabled === true && s.normal.durationMinutes === 120 && s.normal.staminaCost === 40
    && s.normal.staminaRegenPerHour === 20 && JSON.stringify(s.zones[0].rewards) === '[{"item":"bois","min":4,"max":8}]', JSON.stringify(s.normal));
  // Deux Diglings éclos (base de TEST) : public (Taupyre) et de recette (Opalisse, avec un butin historique de recette)
  const ins = (species, test) => {
    const egg = crypto.randomUUID(), cu = crypto.randomUUID();
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
      VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?, ?)`).run(egg, test ? 'recette' : 'parrains', species, test ? 1 : 2, uid, uid, cu, test ? 1 : 0);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 1, ?, ?, ?, ?, ?, ?, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, egg, test ? 'recette' : 'parrains', species, test ? 1 : 2, uid, uid, test ? 1 : 0);
    return cu;
  };
  let pubCr, testCr;
  try { pubCr = ins('taupyre', false); testCr = ins('opalisse', true); } catch (e) { check('insertion des Diglings', false, e.message); }
  const now = Date.now();
  const xid = Number(db.prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, status, started_ms, ends_ms, stamina_cost, loot, params, claimed_ms)
    VALUES (?, ?, ?, 1, 'lisiere', 'claimed', ?, ?, 30, '{"bois":6}', '{"mode":"test"}', ?)`).run(crypto.randomUUID(), uid, testCr, now - 40 * 60_000, now - 10 * 60_000, now - 9 * 60_000).lastInsertRowid);
  db.prepare("INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (?, 9001, 'bois', 14, 1, 0), (?, 9001, 'pierre', 3, 1, 0), (?, ?, 'bois', 6, 1, 0)").run(uid, uid, uid, xid);

  const openCreatures = async () => {
    await page.evaluate(() => switchView('collection'));
    await pause(600);
    await page.evaluate(async () => { await DigCreatures.load(); });
    const inv = page.locator('button', { hasText: '🎒' }).first();
    if (await inv.count()) await inv.click().catch(() => null);
    await pause(500);
    await page.locator('.mon-tab', { hasText: 'Diglings' }).click();
    await page.waitForSelector('.crx', { timeout: 8000 });
    await pause(600);
  };
  await openCreatures();
  // Recette : dernier butin / cumul / anciennes ressources de mine
  let st = await page.evaluate(() => {
    const box = document.querySelector('.crx.is-test');
    return box && { last: (box.querySelector('.crx-last') || {}).textContent, tot: (box.querySelector('.crx-testloot') || {}).textContent,
      old: (box.querySelector('.crx-testlegacy') || {}).textContent };
  });
  check('recette : dernier butin, cumul (bois seul) et anciennes recettes (pierre) séparés', !!st && /Dernier butin de recette/.test(st.last) && /Bois ×6/.test(st.last)
    && /Cumul/.test(st.tot) && /Bois ×20/.test(st.tot) && !/Pierre/i.test(st.tot) && /Anciennes recettes/.test(st.old) && /×3/.test(st.old), JSON.stringify(st));
  await shots('recette-cumul', '.crx.is-test');
  // Public : zone, 2 h, ⚡40
  st = await page.evaluate(() => {
    const box = [...document.querySelectorAll('.crx')].find(b => !b.classList.contains('is-test') && !b.classList.contains('is-givre'));
    return box && { go: box.querySelector('.crx-go').textContent, loot: box.querySelector('.crx-loot').textContent, img: !!box.querySelector('.crx-res-img'), tag: !!box.querySelector('.cri-tag') };
  });
  check('public : « Partir · 2 h · ⚡40 », bois 4–8 illustré, sans étiquette recette', !!st && /2 h/.test(st.go) && /⚡40/.test(st.go) && /Bois 4–8/.test(st.loot) && st.img && !st.tag, JSON.stringify(st));
  await page.evaluate(() => { const b = [...document.querySelectorAll('.crx')].find(x => !x.classList.contains('is-test')); b && b.classList.add('e2e-pub'); });
  await shots('public-zones', '.e2e-pub');
  const go = page.locator('.e2e-pub .crx-go').first();
  await Promise.all([go.click(), go.click({ timeout: 1500 }).catch(() => null)]);
  await pause(1500);
  const nPub = db.prepare('SELECT COUNT(*) n FROM creature_explorations WHERE test = 0').get().n;
  check('double clic sur « Partir » : une seule expédition publique', nPub === 1, String(nPub));
  await page.evaluate(() => { const b = [...document.querySelectorAll('.crx')].find(x => x.querySelector('.crx-live')); b && b.classList.add('e2e-pub'); });
  st = await page.evaluate(() => ({ left: (document.querySelector('.e2e-pub .crx-left') || {}).textContent }));
  check('départ : retour dans ~2 h', /Retour dans (1 h 59|2 h)/.test(st.left || ''), JSON.stringify(st));
  await shots('public-depart', '.e2e-pub');
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  db.prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE status = 'away' AND test = 0").run(121 * 60_000, 121 * 60_000);
  await openCreatures();
  await page.waitForSelector('.crx-claim', { timeout: 8000 });
  const stock0 = db.prepare("SELECT COALESCE(SUM(qty),0) n FROM inventory_stock WHERE user_id = ? AND item = 'bois'").get(uid).n;
  const cl = page.locator('.crx-claim').first();
  await Promise.all([cl.click(), cl.click({ timeout: 1500 }).catch(() => null)]);
  await pause(1500);
  const stock1 = db.prepare("SELECT COALESCE(SUM(qty),0) n FROM inventory_stock WHERE user_id = ? AND item = 'bois'").get(uid).n;
  const loot = JSON.parse(db.prepare("SELECT loot FROM creature_explorations WHERE test = 0").get().loot);
  st = await page.evaluate(() => ({ msg: [...document.querySelectorAll('.crx .cri-msg')].map(m => m.textContent).join(' | ') }));
  check('récupération : bois crédité une seule fois, message « ajouté à ton inventaire »', stock1 - stock0 === loot.bois && loot.bois >= 4 && loot.bois <= 8 && /ajouté à ton inventaire/.test(st.msg),
    JSON.stringify({ stock0, stock1, loot, st }));
  await page.evaluate(() => { const m = document.querySelector('.crx .cri-msg'); m && m.closest('.crx').classList.add('e2e-pub2'); });
  await shots('public-butin', '.e2e-pub2');
  // Inventaire : le bois apparaît avec son icône
  await page.locator('.mon-tab').first().click().catch(() => null);
  await pause(800);
  const invImg = await page.evaluate(() => [...document.querySelectorAll('img')].some(i => /resources\/v1\/bois-128/.test(i.src)));
  check('inventaire : bois affiché avec son icône IA', invImg);
  await shots('inventaire', '.mon-pane, .cr-pane, main');
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
