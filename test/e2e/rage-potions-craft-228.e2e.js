/**
 * Parcours Chromium réel #228 — potions de Rage à l'Atelier d'alchimie. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 * 390 : préparer → attendre (échéance avancée en base) → récupérer → boire sur l'écran Dig · 320 sans ressource : où trouver, essai complet · PC : essai
 * au clavier · 320 en/nl/es · carte du panel.
 *   RATE_LIMIT=off DB_FILE=… PORT=3128 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=… DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/rage-potions-craft-228.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3128', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', ADMIN = process.env.DIG_E2E_ADMIN;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const RUN = Date.now() % 1000000, results = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ` — ${extra}` : ''}`);

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const prepare = async (tag, mats) => {
    const USER = `pot228${tag}${RUN}`, r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, w] of [['maison', 12, 4], ['alchimie', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, 1, '2026-12-01 00:00:00')").run(uid, t, x, w, w);
    for (const [i, q] of Object.entries(mats)) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, i, q);
    return { USER, uid };
  };
  const real = uid => JSON.stringify(['inventory_stock', 'inventory_ledger', 'village_buildings', 'village_ops', 'potion_crafts', 'potion_stock', 'potion_ledger', 'rage_sessions'].map(t => db.prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(uid)));
  const RICH = { baies: 30, herbes: 40, viande: 12, croc: 3, corne: 2, ble: 9, charbon: 20 };
  const A = { a: await prepare('a', RICH), b: await prepare('b', { herbes: 3 }), c: await prepare('c', {}), d: await prepare('d', RICH) };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /potions|quick-trial|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const dig = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' }); };
    const lab = async (tab = 'potions') => { await dig(); await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(600); await page.evaluate(() => DigVillage.goTo('alchimie')); await page.waitForSelector('.vil-alch-tabs'); if (tab) await page.click(`.vil-alch-tabs [data-tab="${tab}"]`); await pause(400); };
    return { ctx, page, dig, lab, txt: s => page.innerText(s || '.vil-bscreen'), shot: n => page.screenshot({ path: `${SHOTS}/p228-${n}.png` }),
      press: async re => { await page.waitForFunction(r => new RegExp(r).test(document.querySelector('.fyd-box [data-k="main"]')?.textContent || ''), re, { timeout: 35000 }); await page.click('.fyd-box [data-k="main"]'); } };
  };
  /** Aucun débordement ni texte coupé, boutons ≥ 43 px, images chargées, action visible sans défiler. */
  const fits = async (s, name, root = '.vil-bscreen', act = null) => { const r = await s.page.evaluate(([root, act]) => {
    const box = document.querySelector(root); if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth + 1) return 'déborde';
    const vis = e => e.getClientRects().length && !e.closest('.vil-hero');
    const low = [...box.querySelectorAll('button')].filter(b => vis(b) && b.offsetHeight < 43).map(b => b.textContent || b.className); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, li, b, span')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    const bad = [...box.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src); if (bad.length) return `image : ${bad.join()}`;
    if (/\b(rage_\d|po_\w+|undefined|NaN|BÊTA|TEST)\b/.test(box.innerText)) return `texte brut : ${box.innerText}`;
    if (!act) return true; const g = box.querySelector(act); if (!g) return `action absente : ${act}`; const b = g.getBoundingClientRect(); return (b.top >= 0 && b.bottom <= innerHeight) || `action hors écran (${Math.round(b.bottom)} / ${innerHeight})`;
  }, [root, act]); check(`${name} : tient à l'écran`, r === true, String(r)); };
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true), uid = A.a.uid, own = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
      await s.lab(null); await fits(s, 'catalyseurs 390'); check('catalyseurs ouverts par défaut, inchangés', /−10 min/.test(await s.txt())); await s.shot('catalyseurs-390');
      await s.page.click('.vil-alch-tabs [data-tab="potions"]'); await pause(300); await fits(s, 'potions 390', '.vil-bscreen', '.vil-po-act'); await s.shot('potion1-390');
      for (const n of [2, 3]) { await s.page.click(`.vil-potions .vil-key:nth-child(${n})`); await pause(250); await fits(s, `potion ${n} 390`, '.vil-bscreen', '.vil-po-act'); await s.shot(`potion${n}-390`); }
      check('potion III : 90 s et ses ingrédients', /90 s/.test(await s.txt()) && /Corne/.test(await s.txt())); await s.page.click('.vil-potions .vil-key:nth-child(1)'); await pause(200);
      await s.page.click('.vil-po-act'); await pause(250); await s.shot('confirmer-390'); check('confirmation avant dépense, rien débité', own('baies') === 30);
      await s.page.locator('.vil-confirm .vil-btn-primary').first().dblclick().catch(() => {}); await s.page.waitForSelector('.vil-works'); await pause(300);
      check('débit unique', own('baies') === 24 && own('herbes') === 34 && db.prepare('SELECT COUNT(*) n FROM potion_crafts WHERE user_id = ?').get(uid).n === 1, `${own('baies')}`); await fits(s, 'préparation 390'); await s.shot('attente-390');
      await s.lab(null); check('F5 : préparation retrouvée, onglet ouvert', await s.page.locator('.vil-works').isVisible());
      db.exec('DROP TRIGGER trg_potion_crafts_once'); db.prepare('UPDATE potion_crafts SET started_ms = started_ms - 600000, ready_ms = ready_ms - 600000 WHERE user_id = ?').run(uid);   // base de TEST : échéance avancée
      await s.lab(null); await fits(s, 'prête 390', '.vil-bscreen', '.vil-po-act'); await s.shot('prete-390'); await s.page.click('.vil-po-act'); await s.page.waitForFunction(() => /en stock : 1/.test(document.querySelector('.vil-bscreen').innerText)); await s.shot('recuperee-390');
      await s.dig(); await pause(1200); await s.shot('dig-390');
      const r = await s.page.evaluate(async () => { await DigRage.load(); const v = await (await fetch('/api/rage')).json().catch(() => null); return v && (v.potions || []).map(p => p.owned); }); check('écran Dig : potion disponible', !!r && r[0] === 1, JSON.stringify(r)); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true); await s.lab(); check('manque : régime et lieu', /Baies des bois : .*Herbivore.*Lisière/.test(await s.txt()), await s.txt()); check('bouton inactif', await s.page.locator('.vil-po-act').isDisabled()); await fits(s, 'manque 320'); await s.shot('manque-320');
      await s.page.click('.vil-potions .vil-key:nth-child(3)'); await pause(250); check('blé : se cultive', /Blé : 🌱/.test(await s.txt())); await fits(s, 'manque III 320'); await s.shot('manque3-320'); await s.page.locator('.vil-to-grow').scrollIntoViewIfNeeded(); await s.shot('manque3-bas-320'); await s.page.click('.vil-to-grow'); await pause(400); check('chemin vers les cultures', await s.page.locator('.vil-bscreen').count() === 0); await s.shot('vers-cultures-320');
      await s.lab(); const before = real(A.b.uid), t = Date.now(), go = s.page.locator('.vil-quick-go[data-trial="potion"]:visible').first(); await go.scrollIntoViewIfNeeded(); await go.click(); await s.page.waitForSelector('.fyd-pic'); await pause(400);
      check('essai : phrase d\'isolation', /Essai gratuit : aucune ressource réelle/.test(await s.txt('.fyd-box'))); await fits(s, 'essai départ 320', '.fyd-box', '[data-k="main"]'); await s.shot('essai-320');
      for (let i = 0; i < 3; i++) { await s.press('Préparer'); await s.press('Récupérer'); await pause(300); if (i < 2) await s.shot(`essai-${i + 1}-320`); }
      await s.page.waitForSelector('.fyd-done'); await pause(300); await fits(s, 'essai fin 320', '.fyd-box'); await s.shot('essai-fin-320'); check('essai complet en moins de 60 s', Date.now() - t < 60000, `${Date.now() - t}`); results.push(`     durée de l'essai : ${Math.round((Date.now() - t) / 1000)} s`); check('essai : rien de réel ne change', real(A.b.uid) === before); await s.ctx.close();
    },
    c: async () => { const s = await open(A.c.USER, 1280, 900, false); await s.lab(); await fits(s, 'PC'); await s.shot('pc'); await s.page.locator('.vil-quick-go[data-trial="potion"]:visible').first().click(); await s.page.waitForSelector('.fyd-pic'); await fits(s, 'essai PC', '.fyd-box', '[data-k="main"]'); await s.shot('essai-pc'); await s.page.keyboard.press('Escape'); await pause(200); check('Échap ferme l\'essai', await s.page.locator('.fyd-box').count() === 0); await s.ctx.close(); },
    d: async () => { const s = await open(A.d.USER, 320, 640, true); for (const l of ['en', 'nl', 'es']) { await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.lab(); await s.page.click('.vil-potions .vil-key:nth-child(3)'); await pause(250); await fits(s, `${l} potions`, '.vil-bscreen', '.vil-po-act'); await s.shot(`potions-${l}-320`); await s.page.locator('.vil-quick-go[data-trial="potion"]:visible').first().click(); await s.page.waitForSelector('.fyd-pic'); await fits(s, `${l} essai`, '.fyd-box', '[data-k="main"]'); await s.shot(`essai-${l}-320`); await s.page.keyboard.press('Escape'); await pause(150); } await s.ctx.close(); },
    admin: async () => {
      if (!ADMIN) return; const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`admin ${e.message}`)); page.on('dialog', d => d.accept());
      await page.goto(`${BASE}/admin/`); await page.fill('input[type=password]', ADMIN); await page.keyboard.press('Enter'); await pause(1200); await page.goto(`${BASE}/admin/#village/alchemy`); await page.waitForSelector('#pot-rows tr'); await page.locator('#pot-card').scrollIntoViewIfNeeded(); await pause(300); await page.screenshot({ path: `${SHOTS}/p228-admin.png` });
      const row = page.locator('#pot-rows tr[data-item="rage_1"]'); check('panel : recette lue', await row.locator('.pot-recipe').inputValue() === 'baies=6; herbes=6', await row.locator('.pot-recipe').inputValue());
      const save = async t => { await row.locator('.pot-recipe').fill(t); await page.click('#pot-save'); await pause(500); const m = await page.innerText('#pot-msg'); await page.evaluate(() => { document.getElementById('pot-msg').textContent = ''; }); return m; };
      check('panel : gemmes refusées', /ni gemmes/.test(await save('baies=6; gems=1'))); const mine = await save('pierre=2'); check('panel : matériau de mine refusé', /refusé/.test(mine), mine); const saved = await save('baies=5; herbes=6'); check('panel : enregistré', /enregistrés/.test(saved), saved); await save('baies=6; herbes=6'); await ctx.close();
    },
  };
  const { admin, ...players } = jobs;   // le panel change une recette : après les joueurs
  for (const set of [players, { admin }]) await Promise.all(Object.entries(set).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n').slice(0, 4).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
