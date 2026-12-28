/**
 * Parcours Chromium réel #181 (fonte de la Forge) — serveur de TEST seulement (base neuve) :
 *  - fermée : onglet « bientôt » sans bouton ; en recette : quantité, ingrédients, confirmation, attente à l'écran, récupération ;
 *  - double clic et deux appareils = un seul lot, une seule récupération ; réel inchangé ; puis mode public = inventaire réel ;
 *  - mouvement réduit ; panel ; FR/EN/NL/ES ; 320 / 390 / 1280.
 *
 *   DB_FILE=test-181.sqlite PORT=3181 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3181 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/smelting-181.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3181';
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
const USER = 'fonte181';

(async () => {
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const watch = p => { p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  watch(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, inView));
      await page.screenshot({ path: `${SHOTS}/fonte181-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const forge = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }' });
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 });
    await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(500);
    await page.evaluate(() => DigVillage.goTo('forge')); await page.waitForSelector('.vil-bscreen'); await pause(300);
  };
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const tab = () => page.evaluate(() => { const b = document.querySelector('.vil-fg-smelt'); if (b) b.click(); });
  const own = (k, item) => (k === 'test' ? db.prepare("SELECT qty FROM preview_sandbox_stock WHERE feature_key = 'smelting' AND item = ?").get(item)
    : db.prepare('SELECT qty FROM inventory_stock WHERE item = ?').get(item))?.qty ?? 0;
  const age = ms => db.prepare('UPDATE village_smelts SET started_ms = started_ms - ?, ready_ms = ready_ms - ?, unit_start_ms = unit_start_ms - ?, paused_ms = paused_ms - ?, stop_ms = stop_ms - ? WHERE collected_ms IS NULL').run(ms, ms, ms, ms, ms);
  const act = () => page.locator('.vil-smelt-act'), take = () => page.locator('.vil-smelt-take');
  const mode = (m, uid) => db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('smelting', ?, ?) ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, private_ids = excluded.private_ids").run(m, JSON.stringify([uid]));

  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, USER);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const b of [['maison', 12, 4], ['forge', 16, 3]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, b[0], b[1], b[2], b[2]);
  for (const [it, q] of [['minerai_fer', 40], ['charbon', 40], ['pierre', 40]]) db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)").run(uid, it, q);

  // ── Fermée ──
  mode('off', uid); await forge();
  check('fermée : aucune entrée Fonte', !/Fonte/.test(await text()) && await page.locator('.vil-fg-smelt').count() === 0);

  // ── Recette : formulaire ──
  mode('private', uid);
  for (const [it, q] of [['minerai_fer', 25], ['charbon', 20]]) db.prepare("INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES ('smelting', ?, ?, ?)").run(uid, it, q);
  await forge();
  check('Forge par défaut, Fonte en entrée séparée', await page.locator('.vil-fg-card').count() === 1 && await page.locator('.vil-fg-smelt').count() === 1);
  await tab(); await pause(300);
  check('visuel du fourneau chargé', await page.evaluate(() => { const i = document.querySelector('.vil-smelt-pic'); return i.complete && i.naturalWidth > 0; }));
  check('recette ×1 : stock de test affiché', /25 \/ 3/.test(await text()) && /20 \/ 1/.test(await text()) && /15 s/.test(await text()), (await text()).slice(0, 300));
  await shots('choix', '.vil-smelt-act');
  await page.locator('.vil-smelt-max').click(); await pause(150);
  check('Max = ce que le stock permet (25 fer → 8)', /Fondre ×8/.test(await text()));
  await page.locator('.vil-alch-step').nth(1).click(); await pause(150);
  check('stock insuffisant : manque affiché, bouton inactif', /manque 2|Manque 2|2/.test(await text()) && await act().isDisabled() && await page.locator('.vil-line.is-missing').count() === 1);
  await shots('manque');
  await page.locator('.vil-alch-step').nth(0).click(); await act().click(); await pause(200);
  const dlg = await page.locator('.vil-modal').innerText(); check('confirmation en fenêtre : coût et durée', /Fondre 8 × Lingot de fer/.test(dlg) && /25 \/ 24/.test(dlg) && /2 min/.test(dlg), dlg.slice(0, 260)); await pause(400);
  await shots('confirmation');

  // ── Lancement (double clic), attente, prêt sans recharger ──
  await page.locator('.vil-modal-yes').dblclick().catch(() => {}); await page.waitForSelector('.vil-smelt.is-melting');
  check('double clic : un seul lot, un seul débit', db.prepare('SELECT COUNT(*) n FROM village_smelts').get().n === 1 && own('test', 'minerai_fer') === 1 && own('test', 'charbon') === 12);
  const t1 = await text(); await pause(1500);
  check('compte à rebours vivant', /Prochain lingot/.test(t1) && t1 !== await text());
  await shots('fonte');
  age(115_000); await forge(); await tab();
  await page.waitForSelector('.vil-smelt.is-ready', { timeout: 15_000 });
  check('prêt à l\'écran sans recharger, rien crédité', /Stock prêt : 5 \/ 5[\s\S]*Stock plein/.test(await text()) && own('test', 'lingot_fer') === 0);
  await pause(300); await shots('pret', '.vil-smelt-take');
  await page.evaluate(() => { DigVillage.goUp(); DigVillage.goUp(); }); await pause(400); await shots('carte-prete');
  await page.evaluate(() => DigVillage.goTo('forge')); await page.waitForSelector('.vil-smelt.is-ready');
  check('lot prêt : la Forge s\'ouvre sur la Fonte', true);
  await take().dblclick().catch(() => {}); await page.waitForSelector('.vil-smelt-out.fx-gain'); await pause(900);
  await page.screenshot({ path: `${SHOTS}/fonte181-gain-390.png` });
  check('double clic : 5 récupérés, la fonte repart', own('test', 'lingot_fer') === 5 && await page.locator('.vil-smelt.is-melting').count() === 1);
  age(46_000); await forge(); await take().dblclick().catch(() => {}); await page.waitForSelector('.vil-smelt-out.fx-gain'); await pause(900);
  check('double clic : une seule récupération', own('test', 'lingot_fer') === 8 && /Inventaire : 8/.test(await text()), String(own('test', 'lingot_fer')));

  // ── Deux appareils ──
  db.prepare("UPDATE preview_sandbox_stock SET qty = 30 WHERE feature_key = 'smelting' AND item = 'minerai_fer'").run();
  const race = (p, b) => page.evaluate(async ([p, b]) => { const v = await (await fetch('/api/village')).json();
    const post = () => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, requestId: crypto.randomUUID().replace(/-/g, ''), expectRev: v.rev, controllerId: _tabId }) }).then(r => r.status);
    return (await Promise.all([post(), post()])).sort().join(); }, [p, b]);
  const a = await race('/api/village/smelt/start', { recipe: 'lingot_fer', qty: 2 });
  check('lancements simultanés : un seul réussit', a === '200,409' && own('test', 'minerai_fer') === 24, a);
  age(60_000);
  const g = await race('/api/village/smelt/collect', {});
  check('récupérations simultanées : une seule réussit', g === '200,409' && own('test', 'lingot_fer') === 10, g);
  check('inventaire réel inchangé en recette', own('real', 'minerai_fer') === 40 && own('real', 'charbon') === 40 && own('real', 'lingot_fer') === 0);

  // ── Mouvement réduit, langues à 320 px ──
  await page.emulateMedia({ reducedMotion: 'reduce' }); await forge(); await tab(); await act().click(); await (await pause(450), page.locator('.vil-modal-yes').click()); await page.waitForSelector('.vil-smelt.is-melting');
  check('mouvement réduit : aucune animation', await page.evaluate(() => [...document.querySelectorAll('.vil-smelt *')].every(e => getComputedStyle(e).animationName === 'none')));
  age(60_000); await forge(); await take().click(); await page.waitForSelector('.vil-smelt-out.fx-gain');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /Iron ingot/, nl: /IJzerstaaf/, es: /Lingote de hierro/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(400);
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 80));
    await page.screenshot({ path: `${SHOTS}/fonte181-${l}-320.png` });
  }
  await page.evaluate(() => I18n.setLang('fr')); await page.setViewportSize({ width: 390, height: 844 });

  // ── Public : inventaire réel ──
  mode('public', uid); await forge(); await tab();
  check('public : stock réel et durée réelle', /40 \/ 3/.test(await text()) && /15 min/.test(await text()), (await text()).slice(0, 300));
  await act().click(); await (await pause(450), page.locator('.vil-modal-yes').click()); await page.waitForSelector('.vil-smelt.is-melting');
  age(16 * 60_000); await forge(); await take().click(); await page.waitForSelector('.vil-smelt-out.fx-gain');
  check('public : débit et crédit réels', own('real', 'minerai_fer') === 37 && own('real', 'charbon') === 39 && own('real', 'lingot_fer') === 1);
  const it = await page.evaluate(async () => { let r = await fetch('/api/monuments'), d = await r.json();
    if (r.status === 429) { await new Promise(k => setTimeout(k, (d.retryAfter + 1) * 1000)); r = await fetch('/api/monuments'); d = await r.json(); }   // cadence du parcours
    return d.stock?.find(s => s.item === 'lingot_fer') ?? { status: r.status, d }; });
  check('inventaire : lingot nommé et illustré', it.names?.fr === 'Lingot de fer' && /ingot-iron/.test(it.image), JSON.stringify(it));

  // ── Panel ──
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adm = await actx.newPage(); adm.setDefaultTimeout(8000); watch(adm);
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn');
  await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#village/levels'; });
  await adm.waitForSelector('#smt-rows input'); await adm.fill('#smt-rows input[data-k=minutes]', '20'); await adm.click('#smt-save'); await pause(600);
  check('panel : durée enregistrée, version suivante', db.prepare('SELECT data FROM smelting_settings').get()?.data.includes('"minutes":20') === true);
  await adm.locator('#smt-card').scrollIntoViewIfNeeded(); await adm.screenshot({ path: `${SHOTS}/fonte181-panel-pc.png` });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
