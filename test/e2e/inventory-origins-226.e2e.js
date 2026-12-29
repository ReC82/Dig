/**
 * Parcours Chromium réel #226 — inventaire filtré par provenance (Collection et village) : 390, 320, PC, langues ; objet à plusieurs
 * provenances, vente, recherche, liste relue après un gain (clé, lingot, blé, expédition) sans recharger. Serveur de TEST seulement (base neuve).
 *
 *   RATE_LIMIT=off DB_FILE=test-226.sqlite PORT=3226 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3226 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/inventory-origins-226.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3226';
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
  const prepare = async (tag, stock) => {
    const USER = `rac226${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    for (const [id, q] of Object.entries(stock)) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, id, q);
    return { USER, uid };
  };
  const FULL = { pierre: 140, terre_meuble: 60, charbon: 35, minerai_fer: 12, diamant: 1, bois: 22, viande: 3, roseau: 4, graine_ble: 2, planche_bois: 5, seau_eau: 1 };
  const a = await prepare('a', FULL), b = await prepare('b', { charbon: 5 });
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
    await page.waitForFunction(() => _invAccess.inventory); await page.evaluate(() => { switchView('collection'); _setCollectionTab('inventory'); });
    await page.waitForSelector('#inventory-panel .inv-row'); await pause(500);
    return { ctx, page, shot: n => page.screenshot({ path: `${SHOTS}/r226-${n}.png` }) };
  };
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.inv-list, .inv-list *, .inv-filter *, .inv-top *')].some(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }));
  const cut = p => p.evaluate(() => [...document.querySelectorAll('.inv-from, .inv-o, .inv-f')].some(e => e.scrollWidth > e.clientWidth + 1));
  const rows = p => p.evaluate(() => [...document.querySelectorAll('.inv-row')].map(r => `${r.querySelector('.inv-name').textContent}=${r.querySelector('.inv-qty').textContent}`));
  const pick = async (p, k) => { await p.click(`.inv-f[data-origin="${k}"]`); await pause(150); return rows(p); };
  const has = (l, x) => l.filter(r => r.startsWith(`${x}=`)).length;

  { // 390 : filtres, quantités, objet à deux provenances, vente, recherche, gains sans recharger
    const s = await open(a.USER, 390, 844, true), p = s.page;
    const all = await rows(p); await s.shot('tout-390');
    check('Tout par défaut : chaque objet une seule fois', all.length === Object.keys(FULL).length && has(all, 'Pierre') === 1 && await p.getAttribute('.inv-f[data-origin="all"]', 'aria-pressed') === 'true', all.join(' · '));
    check('aucun débordement ni texte coupé, boutons ≥ 44 px sur une rangée', !(await wide(p)) && !(await cut(p)) && await p.evaluate(() => { const l = [...document.querySelectorAll('.inv-f')].map(e => e.getBoundingClientRect()); return l.length === 5 && l.every(r => r.width >= 44 && r.height >= 44 && r.top === l[0].top); }));
    check('chaque bouton a un nom, chaque ligne sa provenance', await p.evaluate(() => [...document.querySelectorAll('.inv-f')].every(e => e.getAttribute('aria-label')) && [...document.querySelectorAll('.inv-row')].every(r => r.querySelector('.inv-o span:last-child')?.textContent)));
    const mine = await pick(p, 'mining'); await s.shot('minage-390');
    check('Minage : pierre, charbon… sans bois ni planche', has(mine, 'Pierre') && has(mine, 'Charbon') && mine.length === 5 && mine.includes('Pierre=140'), mine.join(' · '));
    check('note des provenances multiples, sans total trompeur', await p.isVisible('.inv-shared') && /^Minage · 5 types$/.test(await p.innerText('.inv-total')), await p.innerText('.inv-total'));
    const exp = await pick(p, 'expedition'); await s.shot('expeditions-390');
    check('Expéditions : bois, viande, roseaux, graine, et la même pierre (quantité totale)', exp.length === 5 && exp.includes('Pierre=140') && exp.includes('Bois=22'), exp.join(' · '));
    const craft = await pick(p, 'crafting'); check('Fabrication : planches seulement', craft.length === 1 && craft[0] === 'Planche de bois=5', craft.join());
    const crop = await pick(p, 'crops'); check('Cultures : roseaux (aussi cultivables)', crop.length === 1 && crop[0] === 'Roseaux=4', crop.join());
    await p.fill('.inv-search', 'pier'); await pause(150); check('recherche dans un filtre : aucun résultat, lisible', (await rows(p)).length === 0 && await p.isVisible('.inv-none')); await p.fill('.inv-search', '');
    // Gains pendant que l'écran est ouvert : clé, lingot, blé et butin écrits par le serveur → liste à jour à la sauvegarde suivante
    await pick(p, 'crafting'); await p.focus('.inv-search');
    db.prepare("INSERT INTO chest_key_stock (scope, user_id, item, qty) VALUES ('real', ?, 'cle_commun', 1)").run(a.uid);
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'lingot_fer', 2), (?, 'ble', 4)").run(a.uid, a.uid);
    db.prepare("INSERT INTO leather_gear (user_id, item, slot, craft_id, creature_uuid) VALUES (?, 'sacoche_recolte', 'sacoche', ?, ?)").run(a.uid, RUN, crypto.randomUUID());
    db.prepare("UPDATE inventory_stock SET qty = qty + 3 WHERE user_id = ? AND item = 'bois'").run(a.uid);
    const done = await p.evaluate(() => DigMonuments.refresh()); await pause(200); await s.shot('fabrication-390');
    const craft2 = await rows(p); check('clé, lingot et sacoche visibles sans recharger, filtre et focus gardés', done && ['Clé de vieille caisse=1', 'Lingot de fer=2', 'Sacoche de récolte=1', 'Planche de bois=5'].every(x => craft2.includes(x)) && craft2.length === 4 && await p.evaluate(() => document.activeElement.className === 'inv-search'), craft2.join(' · '));
    const crop2 = await pick(p, 'crops'); await s.shot('cultures-390'); check('blé récolté dans Cultures', crop2.includes('Blé=4') && crop2.length === 2, crop2.join()); check('bois d\'expédition à jour', (await pick(p, 'expedition')).includes('Bois=25'));
    check('relecture limitée (20 s)', await p.evaluate(() => DigMonuments.refresh()) === false);
    const all2 = await pick(p, 'all'); check('Tout : rien ne manque, aucun doublon', all2.length === Object.keys(FULL).length + 4 && new Set(all2).size === all2.length);
    // Vente depuis un filtre : même formulaire, stock exact ; clés et sacoches jamais vendables
    await pick(p, 'mining'); const sell = p.locator('.inv-row', { hasText: 'Charbon' }).locator('.inv-sell');
    if (await sell.count()) {
      await sell.click(); await p.fill('.inv-sell-qty', '5'); await s.shot('vente-390'); await p.click('.inv-sell-confirm'); await pause(1500);
      const q = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(a.uid).qty;
      check('vente de 5 charbons : 30 en base et à l\'écran, filtre gardé', q === 30 && (await rows(p)).includes('Charbon=30') && await p.getAttribute('.inv-f[data-origin="mining"]', 'aria-pressed') === 'true', String(q));
      await pick(p, 'crafting'); check('objets fabriqués sans bouton Vendre', await p.locator('.inv-row .inv-sell').count() === 0);
    } else check('vente ouverte dans la base de test', false);
    await p.click('[data-disc-node="inv:egg"]'); await pause(300); check('Objets spéciaux inchangé, sans filtre', await p.locator('.inv-filter').count() === 0 && await p.locator('.cr-pane').count() === 1);
    await s.ctx.close();
  }
  for (const [l, w] of [['fr', 320], ['es', 320], ['nl', 320], ['it', 320], ['en', 390]]) {
    const s = await open(a.USER, w, 640, true, l), p = s.page; const bad = [];
    for (const k of ['all', 'mining', 'crafting', 'expedition', 'crops']) { await pick(p, k); if (await wide(p) || await cut(p)) bad.push(k); if (k === 'expedition' || k === 'all') await s.shot(`${l}-${w}-${k}`); }
    check(`${l} ${w} : cinq filtres sans débordement ni coupure`, !bad.length, bad.join() || await p.innerText('.inv-total')); await s.ctx.close();
  }
  { const s = await open(b.USER, 320, 640, true), p = s.page; const n = await pick(p, 'crops'); await s.shot('vide-320'); check('état vide lisible, sans règle de vente inutile', !(await p.isVisible('.inv-sell-cap')) && !n.length && /récolte/.test(await p.innerText('.inv-none')), await p.innerText('.inv-none')); await s.ctx.close(); }
  { const s = await open(a.USER, 1280, 900, false), p = s.page; await s.shot('pc'); check('PC : nom au survol, sans débordement ni coupure', await p.getAttribute('.inv-f[data-origin="crops"]', 'title') === 'Cultures' && !(await wide(p)) && !(await cut(p)));
    await p.focus('.inv-f[data-origin="crops"]'); await p.keyboard.press('Enter'); await pause(150); check('clavier : filtre choisi, focus gardé', await p.evaluate(() => document.activeElement.dataset.origin === 'crops' && document.activeElement.getAttribute('aria-pressed') === 'true'));
    await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-bub-stock'); await pause(700); await p.click('.vil-bub-stock'); await p.waitForSelector('.vil-pg-stock .inv-filter'); await pause(300); await s.shot('village-pc'); check('page du village : mêmes filtres', await p.locator('.vil-pg-stock .inv-f').count() === 5); await s.ctx.close(); }
  await browser.close(); db.close();
})().catch(e => { results.push(`FAIL exception : ${e.message.slice(0, 600)}`); }).finally(() => {
  console.log(results.join('\n')); console.log(`Erreurs JS : ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(' | ')}` : ''}`);
  process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
});
