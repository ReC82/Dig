/**
 * Parcours Chromium réels du ticket #180 (paliers du bâtiment Forge), 320×640, 390×844 et PC 1280×900, serveur de
 * TEST seulement : paliers ouverts sur la base de test → ligne « Forge niv. 1 · branches jusqu'à », filtre par rareté,
 * Pierre/Charbon (historiques) + Grès ouverts, autres branches en lignes verrouillées compactes « 🔒 Forge niveau N » ;
 * amélioration du bâtiment au niveau 2 depuis l'écran (recette, confirmation, travaux) ; fin forcée en base de test →
 * Granite/Fer/Quartz/Obsidienne déverrouillés ; filtre « Peu commun ». Captures dans DIG_E2E_SHOTS.
 *
 *   NODE_ENV=test DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/forge-tiers-180.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.HOME + '/.cache/ms-playwright';
const _dirs = fs.readdirSync(PW).sort();
const _full = _dirs.filter(d => d.startsWith('chromium-')).pop();
const _shell = _dirs.filter(d => d.startsWith('chromium_headless_shell-')).pop();
const CHROME = _full ? `${PW}/${_full}/chrome-linux64/chrome` : `${PW}/${_shell}/chrome-headless-shell-linux64/chrome-headless-shell`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const STOCK = { pierre: 5000, gres: 2000, charbon: 2000, granite: 2000, minerai_fer: 2000, minerai_or: 500, terre_meuble: 200, argile: 200, quartz: 100, obsidienne: 100 };
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined });

(async () => {
  for (const key of ['inventory', 'village']) {
    const r0 = await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #180' });
    if (!r0.ok) throw new Error(`drapeau ${key} : ${r0.status}`);
  }
  await admin('PUT', '/api/admin/village/catalog/forge', { status: 'active' });
  await admin('PUT', '/api/admin/village/levels/forge.pierre', { mode: 'on' });
  const rt = await admin('PUT', '/api/admin/village', { forgeTiersMode: 'on' });
  check('admin', 'paliers ouverts sur la base de test', rt.ok, String(rt.status));
  const av = await (await admin('GET', '/api/admin/village')).json();
  check('admin', 'jeux de recettes listés (v1 actif sur Pierre/Charbon, v2 sur les nouvelles)',
    av.forgeRecipeSets && av.forgeRecipeSets.tracks.find(t => t.id === 'pierre').matches === 'v1-136' && av.forgeRecipeSets.tracks.find(t => t.id === 'granite').matches === 'v2-direct-180');
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: CHROME });
  for (const [w, h, tag] of [[320, 640, 'm320'], [390, 844, 'm390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const user = `fg180${tag}${Date.now() % 100000}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
    await pause(800);
    await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
    for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
    const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
    const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
    for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }], ['/api/village/build', { type: 'forge', x: 16, y: 12 }]]) {
      const r = await pay(p, b);
      check(tag, `préparation ${p}`, r.ok, JSON.stringify(r));
    }
    const rg = await pay('/api/village/forge', { track: 'granite' });
    check(tag, 'granite refusé avant le niveau 2 (forge_tier)', !rg.ok && rg.code === 'forge_tier', JSON.stringify(rg));
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(800);
    const fid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'forge').id);
    const openForge = async () => {
      await page.evaluate(id => DigVillage._test.openScreen(id), fid);
      await page.waitForSelector('.vil-branch', { timeout: 5000 });
      await pause(700);
    };
    await openForge();
    const read = () => page.evaluate(() => {
      const s = document.querySelector('.vil-bscreen');
      return { tier: (s.querySelector('.vil-forge-tier') || {}).textContent || '', chips: [...s.querySelectorAll('.vil-fchip')].map(e => e.textContent),
        cards: [...s.querySelectorAll('.vil-branch .vil-branch-name b')].map(e => e.textContent), locked: [...s.querySelectorAll('.vil-locked-h')].map(e => e.textContent),
        up: [...s.querySelectorAll('button')].filter(b => /Améliorer/.test(b.textContent)).map(b => ({ t: b.textContent, d: b.disabled })),
        txt: s.textContent.replace(/\s+/g, ' '), overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
    });
    let f = await read();
    check(tag, 'ligne de palier « Forge niv. 1 »', /Forge niv\. 1 · branches jusqu'à : Commun/.test(f.tier), f.tier);
    check(tag, 'filtre par rareté (Toutes + 5 raretés)', f.chips.length === 6 && /^Toutes/.test(f.chips[0]), f.chips.join(' | '));
    check(tag, 'cartes ouvertes : Pierre, Charbon, Grès', f.cards.length === 3, f.cards.join(' | '));
    check(tag, 'branches verrouillées groupées par niveau requis (2→5)', f.locked.join('|') === '🔒 Forge niveau 2|🔒 Forge niveau 3|🔒 Forge niveau 4|🔒 Forge niveau 5', f.locked.join('|'));
    check(tag, 'amélioration du bâtiment proposée (niveau 2, ouvre les peu communes)', f.up.length === 1 && !f.up[0].d && /ouvre les branches peu communes/.test(f.txt), JSON.stringify(f.up));
    check(tag, 'pas de défilement horizontal', !f.overflow);
    await page.screenshot({ path: `${SHOTS}/forge180-${tag}-1-paliers.png`, fullPage: false });
    await page.evaluate(() => { const u = [...document.querySelectorAll('.vil-bscreen .vil-sec-h')].find(e => /Amélioration/.test(e.textContent)); if (u) u.scrollIntoView(); });
    await pause(300);
    await page.screenshot({ path: `${SHOTS}/forge180-${tag}-2-amelioration.png`, fullPage: false });
    // Amélioration du bâtiment depuis l'écran
    await page.locator('.vil-bscreen button', { hasText: 'Améliorer' }).first().click();
    await page.waitForSelector('.vil-modal'); await pause(450);
    const m = await page.locator('.vil-modal').innerText();
    check(tag, 'fenêtre réelle : 5 ressources, durée réelle, aucun texte de recette', await page.locator('.vil-modal .vil-line.is-ok').count() === 5 && /6 h/.test(m) && !/test|gratuit/i.test(m), m);
    await page.screenshot({ path: `${SHOTS}/forge180-${tag}-2b-fenetre-reelle.png` });
    // Stock tombé à 0 entre-temps (autre appareil) : le serveur refuse, message près du bouton, rien n'est lancé
    up.run(uid, 'granite', 0);
    await page.locator('.vil-modal-yes').click(); await pause(1200);
    check(tag, 'ressource disparue : refus du serveur, message dans la section, bouton inactif', await page.locator('.vil-up-sec .vil-msg-err').count() === 1 && await page.locator('.vil-up-go').isDisabled() && db.prepare("SELECT work_target t FROM village_buildings WHERE user_id = ? AND type = 'forge'").get(uid).t === null);
    up.run(uid, 'granite', 2000);
    await page.evaluate(() => DigVillage.goUp()); await page.evaluate(() => { switchView('dig'); switchView('village'); }); await page.waitForSelector('.vil-canvas', { timeout: 10_000 }); await pause(800);
    await openForge();
    await page.locator('.vil-up-go').click(); await pause(450);
    await page.locator('.vil-modal-yes').click();
    await pause(1500);
    f = await read();
    check(tag, 'travaux du bâtiment lancés', /Travaux|travaux/.test(f.txt) && f.up.length === 0, f.txt.slice(0, 160));
    db.prepare("UPDATE village_buildings SET work_ends_ms = ? WHERE user_id = ? AND scope = 'real' AND type = 'forge'").run(Date.now() - 1000, uid);
    await page.click('.vil-top .vil-scr-back');
    await page.waitForSelector('.vil-canvas:not([hidden])');
    await page.evaluate(() => switchView('dig'));
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(800);
    await openForge();
    f = await read();
    check(tag, 'après travaux : Forge niv. 2, peu communes ouvertes', /Forge niv\. 2 · branches jusqu'à : Peu commun/.test(f.tier) && f.cards.length === 7, `${f.tier} / ${f.cards.join(', ')}`);
    await page.locator('.vil-fchip', { hasText: 'Peu commun' }).click();
    await pause(400);
    f = await read();
    check(tag, 'filtre « Peu commun » : 5 branches (Charbon historique compris)', f.cards.length === 5 && f.locked.length === 0, f.cards.join(', '));
    await page.screenshot({ path: `${SHOTS}/forge180-${tag}-3-peu-commun.png`, fullPage: false });
    check(tag, 'aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  db.close();
  await admin('PUT', '/api/admin/village', { forgeTiersMode: 'off' });
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
