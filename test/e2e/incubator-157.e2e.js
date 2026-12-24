/**
 * Parcours Chromium réel du ticket #157 (serveur de TEST seulement, base neuve, décisions appliquées au démarrage) :
 *  - le compte de recette « lody » (ID 1) construit maison puis incubateur (bâtiment ouvert à tous) ;
 *  - le panel attribue l'œuf expérimental (identité + GO) ; l'écran dédié de l'incubateur le propose ;
 *  - placement, froid (pause), charbon de l'inventaire + caresse (au chaud, cœurs), soin dû (pause), prêt, éclosion
 *    animée et fiche de la créature ; carte du parrainage avec la progression de l'œuf ;
 *  - captures 320 / 390 / 1280 de chaque état, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/incubator-157.e2e.js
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
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const STOCK = { pierre: 5000, gres: 2000, charbon: 40, granite: 2000, minerai_fer: 2000, quartz: 100, obsidienne: 100 };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

(async () => {
  for (const key of ['inventory', 'village']) {
    const r0 = await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #157' });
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
  const shots = async name => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await pause(350);
      await page.screenshot({ path: `${SHOTS}/incubator157-${name}-${tag}.png`, fullPage: false });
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
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });   // présentation des duels (hors périmètre)
  await pause(800);
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  const uid = db.prepare("SELECT id FROM users WHERE username = 'lody'").get().id;
  check('compte de recette = ID 1', uid === 1, String(uid));
  const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
  for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
  const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
  const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code, status: r && r.status }; }, [p, { ...b, requestId: rid() }]);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }]]) {
    const r = await pay(p, b);
    check(`préparation ${p}`, r.ok, JSON.stringify(r));
  }
  const vv = await page.evaluate(async () => (await (await fetch('/api/village')).json()).catalog.find(c => c.id === 'incubateur'));
  check('incubateur « actif » au catalogue (bâtiment ouvert à tous)', vv && vv.status === 'active', JSON.stringify(vv && vv.status));
  const rb = await pay('/api/village/build', { type: 'incubateur', x: 16, y: 12 });
  check('incubateur construit', rb.ok, JSON.stringify(rb));

  // Panel : attribution de l'œuf expérimental (identité + GO)
  let g = await admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'autre', confirm: 'GO' });
  check('panel : identité refusée si le pseudo ne correspond pas', g.status === 400 && g.body.code === 'identity', JSON.stringify(g.body && g.body.code));
  g = await admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO', attempt: 0 });
  check('panel : œuf expérimental attribué', g.status === 200 && g.body.egg && g.body.egg.test, JSON.stringify(g.body && g.body.egg && g.body.egg.serial));
  const dec = await admin('GET', '/api/admin/creatures');
  check('décision #157 appliquée (Parrains active, bâtiment, parrainage)', dec.body.editions.find(e => e.id === 'parrains').status === 'active' && dec.body.settings.building.enabled && dec.body.settings.referral.enabled);
  // 24/12 (GO du propriétaire) : la décision d'ouverture publique passe le drapeau à « public » au démarrage
  check('drapeau creatures public (incubation publique ouverte le 24/12)', dec.body.feature === 'public', dec.body.feature);

  // Village : carte avec l'incubateur, puis écran dédié
  await page.evaluate(() => switchView('village'));
  await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
  await pause(1500);
  await shots('carte');
  const bid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'incubator').id);
  await page.evaluate(id => DigVillage._test.openScreen(id), bid);
  await page.waitForSelector('.vil-incubator .cri-pick', { timeout: 8000 });
  await pause(900);
  const pl = await page.evaluate(() => {
    const s = document.querySelector('.vil-bscreen'); const img = s.querySelector('.vil-hero-img');
    return { img: !!img && img.naturalWidth > 0 && /incubator-1-768\.webp/.test(img.src), pick: s.querySelectorAll('.cri-pick').length, tag: (s.querySelector('.cri-pick .cr-serial') || {}).textContent,
      note: (s.querySelector('.cri-note') || {}).textContent, egg: !!s.querySelector('.cri-pick .cr-egg.has-img img') };
  });
  check('écran incubateur : illustration IA du bâtiment', pl.img);
  check('écran incubateur : œuf de recette proposé (avec son visuel)', pl.pick === 1 && /recette/.test(pl.tag || '') && pl.egg, JSON.stringify(pl));
  check('écran incubateur : plus de mention « ouvre bientôt » (incubation ouverte)', !/ouvre bientôt/.test(pl.note || ''), pl.note);
  await shots('placement');
  await page.locator('.cri-pick button').click();
  await page.waitForSelector('.cri-gauges', { timeout: 8000 });
  await pause(800);
  let st = await page.evaluate(() => ({ state: document.querySelector('.cri-state').textContent, cls: document.querySelector('.cri-scene').className, heat: document.querySelector('.is-heat .cri-g-val').textContent }));
  check('placé : froid (pause sans perte)', /Froid/.test(st.state) && /is-cold/.test(st.cls), JSON.stringify(st));
  await shots('froid');
  // Double clic sur « Remplir » : une seule recharge (clé de requête réutilisée / bouton désactivé)
  const c0 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = 1 AND item = 'charbon'").get().qty;
  const fill = page.locator('.is-heat button').nth(1);
  await Promise.all([fill.click(), fill.click({ timeout: 1500 }).catch(() => null)]);   // 2e clic : bouton désactivé pendant l'envoi
  await pause(900);
  const c1 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = 1 AND item = 'charbon'").get().qty;
  check('charbon de l\'inventaire réel : réserve remplie une seule fois (3)', c0 - c1 === 3, `${c0} → ${c1}`);
  await page.locator('.cri-pet').click();
  await pause(500);
  st = await page.evaluate(() => ({ state: document.querySelector('.cri-state').textContent, hearts: document.querySelector('.cri-hearts').className, care: document.querySelector('.is-care .cri-g-val').textContent,
    heat: document.querySelector('.is-heat .cri-g-val').textContent, pct: document.querySelector('.cri-pct').textContent }));
  check('au chaud après charbon + caresse', /Au chaud/.test(st.state) && /is-on/.test(st.hearts), JSON.stringify(st));
  check('jauges : chaleur ≈ 45 min, soin ≈ 30 min', /4[45] min/.test(st.heat) && /(29|30) min/.test(st.care), `${st.heat} | ${st.care}`);
  await shots('au-chaud');
  // Soin dû (base de TEST : on recule la dernière caresse de 31 min) → pause
  db.prepare("UPDATE creature_incubations SET last_care_ms = last_care_ms - ?, last_tick_ms = last_tick_ms - ? WHERE user_id = 1 AND status = 'active'").run(31 * 60_000, 31 * 60_000);
  await page.click('.vil-top .vil-scr-back'); await page.waitForSelector('.vil-canvas:not([hidden])'); await pause(300);
  await page.evaluate(id => { DigVillage._test.openScreen(id); }, bid);
  await page.waitForSelector('.cri-gauges', { timeout: 8000 });
  await pause(900);
  st = await page.evaluate(() => ({ state: document.querySelector('.cri-state').textContent, care: document.querySelector('.is-care .cri-g-val').textContent, pct: document.querySelector('.cri-pct').textContent }));
  check('soin dû : en pause, rien de perdu', /pause/.test(st.state) && /Maintenant/.test(st.care) && /rien n'est perdu/.test(st.pct), JSON.stringify(st));
  await shots('soin-du');
  // Prêt (base de TEST : progression au maximum)
  db.prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs'), last_tick_ms = ? WHERE user_id = 1 AND status = 'active'").run(Date.now());
  await page.click('.vil-top .vil-scr-back'); await page.waitForSelector('.vil-canvas:not([hidden])'); await pause(300);
  await page.evaluate(id => { DigVillage._test.openScreen(id); }, bid);
  await page.waitForSelector('.cri-hatch', { timeout: 8000 });
  await pause(700);
  await shots('pret');
  await page.locator('.cri-hatch').click();
  await pause(500);
  const shake = await page.evaluate(() => !!document.querySelector('.cri-hatch-scene.is-shake .cr-egg'));
  check('éclosion : l\'œuf tremble', shake);
  await page.screenshot({ path: `${SHOTS}/incubator157-eclosion-390.png` });
  await page.waitForSelector('.cri-hatch-scene.is-reveal', { timeout: 8000 });
  await pause(700);
  const rv = await page.evaluate(() => ({ meet: document.querySelector('.cri-meet').textContent, card: !!document.querySelector('.cri-hatch-scene .cr-creature'), img: !!document.querySelector('.cri-hatch-scene .cr-portrait img'),
    tag: (document.querySelector('.cri-hatch-scene .cr-serial') || {}).textContent }));
  check('éclosion : la créature apparaît avec sa fiche (Opalisse, recette)', /Opalisse/.test(rv.meet) && rv.card && rv.img && /recette/.test(rv.tag || ''), JSON.stringify(rv));
  await shots('fiche');
  const cr = await page.evaluate(async () => (await (await fetch('/api/creatures')).json()).creatures);
  check('fiche persistante côté serveur', cr.length === 1 && cr[0].test && cr[0].species.id === 'opalisse', JSON.stringify(cr.map(c => c.species.id)));
  await page.locator('.cri-hatch-scene button').click();
  await pause(400);
  // Profil → Compte → Inviter des amis : progression de l'œuf de parrainage
  await page.evaluate(() => { switchView('profile'); renderProfile({ tab: 'account', sub: 'referral' }); });
  await page.waitForSelector('.referral-egg', { timeout: 8000 });
  await pause(600);
  const re = await page.evaluate(() => ({ txt: document.querySelector('.referral-egg').textContent.replace(/\s+/g, ' '), img: !!document.querySelector('.referral-egg img') }));
  check('parrainage : progression compacte 0 / 5 amis à 100 m, règles derrière ⓘ', /0 \/ 5 amis à 100 m/.test(re.txt) && re.img, re.txt.slice(0, 140));
  await page.evaluate(() => document.querySelector('.referral-egg')?.scrollIntoView({ block: 'center' }));
  await shots('parrainage');
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
