/**
 * Parcours Chromium réels du ticket #136 (recette du 19/12 et GO Forge), PC 1280×900 et smartphone 390×844,
 * serveur de TEST seulement :
 *  - écran Maison : visuel #149 (image, pas l'emoji), niveau visible, UN seul bouton retour, sections hiérarchisées,
 *    emplacement « Niveau 2 — bientôt » sans bouton tant que les niveaux sont inactifs, retour carte (caméra gardée) ;
 *  - couronnes (niveaux actifs) : parcelle de couronne 2 verrouillée avec la raison ;
 *  - Forge (ouverte sur cette base de test) : construction, écran avec image, branches Pierre/Charbon, travail lancé
 *    (compte à rebours), puis fin forcée en base → bonus « 🔨 Forge » reçu par le jeu (+1 sur Pierre seulement).
 *
 *   NODE_ENV=test DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-screens-136.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const STOCK = { pierre: 5000, gres: 2000, charbon: 2000, granite: 2000, minerai_fer: 2000, minerai_or: 500, terre_meuble: 200, argile: 200, quartz: 100, obsidienne: 100 };
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined });

(async () => {
  for (const key of ['inventory', 'village']) {
    const r0 = await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #136' });
    if (!r0.ok) throw new Error(`drapeau ${key} : ${r0.status}`);
  }
  // Point de départ : niveaux de la maison inactifs (écran « bientôt »), même si la décision du 21/12 les a ouverts.
  await admin('PUT', '/api/admin/village/levels/maison', { mode: 'off' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = tag !== 'pc';
    const user = `vil136${tag}${Date.now() % 100000}`;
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
    await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });   // fenêtre d'accueil des duels (#126)
    await pause(800);
    await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
    for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
    const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
    const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code, status: r && r.status }; }, [p, { ...b, requestId: rid() }]);
    for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }]]) {
      const r = await pay(p, b);
      check(tag, `préparation ${p}`, r.ok, JSON.stringify(r));
    }

    // ── Écran Maison (niveaux inactifs = état de la production)
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(1200);
    const cam0 = await page.evaluate(() => DigVillage._test.cam());
    const hid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'house').id);
    await page.evaluate(id => { const v = DigVillage; v._test && v._test.openScreen ? v._test.openScreen(id) : null; }, hid);
    await page.waitForSelector('.vil-bscreen', { timeout: 5000 });
    await pause(900);
    const scr = await page.evaluate(() => {
      const s = document.querySelector('.vil-bscreen');
      const img = s.querySelector('.vil-hero-img');
      return { img: !!img && img.complete && img.naturalWidth > 0 && /house-1-768\.webp/.test(img.src), emoji: !!s.querySelector('.vil-hero-emoji'),
        badge: (s.querySelector('.vil-hero-lv') || {}).textContent, backs: document.querySelectorAll('#view-village .vil-back, #view-village .vil-scr-back').length,
        title: (document.querySelector('.vil-title') || {}).textContent, secs: [...s.querySelectorAll('.vil-sec-h')].map(e => e.textContent),
        soon: (s.querySelector('.vil-sec.is-soon') || {}).textContent || '', upBtn: !![...s.querySelectorAll('button')].find(b => /Améliorer/.test(b.textContent)),
        stats: [...s.querySelectorAll('.vil-stat')].map(e => e.textContent) };
    });
    check(tag, 'maison : vraie image #149 (pas l\'emoji)', scr.img && !scr.emoji, JSON.stringify({ img: scr.img, emoji: scr.emoji }));
    check(tag, 'maison : niveau visible sur le visuel', scr.badge === 'Niv. 1', scr.badge);
    check(tag, 'un seul bouton retour', scr.backs === 1, String(scr.backs));
    check(tag, 'titre = nom du bâtiment', /Maison principale/.test(scr.title || ''), scr.title);
    check(tag, 'sections hiérarchisées (En bref → Mes Diglings → Amélioration)', scr.secs.join('|') === 'En bref|🦎 Mes Diglings|Amélioration', scr.secs.join('|'));
    check(tag, 'emplacement niveau 2 « bientôt » sans bouton', /Niveau 2 — bientôt/.test(scr.soon) && /diagonales/.test(scr.soon) && !scr.upBtn, scr.soon.slice(0, 120));
    check(tag, 'infos parcelles', scr.stats.length === 3 && /Parcelles2/.test(scr.stats[0].replace(/\s/g, '')), scr.stats.join(' / '));
    await page.screenshot({ path: `${SHOTS}/village136-${tag}-maison.png`, fullPage: false });
    await page.click('.vil-top .vil-scr-back');
    await page.waitForSelector('.vil-canvas:not([hidden])');
    await pause(500);
    const cam1 = await page.evaluate(() => DigVillage._test.cam());
    check(tag, 'retour carte : caméra et zoom conservés', JSON.stringify(cam0) === JSON.stringify(cam1), `${JSON.stringify(cam0)} → ${JSON.stringify(cam1)}`);

    // ── Couronnes actives (base de test) : la diagonale (4,4) est verrouillée avec la raison
    await admin('PUT', '/api/admin/village/levels/maison', { mode: 'on' });
    const v = await page.evaluate(async () => (await (await fetch('/api/village')).json()));
    const lk = (v.lockedParcels || []).find(p => p.px === 4 && p.py === 4);
    check(tag, 'couronne 2 verrouillée (maison niv. 2)', !!lk && lk.ring === 2 && lk.needLevel === 2 && v.buyable.every(p => p.ring === 1), JSON.stringify({ lk, buyable: v.buyable }));
    const r44 = await pay('/api/village/parcel', { px: 4, py: 4 });
    check(tag, 'achat couronne 2 refusé (house_level)', !r44.ok && r44.code === 'house_level', JSON.stringify(r44));
    // Niveaux actifs (GO du 21/12) : l'écran Maison propose le niveau 2 avec son coût (500 000 pièces).
    await page.evaluate(() => switchView('dig'));
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(1000);
    await page.evaluate(id => DigVillage._test.openScreen(id), hid);
    await page.waitForSelector('.vil-bscreen', { timeout: 5000 });
    await pause(700);
    const up2 = await page.evaluate(() => {
      const s = document.querySelector('.vil-bscreen');
      return { txt: s.textContent.replace(/\s+/g, ' '), btn: !![...s.querySelectorAll('button')].find(b => /Améliorer/.test(b.textContent)) };
    });
    check(tag, 'maison niv. 2 proposée à 500 000 pièces (niveaux actifs)', up2.btn && /500[\s\u00a0\u202f.,]?000|500 ?k|500K/i.test(up2.txt), up2.txt.slice(0, 200));
    await page.screenshot({ path: `${SHOTS}/village136-${tag}-maison-niv2.png`, fullPage: false });
    await page.click('.vil-top .vil-scr-back');
    await page.waitForSelector('.vil-canvas:not([hidden])');
    await admin('PUT', '/api/admin/village/levels/maison', { mode: 'off' });

    // ── Forge (ouverte sur la base de test seulement)
    await admin('PUT', '/api/admin/village/catalog/forge', { status: 'active' });
    await admin('PUT', '/api/admin/village/levels/forge.pierre', { mode: 'on' });
    const rb = await pay('/api/village/build', { type: 'forge', x: 16, y: 12 });
    check(tag, 'forge construite', rb.ok, JSON.stringify(rb));
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(800);
    const fid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'forge').id);
    await page.evaluate(id => DigVillage._test.openScreen(id), fid);
    await page.waitForSelector('.vil-branch', { timeout: 5000 });
    await pause(900);
    const f = await page.evaluate(() => {
      const s = document.querySelector('.vil-bscreen');
      const img = s.querySelector('.vil-hero-img');
      return { img: !!img && img.naturalWidth > 0 && /forge-1-768\.webp/.test(img.src), branches: [...s.querySelectorAll('.vil-branch')].map(e => e.querySelector('.vil-branch-name').textContent),
        tabs: [...s.querySelectorAll('.vil-tab')].map(e => e.textContent), go: [...s.querySelectorAll('.vil-branch button')].map(b => ({ t: b.textContent, d: b.disabled })) };
    });
    check(tag, 'forge : image générée affichée', f.img);
    check(tag, 'forge : branches Pierre et Charbon, niveau 0/5', f.branches.length === 2 && f.branches.every(t => /0 \/ 5/.test(t)), f.branches.join(' | '));
    check(tag, 'forge : onglet Fonte annoncé (sans fonction)', f.tabs.length === 2 && /bientôt/.test(f.tabs[1]), f.tabs.join(' | '));
    check(tag, 'forge : bouton Forger niveau 1 actif', f.go.length === 2 && f.go.every(b => /Forger le niveau 1/.test(b.t) && !b.d), JSON.stringify(f.go));
    await page.screenshot({ path: `${SHOTS}/village136-${tag}-forge.png`, fullPage: false });
    await page.locator('.vil-branch button').first().click();
    await page.waitForSelector('.vil-confirm');
    await page.locator('.vil-confirm .vil-btn-primary').click();
    await page.waitForSelector('.vil-branch.is-working', { timeout: 8000 });
    await pause(1300);
    const wk = await page.evaluate(() => ({ txt: document.querySelector('.vil-branch.is-working .vil-works-txt').textContent, others: [...document.querySelectorAll('.vil-branch button')].map(b => b.disabled) }));
    check(tag, 'forge : travaux en cours avec compte à rebours', /Forge en cours : niveau 1 dans 3 h 59|niveau 1 dans 4 h/.test(wk.txt), wk.txt);
    check(tag, 'forge : autre branche bloquée pendant le travail', wk.others.length === 1 && wk.others[0] === true, JSON.stringify(wk.others));
    await page.screenshot({ path: `${SHOTS}/village136-${tag}-forge-travaux.png`, fullPage: false });
    // Fin forcée en base de TEST → le jeu reçoit le bonus (le serveur conclut la fin lui-même)
    db.prepare("UPDATE village_tracks SET work_ends_ms = ? WHERE user_id = ? AND scope = 'real'").run(Date.now() - 1000, uid);
    const dmg = await page.evaluate(async () => {
      await _loadSouvenirBonuses();
      const f = GameState.eventBonuses.filter(b => b.source && b.source.forge);
      const cap = GameState.eventBonusCaps.damage;
      return { n: f.length, v: f[0] && f[0].value, pierre: MicroBonus.clickDamage(5, GameState.eventBonuses, { block: { id: 'pierre' }, cap }), charbon: MicroBonus.clickDamage(5, GameState.eventBonuses, { block: { id: 'charbon' }, cap }) };
    });
    check(tag, 'bonus de Forge reçu : +1 sur Pierre seulement', dmg.n === 1 && dmg.v === 1 && dmg.pierre === 6 && dmg.charbon === 5, JSON.stringify(dmg));
    await admin('PUT', '/api/admin/village/levels/forge.pierre', { mode: 'off' });
    await admin('PUT', '/api/admin/village/catalog/forge', { status: 'soon' });
    check(tag, 'aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
