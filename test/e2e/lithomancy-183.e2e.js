/**
 * Parcours Chromium réel #183 (Sanctuaire de lithomancie) — serveur de TEST seulement (base neuve) :
 *  - fermé : rien au catalogue ; recette : construction depuis la carte, choix, manque, confirmation, incantation, récupération, niveau gratuit,
 *    pierres à débloquer ; double clic et deux appareils = un seul débit ; public : inventaire réel, Forge v3 ; mouvement réduit ; panel ; 4 langues.
 *
 *   RATE_PROFILE_MAX=600 DB_FILE=test-183.sqlite PORT=3183 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3183 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/lithomancy-183.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3183';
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
const USER = 'litho183';

(async () => {
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  // Annonces d'un compte neuf (duels, nouveautés) : masquées sur toutes les pages du parcours, F5 compris
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const watch = p => { p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  watch(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }, inView));
      await page.screenshot({ path: `${SHOTS}/litho183-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const home = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(400);
  };
  const sanctuary = async () => {
    await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(400);
    await page.evaluate(() => DigVillage.goTo('sanctuaire')); await page.waitForSelector('.vil-bscreen'); await pause(300);
  };
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const own = (k, item) => (k === 'test' ? db.prepare("SELECT SUM(qty) qty FROM preview_sandbox_stock WHERE feature_key = 'lithomancy' AND item = ?").get(item)
    : db.prepare('SELECT qty FROM inventory_stock WHERE item = ?').get(item))?.qty ?? 0;
  const age = ms => db.prepare('UPDATE village_incantations SET started_ms = started_ms - ?, ready_ms = ready_ms - ? WHERE collected_ms IS NULL').run(ms, ms);
  const act = () => page.locator('.vil-lith-act');
  const stones = () => page.locator('.vil-stone');
  const lots = () => db.prepare('SELECT COUNT(*) n FROM village_incantations').get().n;
  const mode = (m, uid) => db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('lithomancy', ?, ?) ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, private_ids = excluded.private_ids").run(m, JSON.stringify([uid]));
  const loaded = sel => page.evaluate(s => { const l = [...document.querySelectorAll(s)]; return l.length > 0 && l.every(i => i.complete && i.naturalWidth > 0); }, sel);

  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, USER);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [5, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  const bld = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, state) VALUES ('real', ?, ?, ?, 12, ?, ?, ?)");
  bld.run(uid, 'maison', 12, 4, 4, null);
  bld.run(uid, 'forge', 17, 3, 3, null);
  for (const [it, q] of [['pierre', 90], ['gres', 40], ['charbon', 90], ['granite', 40], ['minerai_fer', 40]]) db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)").run(uid, it, q);

  // ── Fermé ──
  mode('off', uid); await home();
  const catalog = () => page.evaluate(async () => (await (await fetch('/api/village')).json()).catalog.some(c => c.id === 'sanctuaire'));
  check('fermé : rien au catalogue', !(await catalog()));

  // ── Recette : construction depuis le catalogue ──
  mode('private', uid);
  const sb = db.prepare("INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES ('lithomancy', ?, ?, ?)");
  for (const [it, q] of [['pierre', 60], ['gres', 24], ['charbon', 60], ['granite', 24], ['minerai_fer', 24]]) sb.run(uid, it, q);
  await home(); check('recette : au catalogue', await catalog());
  await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(400);
  await page.evaluate(() => DigVillage.goTo('sanctuaire')); await pause(500);
  await page.screenshot({ path: `${SHOTS}/litho183-catalogue-390.png` });
  await page.locator('.vil-cat-item', { hasText: 'Sanctuaire de lithomancie' }).locator('.vil-cat-go').click(); await pause(300);
  await page.screenshot({ path: `${SHOTS}/litho183-pose-390.png` });
  await page.locator('.vil-sheet .vil-btn-primary').last().click(); await pause(800);
  check('construit en recette, rien débité', db.prepare("SELECT state FROM village_buildings WHERE type = 'sanctuaire'").get()?.state === 'test' && own('real', 'pierre') === 90);

  await sanctuary();
  check('trois pierres ouvertes, visuels chargés', await stones().count() === 3 && await loaded('.vil-stone img, .vil-smelt-pic'));
  await shots('choix', '.vil-lith-act');
  await page.locator('details', { hasText: 'À débloquer' }).locator('summary').click(); await pause(200);
  await page.evaluate(() => document.querySelectorAll('.vil-locked-list')[0].scrollIntoView()); await pause(300);
  check('pierres à débloquer : 14, par niveau', /À débloquer \(14\)/.test(await text()) && /Niveau 5/.test(await text()) && await page.locator('.vil-locked-row').count() === 4);
  await shots('a-debloquer');
  await page.evaluate(() => { document.querySelector('.vil-bscreen').scrollTop = 0; });
  await stones().nth(2).click(); await pause(150);
  check('grès : ses propres ingrédients', /24 \/ 5/.test(await text()) && /60 \/ 3/.test(await text()), (await text()).slice(0, 300));
  for (let i = 0; i < 4; i++) await page.locator('.vil-alch-step').nth(1).click();
  check('stock insuffisant : manque affiché, bouton inactif', await act().isDisabled() && await page.locator('.vil-line.is-missing').count() === 1);
  await stones().nth(0).click(); await page.locator('.vil-alch-step').nth(1).click(); await act().click(); await pause(200);
  check('confirmation : coût et durée', /pour 2 × Pierre d'affinité \(Pierre\)[^]*10 Pierre[^]*4 Charbon[^]*1 min/.test(await text()), (await text()).slice(0, 260));
  await shots('confirmation');
  await page.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(1300);
  check('double clic : une seule incantation, un seul débit', lots() === 1 && own('test', 'pierre') === 50 && own('test', 'charbon') === 56);
  check('maître des pierres en action', await page.locator('.vil-lith.is-casting').count() === 1 && await loaded('.vil-smelt-pic'));
  await shots('incantation');
  age(57_000); await page.evaluate(() => DigVillage.goUp()); await pause(500); await sanctuary();
  await page.waitForFunction(() => /Pierres prêtes/.test(document.querySelector('.vil-bscreen').innerText), null, { timeout: 12_000 });
  check('prêt : rien crédité avant de récupérer', own('test', 'affinite_pierre') === 0);
  await shots('pret', '.vil-lith-act');
  await page.evaluate(() => DigVillage.goUp()); await pause(400); await page.screenshot({ path: `${SHOTS}/litho183-carte-390.png` });
  await page.evaluate(() => DigVillage.goTo('sanctuaire')); await act().dblclick().catch(() => {}); await page.waitForSelector('.fx-gain'); await pause(900);
  check('double clic : une seule récupération', own('test', 'affinite_pierre') === 2);
  await page.screenshot({ path: `${SHOTS}/litho183-gain-390.png` });

  // ── Deux appareils ──
  const race = (p, b) => page.evaluate(async ([p, b]) => { const v = await (await fetch('/api/village')).json();
    const post = () => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, expectRev: v.rev, requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId }) }).then(r => r.status);
    return (await Promise.all([post(), post()])).sort().join(); }, [p, b]);
  const a = await race('/api/village/incant/start', { item: 'affinite_charbon', qty: 1 }); age(60_000);
  const g = await race('/api/village/incant/collect', {});
  check('lancements et récupérations simultanés : un seul réussit', a === '200,409' && g === '200,409' && own('test', 'affinite_charbon') === 1 && own('test', 'charbon') === 52, `${a} ${g}`);

  // ── Niveau gratuit et accéléré ──
  await sanctuary(); await page.locator('.vil-next').scrollIntoViewIfNeeded(); await pause(200);
  check('niveau 2 : recette gratuite, coût prévu affiché', /ouvre les pierres peu communes/.test(await text()) && /niveau gratuit et accéléré/.test(await text()), (await text()).slice(-500));
  await shots('niveau');
  await page.locator('.vil-next .vil-btn-primary').click(); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(700);
  check('travaux lancés sans débit', own('real', 'granite') === 40 && db.prepare("SELECT work_target t FROM village_buildings WHERE type = 'sanctuaire'").get().t === 2);
  db.prepare("UPDATE village_buildings SET work_ends_ms = work_started_ms + 1 WHERE type = 'sanctuaire'").run();
  await sanctuary(); check('niveau 2 : 7 pierres ouvertes', await stones().count() === 7, String(await stones().count()));
  db.prepare("UPDATE village_buildings SET level = 5 WHERE type = 'sanctuaire'").run(); await sanctuary();
  check('niveau 5 : les 17 pierres, visuels chargés', await stones().count() === 17 && await loaded('.vil-stone img'));
  await shots('toutes');

  // ── Langues à 320 px ──
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /\(Stone\)[^]*Cast the incantation/, nl: /\(Steen\)[^]*Start de bezwering/, es: /\(Piedra\)[^]*Lanzar el conjuro/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(400);
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 200));
    await page.screenshot({ path: `${SHOTS}/litho183-${l}-320.png` });
  }
  await page.evaluate(() => I18n.setLang('fr')); await page.setViewportSize({ width: 390, height: 844 });
  check('inventaire réel intact en recette', own('real', 'pierre') === 90 && own('real', 'charbon') === 90 && own('real', 'affinite_pierre') === 0);

  // ── Public : réel ; mouvement réduit ; Forge v3 ──
  mode('public', uid); db.prepare("UPDATE village_buildings SET state = NULL, level = 1 WHERE type = 'sanctuaire'").run();
  await page.emulateMedia({ reducedMotion: 'reduce' }); await sanctuary();
  check('public : stock et durée réels', /90 \/ 5/.test(await text()) && /30\s?min/.test(await text()) && !/Recette/.test(await text()), (await text()).slice(0, 300));
  await act().click(); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(700);
  check('mouvement réduit : aucune animation', await page.evaluate(() => [...document.querySelectorAll('.vil-bscreen *')].every(e => getComputedStyle(e).animationName === 'none')));
  age(31 * 60_000); await sanctuary(); await act().click(); await pause(600);
  check('public : débit et crédit réels', own('real', 'pierre') === 85 && own('real', 'charbon') === 88 && own('real', 'affinite_pierre') === 1);

  // ── Panel : réglages, puis barème v3 de la Forge ──
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adm = await actx.newPage(); adm.setDefaultTimeout(8000); watch(adm); adm.on('dialog', d => d.accept());
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn');
  await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#village/levels'; });
  await adm.waitForSelector('#lit-rows input'); await adm.locator('#lit-rows input[data-k=minutes]').first().fill('25'); await adm.click('#lit-save'); await pause(600);
  check('panel : 17 pierres, durée enregistrée', await adm.locator('#lit-rows tr').count() === 17 && db.prepare('SELECT data FROM lithomancy_settings').get()?.data.includes('"minutes":25') === true);
  await adm.locator('#lit-card').scrollIntoViewIfNeeded(); await adm.screenshot({ path: `${SHOTS}/litho183-panel-pc.png` });
  db.prepare("UPDATE village_catalog SET status = 'active', levels_mode = 'on' WHERE id = 'forge'").run();
  await adm.evaluate(() => { [...document.querySelectorAll('#vil-levels details')].forEach(d => { d.open = true; }); });
  await adm.getByRole('button', { name: /Appliquer v3-affinite-183/ }).click(); await pause(900);
  await page.evaluate(() => DigVillage.close()); await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(300);
  await page.evaluate(() => DigVillage.goTo('forge')); await page.waitForSelector('.vil-branch'); await pause(400);
  check('Forge v3 : 1 pierre d\'affinité nommée et illustrée au niveau 1', /Pierre d'affinité \(Pierre\)\s*1 \/ 1/.test(await text()) && await loaded('.vil-branch .vil-line img'), (await text()).slice(0, 500));
  await page.locator('.vil-branch').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/litho183-forge-v3-390.png` });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
