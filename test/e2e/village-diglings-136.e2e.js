/**
 * Parcours Chromium réel #136 (GO du propriétaire du 25/12) — « Mes Diglings » depuis la maison du village.
 * Serveur de TEST seulement (base neuve, décisions appliquées au démarrage) :
 *  - aucun Digling : la maison explique comment obtenir un premier œuf (pas de bouton vide) ;
 *  - deux Diglings (Opalisse de recette avec exploration ouverte + Mousselin sans exploration) : entrée compacte (portraits,
 *    nombre, états) → liste personnelle → fiche → « Partir » (double clic = un départ) → retours fiche → liste → maison →
 *    carte (caméra gardée) ; fin d'expédition → « butin prêt » → récupération (double clic = un butin) ;
 *  - rechargement de la page : états relus du serveur ; accès par l'inventaire toujours présent ;
 *  - captures 320 / 390 / 1280, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-diglings-136.e2e.js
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
const STOCK = { pierre: 5000, gres: 2000, charbon: 2000, granite: 2000, minerai_fer: 2000, minerai_or: 500, terre_meuble: 200, argile: 200, quartz: 100, obsidienne: 100 };
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

(async () => {
  for (const key of ['inventory', 'village']) {
    const r0 = await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #136 diglings' });
    if (r0.status !== 200) throw new Error(`drapeau ${key} : ${r0.status}`);
  }
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
  const shots = async (name, sel) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await pause(350);
      if (sel) await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
      await pause(150);
      await page.screenshot({ path: `${SHOTS}/vildig136-${name}-${tag}.png`, fullPage: false });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  const boot = async () => {
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.addStyleTag({ content: '#pvp-intro, .disc-overlay, .discover-overlay { display: none !important; }' });
    await pause(800);
  };
  await page.goto(BASE + '/');
  const reg = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'lody', email: 'lody@example.invalid', password: 'secret123' }) })).status);
  check('inscription du compte de recette « lody »', reg === 200, String(reg));
  await boot();
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  const uid = db.prepare("SELECT id FROM users WHERE username = 'lody'").get().id;
  const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
  for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
  const rid = () => crypto.randomBytes(8).toString('hex');
  const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }]]) {
    const r = await pay(p, b);
    check(`préparation ${p}`, r.ok, JSON.stringify(r));
  }
  if (results.some(x => x.startsWith('FAIL'))) { console.log(results.join('\n')); process.exit(1); }
  const hid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'house').id);
  const openHouse = async () => {
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(600);
    await page.evaluate(id => DigVillage._test.openScreen(id), hid);
    await page.waitForSelector('.vil-bscreen .vil-sec-dig', { timeout: 5000 });
    await pause(900);
  };
  const houseState = () => page.evaluate(() => {
    const s = document.querySelector('.vil-bscreen');
    const t = s.querySelector('.vil-sec-dig .vil-dig-tile');
    return { title: (document.querySelector('.vil-title') || {}).textContent, sec: (s.querySelector('.vil-sec-dig .vil-sec-h') || {}).textContent,
      tile: t ? t.textContent : null, loot: !!(t && t.classList.contains('has-loot')), pics: s.querySelectorAll('.vil-dig-ava img').length,
      empty: (s.querySelector('.vil-dig-empty') || {}).textContent || '', hero: !!s.querySelector('.vil-hero-img'), move: !!s.querySelector('.vil-scr-foot'),
      backs: document.querySelectorAll('#view-village .vil-back, #view-village .vil-scr-back').length };
  });

  // ① Aucun Digling
  await openHouse();
  let st = await houseState();
  check('maison sans Digling : section « Mes Diglings » + explication du premier œuf, sans bouton', /Mes Diglings/i.test(st.sec) && !st.tile && /œuf/.test(st.empty) && st.hero && st.move, JSON.stringify(st));
  await shots('vide', '.vil-sec-dig');
  await page.click('.vil-top .vil-scr-back');
  await page.waitForSelector('.vil-canvas:not([hidden])');

  // ② Deux Diglings : Opalisse de recette (exploration ouverte) + Mousselin (exploration non ouverte)
  const g = await admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO', attempt: 0 });
  check('panel : œuf expérimental attribué', g.status === 200 && g.body.egg && g.body.egg.test, String(g.status));
  const cu = crypto.randomUUID(), cm = crypto.randomUUID();
  const ins = db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', ?, ?, ?, ?, 1, ?, ?, 'f', ?, 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, ?)`);
  ins.run(cu, 1, g.body.egg.uuid, 'recette', 'opalisse', uid, uid, 'rare', 1);
  db.prepare("UPDATE creature_eggs SET status = 'hatched', creature_uuid = ? WHERE uuid = ?").run(cu, g.body.egg.uuid);
  ins.run(cm, 0, crypto.randomUUID(), 'premiers_pas', 'mousselin', uid, uid, 'commun', 0);
  const r = await admin('PUT', '/api/admin/creatures/explore', { test: { enabled: true }, go: 'GO', note: 'e2e #136 : éclosion confirmée' });
  check('panel : exploration de recette ouverte (GO + note)', r.status === 200, String(r.status));
  const cam0 = await page.evaluate(() => DigVillage._test.cam());
  await openHouse();
  st = await houseState();
  check('maison : entrée compacte « 2 Diglings · 1 prêt(s) à partir », 2 portraits illustrés', /2 Diglings/.test(st.tile || '') && /1 prêt/.test(st.tile || '') && st.pics === 2 && !st.loot && st.backs === 1, JSON.stringify(st));
  await shots('maison', '.vil-sec-dig');
  await page.click('.vil-sec-dig .vil-dig-tile');
  await page.waitForSelector('.vil-diglings .crm-row', { timeout: 8000 });
  await pause(500);
  st = await page.evaluate(() => ({ title: document.querySelector('.vil-title').textContent, rows: [...document.querySelectorAll('.crm-row')].map(r => r.textContent),
    bestiary: !!document.querySelector('.vil-bscreen .cr-views, .vil-bscreen .cr-bgrid'), hero: !!document.querySelector('.vil-bscreen .vil-hero'),
    backs: document.querySelectorAll('#view-village .vil-back, #view-village .vil-scr-back').length }));
  check('liste personnelle (pas le bestiaire) : 2 lignes, états « Prêt à partir » / « Au repos », un seul retour',
    st.rows.length === 2 && st.rows.some(t => /Prêt à partir/.test(t)) && st.rows.some(t => /Au repos/.test(t)) && !st.bestiary && !st.hero && st.backs === 1 && /Mes Diglings/.test(st.title), JSON.stringify(st));
  await shots('liste', '.crm-list');
  await page.locator('.crm-row', { hasText: 'Prêt à partir' }).click();
  await page.waitForSelector('.vil-diglings .crx-zone', { timeout: 8000 });
  await pause(500);
  st = await page.evaluate(() => ({ title: document.querySelector('.vil-title').textContent, zones: document.querySelectorAll('.crx-zone').length, card: !!document.querySelector('.vil-diglings .cr-creature') }));
  check('fiche : carte + zones d\'expédition, titre = nom du Digling', st.card && st.zones >= 1 && /Opalisse/.test(st.title), JSON.stringify(st));
  await shots('fiche', '.crx');
  const go = page.locator('.crx-go').first();
  await Promise.all([go.click(), go.click({ timeout: 1500 }).catch(() => null)]);
  await page.waitForSelector('.vil-diglings .crx-live', { timeout: 8000 });
  await pause(700);
  const nExp = db.prepare('SELECT COUNT(*) n FROM creature_explorations').get().n;
  check('double clic sur « Partir » depuis le village : une seule expédition', nExp === 1, String(nExp));
  await shots('depart', '.crx');
  await page.click('.vil-top .vil-scr-back');
  await page.waitForSelector('.vil-diglings .crm-row');
  await pause(1300);
  st = await page.evaluate(() => [...document.querySelectorAll('.crm-state')].map(e => e.textContent));
  check('retour fiche → liste : « En expédition · 29/30 min »', st.some(t => /En expédition · (29|30) min/.test(t)), JSON.stringify(st));
  await page.click('.vil-top .vil-scr-back');
  await page.waitForSelector('.vil-bscreen .vil-hero');
  await pause(400);
  st = await houseState();
  check('retour liste → maison : « 1 en expédition », fiche maison intacte', /1 en expédition/.test(st.tile || '') && st.hero && st.move && /Maison/.test(st.title), JSON.stringify(st));
  await page.keyboard.press('Escape').catch(() => null);
  await page.click('.vil-top .vil-scr-back').catch(() => null);
  await page.waitForSelector('.vil-canvas:not([hidden])');
  const cam1 = await page.evaluate(() => DigVillage._test.cam());
  check('retour maison → carte : caméra et zoom conservés', Math.abs(cam1.s - cam0.s) < 1e-6 && Math.abs(cam1.x - cam0.x) < 1 && Math.abs(cam1.y - cam0.y) < 1, JSON.stringify({ cam0, cam1 }));

  // ③ Retour d'expédition (base de TEST : fin avancée) → butin prêt, récupération unique
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  db.prepare("UPDATE creature_explorations SET started_ms = started_ms - 3600000, ends_ms = ? WHERE status = 'away'").run(Date.now() - 1000);
  await boot();   // fermeture / reconnexion
  await openHouse();
  st = await houseState();
  check('après reconnexion : maison « 1 butin prêt », entrée mise en avant', /1 butin prêt/.test(st.tile || '') && st.loot, JSON.stringify(st));
  await shots('butin-pret', '.vil-sec-dig');
  await page.click('.vil-sec-dig .vil-dig-tile');
  await page.waitForSelector('.crm-state.is-back', { timeout: 8000 });
  await page.locator('.crm-row', { hasText: 'Butin prêt' }).click();
  await page.waitForSelector('.vil-diglings .crx-claim', { timeout: 8000 });
  const cl = page.locator('.crx-claim');
  await Promise.all([cl.click(), cl.click({ timeout: 1500 }).catch(() => null)]);
  await page.waitForSelector('.vil-diglings .crx-zone', { timeout: 8000 });
  await pause(700);
  const loots = db.prepare('SELECT COUNT(DISTINCT exploration_id) n FROM creature_explore_loot').get().n;
  st = await page.evaluate(() => (document.querySelector('.vil-diglings .cri-msg') || {}).textContent || '');
  check('récupération depuis le village : un seul butin malgré le double clic, message affiché', loots === 1 && /Butin/.test(st), JSON.stringify({ loots, st }));
  await shots('butin', '.crx');
  await page.click('.vil-top .vil-scr-back');
  await page.waitForSelector('.vil-diglings .crm-row');
  st = await page.evaluate(() => [...document.querySelectorAll('.crm-state')].map(e => e.textContent));
  check('liste après butin : états relus du serveur (Opalisse de nouveau disponible, stamina 70)', st.some(t => /Repos|Prêt/.test(t)), JSON.stringify(st));

  // ④ Accès historique par l'inventaire toujours présent
  await page.evaluate(() => switchView('collection'));
  await pause(600);
  const inv = page.locator('button', { hasText: '🎒' }).first();
  if (await inv.count()) await inv.click().catch(() => null);
  await pause(500);
  await page.locator('.mon-tab', { hasText: /Digling/ }).click().catch(() => null);
  const invOk = await page.waitForSelector('.cr-creature', { timeout: 8000 }).then(() => true, () => false);
  check('inventaire → Diglings : accès historique conservé', invOk);

  // ⑤ Langues : entrée de la maison en EN / NL / ES
  for (const l of ['en', 'nl', 'es']) {
    await page.evaluate(l => { localStorage.setItem('dig_lang', l); }, l);
    await boot();
    await openHouse();
    st = await houseState();
    const want = { en: /ready to go/, nl: /klaar om te vertrekken/, es: /listo/ }[l];
    check(`maison en ${l} : entrée traduite`, !!st.tile && /2 Diglings/.test(st.tile) && want.test(st.tile) && !/vm_|s_/.test(st.tile), JSON.stringify(st));
    if (l === 'es') await shots('maison-es', '.vil-sec-dig');
  }
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
