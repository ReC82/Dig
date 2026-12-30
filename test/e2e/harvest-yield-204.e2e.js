/**
 * Parcours Chromium réel #204 — VRAI Rendement de la Forge. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-204.sqlite PORT=3204 ADMIN_SECRET=<32 caractères au moins> node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3204 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/harvest-yield-204.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3204';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const make = async tag => {
    const name = `ry${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, w] of [['maison', 12, 4], ['forge', 16, 3]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, w, w);
    for (const [i, q] of [['pierre', 40], ['charbon', 60], ['minerai_fer', 60], ['affinite_pierre', 1], ['lingot_fer', 1]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, i, q);
    return { name, uid };
  };
  const open = async (user, w, h, touch, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(10_000); page.on('pageerror', e => errors.push(`${user.name} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user.name);
    const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed()); await pause(400); };
    const forge = async () => { await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(300); await page.evaluate(() => DigVillage.goTo('forge')); await page.waitForSelector('.vil-fg-card'); await pause(300); };
    const fits = () => page.evaluate(() => { const s = document.querySelector('.vil-bscreen');
      if (s.scrollWidth > s.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) return 'déborde';
      const cut = [...document.querySelectorAll('.vil-fg-card *')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className || e.tagName); if (cut.length) return `coupé : ${cut.join()}`;
      const low = [...document.querySelectorAll('.vil-fg-card button')].filter(b => b.offsetHeight < 43).map(b => b.className); return low.length ? `petit : ${low.join()}` : 'ok'; });
    const seen = sel => page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.bottom <= innerHeight + 1 ? 'ok' : `${Math.round(r.bottom)} > ${innerHeight}`; }, sel);
    return { ctx, page, home, forge, fits, seen, card: () => page.innerText('.vil-fg-card'), shot: n => page.screenshot({ path: `${SHOTS}/y204-${n}.png` }) };
  };
  const [a, b, d] = [await make('a'), await make('b'), await make('c')];
  const yields = u => db.prepare('SELECT * FROM village_yields WHERE user_id = ?').all(u.uid), qty = (u, i) => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u.uid, i)?.qty ?? 0;
  const rich = s => s.page.evaluate(async () => { GameState.coinsCents = 100_000_000; GameState.relicFragments = 5; GameState.stats.blocksDestroyed = 900; GameState.pickaxeLevel = 12; GameState.depth = 14; renderStats(); Save.save(); await _syncToCloud(); });
  const main = async () => {
    const s = await open(a, 390, 844, true), { page } = s; await s.home(); await rich(s); await s.home(); await s.forge();
    check('Puissance affichée d\'abord, deux choix', await page.locator('.vil-fg-spec').count() === 2 && await page.getAttribute('[data-spec="power"]', 'aria-pressed') === 'true' && /dégâts par coup/.test(await s.card()));
    check('point « nouveau » sur Rendement', await page.locator('[data-spec="yield"] .disc-dot, [data-spec="yield"].has-disc, [data-spec="yield"][aria-describedby]').count() > 0); await s.shot('puissance-390');
    await page.click('[data-spec="yield"]'); await pause(300);
    check('Rendement : 1 → 1,1 par bloc, coût et durée', /Actuel\s*1\s*par bloc[\s\S]*Niveau 1\s*1,1\s*par bloc[\s\S]*1\s?h[\s\S]*25\s?000/.test(await s.card()), (await s.card()).replace(/\s+/g, ' ')); await s.shot('rendement-390');
    check('390 : mise en page', await s.fits() === 'ok', await s.fits()); check('390 : action visible sans défiler', await s.seen('.vil-fg-go') === 'ok', await s.seen('.vil-fg-go'));
    await page.click('.vil-fg-go'); await pause(400); await s.shot('fenetre-390'); await page.goBack().catch(() => null); await pause(300);
    check('Retour ferme la fenêtre, rien débité', !yields(a).length && qty(a, 'charbon') === 60 && await page.locator('.vil-fg-card').count() === 1);
    await page.click('.vil-fg-go'); await pause(400); await page.locator('.vil-modal-yes').dblclick(); await pause(900);
    check('lancé et payé une fois', yields(a)[0]?.work_target === 1 && qty(a, 'charbon') === 55 && /Rendement niveau 1/.test(await s.card()), await s.card()); await s.shot('travaux-390');
    await page.click('[data-track="gres"]'); await pause(200); check('autre matériau : occupé, nommé', /déjà : Pierre/.test(await s.card()) && await page.isDisabled('.vil-fg-go'));
    await page.click('[data-track="pierre"]'); await page.click('[data-spec="power"]'); await pause(200); check('Puissance libre pendant ce temps', await page.isEnabled('.vil-fg-go'));
    db.prepare('UPDATE village_yields SET work_started_ms = work_started_ms - 3600000, work_ends_ms = work_ends_ms - 3600000 WHERE user_id = ?').run(a.uid);
    await s.home(); await s.forge(); await page.click('[data-spec="yield"]'); await pause(200);
    check('niveau 1 acquis hors ligne, niveau 2 proposé', /Actuel\s*1,1[\s\S]*Niveau 2\s*1,2/.test(await s.card())); await s.shot('niveau1-390');
    // Vrais coups de pioche : dixièmes = blocs de pierre comptés à la main par le serveur
    await page.evaluate(() => { switchView('dig'); }); await pause(300); const q0 = qty(a, 'pierre'), blk = await page.locator('#block').boundingBox(), n = () => page.evaluate(() => GameState.seasonStats.manualByType.pierre || 0), n0 = await n(), end = Date.now() + 70_000;
    let sheet = null;
    for (let i = 0; Date.now() < end && (await n() < n0 + 10 || !sheet); i++) {
      if (!sheet && await page.evaluate(() => Blocks.idOf(Blocks.current.type)) === 'pierre') { sheet = await page.evaluate(async () => { await _loadSouvenirBonuses(); const box = document.createElement('div'); box.innerHTML = HudSheets.blockHtml ? HudSheets.blockHtml(HudSheets.blockModel()) : ''; return box.textContent; }); }
      const box = page.locator('#chest-modal:not([hidden]) #btn-collect-chest'); if (await box.count()) { await box.click(); await pause(400); }   // coffre miné : fermé comme un joueur
      await page.mouse.click(blk.x + blk.width / 2 + (i * 7) % 23 - 11, blk.y + blk.height / 2 + (i * 5) % 19 - 9); await pause(170 + (i * 37) % 90);
    }
    const got = await n() - n0; await page.evaluate(async () => { Save.save(); await _syncToCloud(); }); await pause(1500); await page.evaluate(async () => { Save.save(); await _syncToCloud(); }); await pause(800);
    const f = db.prepare("SELECT * FROM inventory_fractions WHERE user_id = ? AND item = 'pierre'").get(a.uid) || { blocks: 0, cents: 0, rest: 0 };
    check('vrai minage : 0,1 par pierre cassée à la main', got >= 1 && f.blocks >= 1 && f.blocks <= got && f.cents === f.blocks * 10, JSON.stringify({ got, blocks: f.blocks, cents: f.cents, stock: [q0, qty(a, 'pierre')] }));
    check('fiche du bloc : récolte à la main', /Récolte à la main : 1,1 par bloc/.test(sheet || ''), (sheet || '').slice(0, 120));
    await page.evaluate(() => { switchView('collection'); }); await page.evaluate(() => { document.querySelector('[data-disc-node="coll:inventory"]')?.click(); }); await page.waitForSelector('.inv-row'); await pause(500);
    const row = await page.locator('.inv-row', { hasText: 'Pierre' }).first().innerText(); check('inventaire : dixièmes exacts et bonus par bloc', new RegExp(`${qty(a, 'pierre')},${f.rest / 10}\\b`).test(row) && /0,1/.test(row), row.replace(/\s+/g, ' ')); await s.shot('inventaire-390'); await s.ctx.close();
  };
  const small = async () => {
    const s = await open(b, 320, 640, true); await s.home(); await rich(s);
    for (const [l, re] of [['fr', /Rendement/], ['en', /Yield[\s\S]*per block/], ['nl', /Opbrengst[\s\S]*per blok/], ['es', /Rendimiento[\s\S]*por bloque/]]) {
      await s.page.evaluate(x => { localStorage.setItem('dig_lang', x); I18n.setLang(x); }, l); await s.forge(); await s.page.click('[data-spec="yield"]'); await pause(300);
      check(`320 ${l}`, re.test(await s.card()) && !/undefined|\bfy_/.test(await s.page.innerText('.vil-bscreen')) && await s.fits() === 'ok', await s.fits()); await s.shot(`rendement-320-${l}`);
    }
    check('320 : action visible sans défiler', await s.seen('.vil-fg-go') === 'ok', await s.seen('.vil-fg-go')); await s.ctx.close();
  };
  const pc = async () => {
    const s = await open(d, 1280, 900, false), { page } = s; await s.home(); await rich(s); await s.forge();
    await page.focus('[data-spec="yield"]'); await page.keyboard.press('Enter'); await pause(300); check('PC : clavier, focus gardé', await page.evaluate(() => document.activeElement.dataset.spec) === 'yield');
    check('PC : mise en page', await s.fits() === 'ok', await s.fits()); await s.shot('rendement-pc');
    const ad = await s.ctx.newPage(); ad.on('pageerror', e => errors.push(`admin ${e.message}`)); await ad.goto(BASE + '/'); const h = { Authorization: `Bearer ${process.env.ADMIN_SECRET}`, 'Content-Type': 'application/json' };
    const v = await (await fetch(`${BASE}/api/admin/yield`, { headers: h })).json(); check('panel : barème et statistiques', v.version === 1 && v.levels?.length === 5 && v.feature === 'public', JSON.stringify(v).slice(0, 80));
    check('panel fermé sans droit', (await fetch(`${BASE}/api/admin/yield`)).status >= 401); await s.ctx.close();
  };
  for (const r of await Promise.allSettled([main(), small(), pc()])) if (r.status === 'rejected') check('parcours complet', false, r.reason.stack);
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close(); db.close(); console.log(results.join('\n'));
  process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
