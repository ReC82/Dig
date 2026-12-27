/**
 * Parcours Chromium réel #192 (Diglings au premier niveau de Collection, « Voir … » après l'éclosion) et #187 (Reliques dans
 * Amélios). Serveur de TEST seulement, base neuve :
 *
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/diglings-collection-192.e2e.js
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
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const SIZES = [[320, 640, '320'], [1280, 900, 'pc'], [390, 844, '390']];
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (url, body) => fetch(BASE + url, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) });
const H = 3_600_000;
const PARAMS = { durationMs: 2 * H, fuelPerHour: 1, reserveMax: 48, careMs: 24 * H, careExpired: 'pause', slowPct: 0, fuelItem: 'charbon', timeScale: 1 };

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin(`/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #192' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const player = async name => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    if (name) { const r = await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } }); check(`${name} : inscription`, r.status() === 200); }
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1500);
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' });
    const uid = name ? db.prepare('SELECT id FROM users WHERE username = ?').get(name).id : null;
    const open = async sel => { await page.locator(sel).first().click({ timeout: 8000 }); await pause(700); };
    const back = async () => { await page.goBack({ timeout: 5000 }).catch(() => null); await pause(500); };
    const view = () => page.evaluate(() => document.querySelector('.view:not(.hidden)').id.slice(5));
    return { ctx, page, uid, open, back, view };
  };
  const tabs = page => page.locator('#collection-tabs .coll-tab:visible').evaluateAll(l => l.map(b => b.dataset.collTab).join());
  const fits = (page, sel) => page.evaluate(s => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].every(b => b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1), sel);
  const giveDigling = uid => { const uuid = crypto.randomUUID(); db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'premiers_pas', 'mousselin', ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(uuid, crypto.randomUUID(), 800000 + uid, uid, uid); return uuid; };
  const readyEgg = (uid, building) => { const uuid = crypto.randomUUID(), n = Date.now();
    db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, status) VALUES (?, 'real', 'premiers_pas', 'mousselin', ?, 'mining', ?, ?, 'incubating')").run(uuid, 900000 + uid, uid, uid);
    db.prepare("INSERT INTO creature_incubations (scope, user_id, egg_uuid, building_id, started_ms, last_tick_ms, last_care_ms, progress_ms, fuel_milli, params) VALUES ('real', ?, ?, ?, ?, ?, ?, ?, 5000, ?)").run(uid, uuid, building, n, n, n, 2 * H, JSON.stringify(PARAMS)); };

  // ① Compte sans maison
  const A = await player('sansmaison192'); let { page, open, back, view } = A;
  await open('.nav-btn[data-view="collection"]');
  check('cinq onglets, sans Reliques', await tabs(page) === 'week,events,creatures,inventory,trades', await tabs(page));
  await open('#coll-tab-creatures');
  check('sans créature ni maison : bestiaire ouvert', await page.locator('#creatures-panel .cr-bgrid').count() === 1);
  const mine = giveDigling(A.uid);
  await open('#coll-tab-week'); check('onglet quitté : vidé', await page.evaluate(() => !document.getElementById('creatures-panel').childNodes.length));
  await open('#coll-tab-creatures');
  check('Mes Diglings affichés directement', await page.locator('#creatures-panel .cr-creature').count() === 1);
  for (const lang of ['en', 'nl', 'es', 'fr']) {
    await page.evaluate(x => I18n.setLang(x), lang); await pause(400);
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`Collection ${lang} ${tag} : onglets entiers, aucun débordement`, await fits(page, '#collection-tabs .coll-tab'));
      if (lang === 'fr' || tag === '320') await page.screenshot({ path: `${SHOTS}/192-collection-${lang}-${tag}.png` });
    }
  }
  await open('.cr-seg-btn:nth-child(2)'); check('Bestiaire dans la même vue', await page.locator('#creatures-panel .cr-bgrid').count() === 1);
  await open('.cr-btile'); await back(); check('Retour : fiche → bestiaire', await page.locator('#creatures-panel .cr-bgrid').count() === 1);
  await open('#coll-tab-inventory');
  const inv = await page.locator('.mon-tab').evaluateAll(l => l.map(b => b.dataset.discNode).join());
  check('Inventaire : œufs gardés, plus de Diglings', inv.includes('inv:egg') && !inv.includes('inv:cre'), inv);
  await page.evaluate(() => { _invTabNext = 'cre'; _setCollectionTab('inventory'); }); await pause(700);
  check('ancien chemin redirigé', await page.getAttribute('#coll-tab-creatures', 'aria-selected') === 'true');
  await page.evaluate(() => { switchView('dig'); _whatsNewGo('creatures'); }); await pause(900);
  check('lien direct « creatures »', await page.getAttribute('#coll-tab-creatures', 'aria-selected') === 'true' && await view() === 'collection');
  await page.evaluate(u => { switchView('dig'); DigVillage.openDigling(u) || _openCreatureSheet(u); }, mine); await pause(1000);
  check('sans maison : fiche dans Collection', await page.locator('#creatures-panel .cr-bback').count() === 1 && await page.locator('#creatures-panel .cr-creature').count() === 1);
  await page.screenshot({ path: `${SHOTS}/192-fiche-390.png` });
  await back(); check('Retour : fiche → liste', await page.locator('#creatures-panel .cr-seg').count() === 1 && await view() === 'collection');
  await back(); check('Retour : liste → Dig', await view() === 'dig');

  // ② Amélios : Améliorations | Reliques
  await page.evaluate(() => { GameState.relicFragments = 500; renderStats(); _relicBadge(); Save.save(); });
  check('relique abordable : pastille sur Amélios, pas sur Collection', await page.evaluate(() => !document.getElementById('badge-upgrades').hidden && document.getElementById('badge-collection').hidden));
  await open('.nav-btn[data-view="upgrades"]');
  check('Améliorations par défaut', await page.locator('#upgrades-list:visible').count() === 1 && await page.locator('#relics-dot:visible').count() === 1);
  for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(300); await page.screenshot({ path: `${SHOTS}/192-ameliorations-${tag}.png` }); }
  await open('#upg-tab-relics');
  for (const lang of ['en', 'nl', 'es', 'fr']) {
    await page.evaluate(x => I18n.setLang(x), lang); await pause(400);
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`Amélios ${lang} ${tag} : onglets entiers, aucun débordement`, await fits(page, '#upgrades-tabs .coll-tab'));
      if (lang === 'fr') await page.screenshot({ path: `${SHOTS}/192-reliques-${tag}.png` });
    }
  }
  const f0 = await page.evaluate(() => [GameState.relicFragments, Object.keys(GameState.relics).length]);
  await open('.relic-unlock-btn:not([disabled])');
  const f1 = await page.evaluate(() => [GameState.relicFragments, Object.values(GameState.relics).filter(l => l > 0).length]);
  check('déblocage d\'une relique depuis Amélios', f1[0] < f0[0] && f1[1] === 1, JSON.stringify([f0, f1]));
  await open('#upg-help-relics'); check('aide des reliques', await page.locator('#help-tip:visible').count() === 1);
  await back(); await open('#btn-account'); await open('#prof-row-settings'); await back(); await back();
  check('Paramètres → Retour : onglet Reliques gardé', await view() === 'upgrades' && await page.locator('#relics-grid .relic-card').count() > 0);
  await back(); check('Retour : Reliques → Améliorations', await page.getAttribute('#upg-tab-upgrades', 'aria-selected') === 'true' && await view() === 'upgrades' && await page.locator('#relics-grid .relic-card').count() === 0);
  await back(); check('Retour : Amélios → Dig', await view() === 'dig');
  await page.evaluate(() => switchView('collection', { collectionTab: 'relics' })); await pause(400);
  check('ancien lien Collection → Reliques redirigé', await view() === 'upgrades' && await page.locator('#relics-grid .relic-card').count() > 0);
  await A.ctx.close();

  // ③ Éclosion au village, maison construite
  const B = await player('maison192'); ({ page, open, back, view } = B);
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'quartz', 'obsidienne'])
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, 5000, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = 5000").run(B.uid, it);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }], ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }]]) {
    const ok = await page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return !!(r && r.ok); }, [p, { ...b, requestId: crypto.randomBytes(8).toString('hex') }]);
    check(`préparation ${p} ${b.type || ''}`, ok);
  }
  const inc = db.prepare("SELECT id FROM village_buildings WHERE user_id = ? AND type = 'incubateur'").get(B.uid).id;
  const hatch = async () => {
    readyEgg(B.uid, inc);
    await page.evaluate(id => { switchView('dig'); DigVillage.goToBuilding(id); }, inc);
    await page.locator('.vil-incubator button', { hasText: /éclore/i }).first().click({ timeout: 10_000 });
    await page.waitForSelector('.cri-see', { timeout: 10_000 }); await pause(500);
  };
  await hatch();
  const see = await page.locator('.cri-see').innerText();
  check('bouton « Voir » avec le nom, Fermer conservé', /^Voir .+/.test(see) && await page.locator('.cri-close').count() === 1, see);
  for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(300); await page.locator('.cri-close').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/192-eclosion-${tag}.png` }); }
  const ops = () => db.prepare('SELECT COUNT(*) n FROM creature_ops WHERE user_id = ?').get(B.uid).n;
  const n0 = ops();
  await open('.cri-see');
  check('fiche ouverte dans la Maison', await view() === 'village' && await page.locator('.vil-diglings .cr-creature').count() === 1);
  await page.screenshot({ path: `${SHOTS}/192-fiche-maison-390.png` });
  check('une seule éclosion, rien d\'autre envoyé', ops() === n0 && db.prepare('SELECT COUNT(*) n FROM creatures WHERE owner_id = ?').get(B.uid).n === 1);
  await back(); check('Retour : fiche → liste', await page.locator('.crm-row').count() === 1);
  await back(); check('Retour : liste → Maison', await page.locator('.vil-sec-dig .vil-dig-tile').count() === 1);
  await back(); check('Retour : Maison → carte', await page.evaluate(() => DigVillage._test.screen()) === null && await view() === 'village');

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
})().catch(e => { results.push('FAIL exception ' + e.stack); }).finally(() => { console.log(results.join('\n')); console.log(`${results.filter(r => r.startsWith('OK')).length}/${results.length}`); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
