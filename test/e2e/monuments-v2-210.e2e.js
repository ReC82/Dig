/**
 * Parcours Chromium réel #210 — bulle Monuments (320 / 390 / PC), participation, achèvement, pose, retour, inventaire, panel.
 * Serveur de TEST seulement (base neuve, sans NODE_ENV=test : le brouillon du premier projet est semé).
 *
 *   RATE_LIMIT=off DB_FILE=test-210.sqlite PORT=3210 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3210 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/monuments-v2-210.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3210', ADMIN = process.env.DIG_E2E_ADMIN;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000;
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF);
  const prepare = async (tag, home) => {
    const USER = `mon210${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    for (const id of ['pierre', 'charbon', 'argile']) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, 40)').run(uid, id);
    if (home) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    }
    return { USER, uid };
  };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(9000);
    page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async () => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-bub-mon'); await pause(700);
    };
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.vil-mon-page *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || r.right <= innerWidth + 1; }));
    return { ctx, page, village, fits, shot: n => page.screenshot({ path: `${SHOTS}/m210-${n}.png` }) };
  };
  const [a, b, d] = [await prepare('a', false), await prepare('b', true), await prepare('c', true)];

  // Panel : simulateur, brouillon, ouverture
  const ac = await browser.newContext({ viewport: { width: 1280, height: 1000 } }), ad = await ac.newPage(); ad.setDefaultTimeout(12000); ad.on('pageerror', e => errors.push(`admin ${e.message}`));
  await ad.goto(`${BASE}/admin/`); await ad.fill('#secret-input', ADMIN); await ad.press('#secret-input', 'Enter'); await ad.waitForSelector('#admin-app:not(.hidden)');
  await ad.goto(`${BASE}/admin/#monuments`); await ad.reload(); await ad.waitForSelector('#admin-app:not(.hidden)'); await ad.waitForSelector('[data-mon-open]').catch(async e => { await ad.screenshot({ path: `${SHOTS}/m210-admin-ko.png` }); throw e; });
  await ad.fill('#ms2-active', '100'); await ad.click('#ms2-run'); await ad.waitForSelector('#ms2-use');
  const sim = await ad.innerText('#ms2-out'); check('panel : 100 joueurs → 300 parts, +3,00, choix explicite signalé', /300 parts/.test(sim) && /\+3,00/.test(sim) && /GO \+3,00/.test(sim)); await ad.locator('#mon-sim').screenshot({ path: `${SHOTS}/m210-admin-sim.png` });
  await ad.check('#ms2-strict'); await ad.click('#ms2-run'); await pause(400); check('panel : +1 strict → 3 sections de 100', /100 parts × 3 sections/.test(await ad.innerText('#ms2-out')));
  await ad.click('#ms2-use'); await ad.waitForSelector('[data-k="p_total"]'); check('panel : brouillon prérempli', await ad.inputValue('[data-k="p_total"]') === '100' && await ad.inputValue('[data-k="mode"]') === 'parts');
  await ad.fill('[data-k="slug"]', `essai-${RUN}`); await ad.fill('[data-k="name_fr"]', 'Essai panel'); await ad.click('#mon-dialog-body .btn-primary'); await pause(700); check('panel : brouillon créé', db.prepare("SELECT status FROM monuments WHERE slug = ?").get(`essai-${RUN}`)?.status === 'draft', await ad.innerText('#mon-msg'));
  const mid = db.prepare("SELECT id FROM monuments WHERE slug = 'premier-mineur'").get().id;
  // Deux parts : achevé par deux joueurs dans ce parcours
  const pj = JSON.parse(db.prepare('SELECT parts FROM monuments WHERE id = ?').get(mid).parts); db.prepare('UPDATE monuments SET parts = ? WHERE id = ?').run(JSON.stringify({ ...pj, total: 2 }), mid);
  await ad.evaluate(() => monumentsAdminLoad()); await pause(500); await ad.click(`[data-mon-open="${mid}"]`); await ad.waitForSelector('dialog[open] input'); await ad.fill('dialog[open] input', 'GO'); await ad.locator('dialog[open] button', { hasText: 'Ouvrir' }).click(); await pause(800);
  check('panel : chantier ouvert, règles figées', /règles figées/.test(await ad.innerText(`[data-mon-parts="${mid}"]`)));

  // 390 sans village : contribuer reste possible
  const A = await open(a.USER, 390, 844, true); await A.village(); await A.shot('sans-village-390');
  await A.page.click('.vil-bub-mon'); await A.page.waitForSelector(`.mon-tile[data-mid="${mid}"]`); await pause(500); await A.shot('chantiers-390');
  await A.page.click(`.mon-tile[data-mid="${mid}"]`); await A.page.waitForSelector('.mon-part-go'); await pause(600); await A.shot('fiche-390');
  const goBox = await A.page.locator('.mon-part-go').boundingBox(); check('390 : quota, recette et bouton avant le premier défilement', goBox.y + goBox.height <= 844 && /0\/1/.test(await A.page.innerText('.mon-today')), `${Math.round(goBox.y + goBox.height)}`);
  check('390 : aucun débordement', await A.fits());
  await A.page.click('.mon-part-go'); await A.page.waitForSelector('.mon-confirm'); await A.shot('confirmation-390'); check('confirmation : rien de débité avant', db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'pierre'").get(a.uid).qty === 40);
  await A.page.evaluate(() => DigVillage.goUp()); check('Retour ferme la confirmation, garde la fiche', await A.page.locator('.mon-part-go').count() === 1 && await A.page.locator('.mon-confirm').count() === 0);
  await A.page.click('.mon-part-go'); await A.page.click('.mon-confirm'); await A.page.waitForSelector('.mon-today.is-done'); await pause(1100); await A.shot('merci-390');
  check('participation : 5 pierres, reviens demain', db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'pierre'").get(a.uid).qty === 35 && /Reviens demain/.test(await A.page.innerText('.mon-part')));
  await A.page.evaluate(() => DigVillage.goUp()); await A.page.waitForSelector('.mon-tile'); await A.page.evaluate(() => DigVillage.goUp()); check('Retour : fiche → liste → village', await A.page.locator('.vil-mon-page').count() === 0 && await A.page.locator('.vil-acq').count() === 1);

  // 320 avec village : bulles, participation finale, pose
  const B = await open(b.USER, 320, 640, true); await B.village(); await B.shot('carte-320');
  const bubs = await B.page.evaluate(() => [...document.querySelectorAll('.vil-bub')].map(x => { const r = x.getBoundingClientRect(); return { l: x.getAttribute('aria-label'), x: r.left, r: r.right, y: r.top, b: r.bottom, w: r.width }; }));
  const over = bubs.some((p, i) => bubs.some((q, j) => j > i && p.x < q.r && q.x < p.r && p.y < q.b && q.y < p.b)), mb = bubs.find(x => /Monuments/.test(x.l));
  check('320 : bulles sans recouvrement, Monuments au centre, place pour cinq', !over && Math.abs((mb.x + mb.r) / 2 - 160) < 12 && 5 * mb.w <= 320, JSON.stringify(bubs.map(x => [x.l, Math.round(x.x)])));
  check('« ! » : action possible, nom accessible', await B.page.locator('.vil-bub-todo').count() === 1 && /possible/.test(mb.l));
  const cam = await B.page.evaluate(() => { const c = DigVillage._test.cam(); return [c.x, c.y, c.s].join(); });
  await B.page.click('.vil-bub-mon'); await B.page.click(`.mon-tile[data-mid="${mid}"]`); await B.page.waitForSelector('.mon-part-go'); await pause(500); await B.shot('fiche-320'); check('320 : aucun débordement', await B.fits());
  await B.page.click('.mon-part-go'); await B.page.click('.mon-confirm'); await B.page.waitForSelector('.mon-own'); await pause(1100); await B.shot('acheve-320');
  await B.page.evaluate(() => DigVillage.goUp()); await B.page.waitForSelector('.mon-tab'); await B.page.click('.mon-tab >> nth=1'); await B.page.waitForSelector('.mon-own .btn-primary'); await B.shot('mes-monuments-320');
  await B.page.evaluate(() => DigVillage.goUp()); check('Retour : caméra conservée', await B.page.evaluate(() => { const c = DigVillage._test.cam(); return [c.x, c.y, c.s].join(); }) === cam);
  await B.page.click('.vil-bub-mon'); await B.page.click('.mon-tab >> nth=1'); await B.page.click('.mon-own .btn-primary'); await B.page.waitForSelector('.vil-place-go'); await pause(500); await B.shot('pose-320');
  await B.page.click('.vil-place-go .vil-btn-primary'); await pause(1200); await B.shot('pose-ok-320'); check('pose : monument au village', !!db.prepare('SELECT 1 FROM village_buildings WHERE user_id = ? AND type = ?').get(b.uid, `monument_${mid}`));
  await B.page.click('.vil-bub-mon'); await B.page.click('.mon-tab >> nth=1'); await B.page.locator('.mon-own .btn').click(); await B.page.waitForSelector('.vil-mon-stow'); await pause(600); await B.shot('ecran-320'); check('Voir → écran du monument, +0,50', /\+0,50/.test(await B.page.innerText('.vil-mon-bonus')));
  await B.page.click('.vil-mon-stow'); await B.page.click('.vil-confirm .vil-btn-primary'); await pause(900); check('ranger : droit conservé', !db.prepare('SELECT 1 FROM village_buildings WHERE user_id = ? AND type = ?').get(b.uid, `monument_${mid}`) && !!db.prepare('SELECT 1 FROM monument_rewards WHERE user_id = ?').get(b.uid));

  // PC : lien direct, Collection sans onglet Monuments, inventaire au centième, langues
  const uid = d.uid; db.prepare("INSERT INTO monument_rewards (monument_id, user_id, parts, total, budget, item, cents) VALUES (?, ?, 1, 2, 100, 'pierre', 8)").run(mid, uid);
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, 17, 13, 2, 2)").run(uid, `monument_${mid}`); db.prepare("INSERT INTO inventory_fractions (user_id, item, rest) VALUES (?, 'pierre', 34)").run(uid);
  const C = await open(d.USER, 1280, 800, false); await C.village(); await C.shot('carte-pc');
  await C.page.evaluate(() => { switchView('dig'); _whatsNewGo('monuments'); }); await C.page.waitForSelector('.vil-mon-page .mon-tab'); await pause(500); check('ancien lien « monuments » → page du village', true); await C.shot('page-pc');
  await C.page.evaluate(() => _whatsNewGo('inventory')); await C.page.waitForSelector('.inv-row'); await pause(400); const inv = await C.page.innerText('#inventory-panel'); check('inventaire : 40,34 et +0,08, sans onglet Monuments', /40,34/.test(inv) && /\+0,08/.test(inv) && !/Monuments\n|Galerie/.test(inv)); await C.shot('inventaire-pc');
  // Vrais coups de pioche : compteur par matériau = blocs manuels ordinaires, sauvegarde lue par le serveur ; bombe : jamais comptée
  await C.page.evaluate(() => switchView('dig')); await pause(400);
  const cnt = () => C.page.evaluate(() => ({ by: { ...GameState.seasonStats.manualByType }, man: GameState.seasonStats.manualBlocks, hp: Blocks.current.hp }));
  const c0 = await cnt(), sum = o => Object.values(o.by).reduce((x, y) => x + y, 0), blk = await C.page.locator('#block').boundingBox();
  for (let i = 0; i < 40 && sum(await cnt()) < sum(c0) + 3; i++) { await C.page.mouse.click(blk.x + blk.width / 2 + (i * 7) % 23 - 11, blk.y + blk.height / 2 + (i * 5) % 19 - 9); await pause(170 + (i * 37) % 90); }
  const c1 = await cnt(); check('minage réel : blocs à la main comptés par matériau', sum(c1) >= sum(c0) + 3 && sum(c1) - sum(c0) <= c1.man - c0.man, JSON.stringify(c1));
  await C.page.evaluate(() => _bombDestroy('essai')); await pause(900); check('bombe : aucun bloc compté, aucune erreur', sum(await cnt()) === sum(c1));
  await C.page.evaluate(() => Save.save()); await pause(6000); check('sauvegarde : compteur reçu par le serveur', !!db.prepare('SELECT 1 FROM harvest_cursors WHERE user_id = ?').get(uid));
  for (const l of ['en', 'nl', 'es']) { const L = await open(a.USER, 320, 640, true, l); await L.village(); await L.page.click('.vil-bub-mon'); await L.page.waitForSelector('.mon-tab'); await L.page.click('.mon-tab >> nth=2'); await L.page.click(`.mon-tile[data-mid="${mid}"]`); await pause(400); check(`${l} 320 : sans débordement ni clé brute`, await L.fits() && !/\b[pm]_\w+|my_/.test(await L.page.innerText('.vil-mon-page'))); await L.shot(`${l}-320`); await L.ctx.close(); }
  await browser.close(); db.close();
})().catch(e => { results.push(`FAIL exception : ${e.message.slice(0, 600)}`); }).finally(() => {
  console.log(results.join('\n')); console.log(`Erreurs JS : ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(' | ')}` : ''}`);
  process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
});
