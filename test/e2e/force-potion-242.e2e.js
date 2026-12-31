/**
 * Parcours Chromium réel #242 — Potion de Force. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 * 390 : préparer → récupérer (échéance avancée en base) → boire sur l'écran Dig → coups réels avant / pendant / après les 30 s, refus avec la Rage ·
 * 320 : profondeur requise, essai complet · PC : panneau et essai · 320 en/nl/es · carte du panel.
 *   RATE_LIMIT=off DB_FILE=… PORT=3128 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=… DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/force-potion-242.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');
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
  const season = db.prepare('SELECT id FROM seasons ORDER BY id DESC').get().id;
  const prepare = async (tag, depth) => {
    const USER = `f242${tag}${RUN}`, r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, w] of [['maison', 12, 4], ['alchimie', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, 1, '2026-12-01 00:00:00')").run(uid, t, x, w, w);
    for (const [i, q] of Object.entries({ baies: 30, herbes: 40, viande: 12 })) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, i, q);
    if (depth) db.prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET max_depth = excluded.max_depth').run(season, uid, depth);
    return { USER, uid };
  };
  const real = uid => JSON.stringify(['inventory_stock', 'inventory_ledger', 'potion_crafts', 'potion_stock', 'potion_ledger', 'potion_effects', 'rage_state', 'rage_sessions'].map(t => db.prepare(`SELECT ${t === 'rage_state' ? 'gauge, total_hits' : '*'} FROM ${t} WHERE user_id = ?`).all(uid)));   // rage_state : heure de la sauvegarde automatique exclue
  const own = (uid, i) => db.prepare('SELECT qty FROM potion_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
  const A = { a: await prepare('a', 200), b: await prepare('b', 20), c: await prepare('c', 300), d: await prepare('d', 300) };
  for (const k of ['a', 'c', 'd']) db.prepare("INSERT INTO potion_stock (user_id, item, qty) VALUES (?, 'force', ?)").run(A[k].uid, k === 'a' ? 1 : 2);
  for (const k of ['a', 'c']) db.prepare("INSERT INTO potion_stock (user_id, item, qty) VALUES (?, 'rage_1', 1)").run(A[k].uid);
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /potions|rage|quick-trial|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const dig = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' }); await page.waitForSelector('.rage-pbtn'); await pause(700); for (let i = 0; i < 12 && await page.evaluate(() => { if (!discoveryOpen()) return false; document.getElementById('btn-discovery-close').click(); return true; }); i++) await pause(450); };   // paliers et souvenirs annoncés : fermés comme un joueur
    const lab = async () => { await dig(); await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(600); await page.evaluate(() => DigVillage.goTo('alchimie')); await page.waitForSelector('.vil-alch-tabs'); await page.click('.vil-alch-tabs [data-tab="potions"]'); await pause(400); const k = page.locator('.vil-potions .vil-key:nth-child(4)'); if (await k.isEnabled()) await k.click(); await pause(250); };
    return { ctx, page, dig, lab, txt: s => page.innerText(s || '.vil-bscreen'), shot: n => page.screenshot({ path: `${SHOTS}/f242-${n}.png` }),
      press: async re => { await page.waitForFunction(r => new RegExp(r).test(document.querySelector('.fyd-box [data-k="main"]')?.textContent || ''), re, { timeout: 40000 }); await page.click('.fyd-box [data-k="main"]'); } };
  };
  /** Aucun débordement ni texte coupé, boutons ≥ 43 px, images chargées, action visible sans défiler. */
  const fits = async (s, name, root = '.vil-bscreen', act = null) => { const r = await s.page.evaluate(([root, act]) => {
    const box = document.querySelector(root); if (!box) return `absent : ${root}`; if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth + 1) return 'déborde';
    const vis = e => e.getClientRects().length && !e.closest('.vil-hero');
    const low = [...box.querySelectorAll('button')].filter(b => vis(b) && b.offsetHeight < 43).map(b => b.textContent || b.className); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, li, b, span')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    const bad = [...box.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src); if (bad.length) return `image : ${bad.join()}`;
    if (/\b(rage_\d|po_\w+|f_\w+|undefined|NaN|BÊTA|TEST)\b|\{\w+\}/.test(box.innerText)) return `texte brut : ${box.innerText}`;
    if (!act) return true; const g = box.querySelector(act); if (!g) return `action absente : ${act}`; const b = g.getBoundingClientRect(); return (b.top >= 0 && b.bottom <= innerHeight) || `action hors écran (${Math.round(b.bottom)} / ${innerHeight})`;
  }, [root, act]); check(`${name} : tient à l'écran`, r === true, String(r)); };
  const openPop = async s => { await s.page.locator('.rage-pbtn').first().click(); await pause(300); };
  /** Un vrai coup sur le bloc : dégâts retirés, mesurés dans le jeu. */
  const strike = s => s.page.evaluate(async () => { Blocks.current.hp = Blocks.current.maxHp = 500; const h = Blocks.current.hp, b = document.getElementById('block').getBoundingClientRect(), o = { bubbles: true, cancelable: true, clientX: b.x + b.width * (.3 + Math.random() * .4), clientY: b.y + b.height * (.3 + Math.random() * .4), pointerId: 1, isPrimary: true, button: 0 }; const e = document.getElementById('block'); e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); e.dispatchEvent(new MouseEvent('click', o)); return Math.round((h - Blocks.current.hp) * 100) / 100; });
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true), uid = A.a.uid, mat = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
      await s.lab(); await fits(s, 'Force 390', '.vil-bscreen', '.vil-po-act'); await s.shot('atelier-390'); check('effet affiché', /\+5/.test(await s.txt()) && /30 s/.test(await s.txt()), await s.txt());
      await s.page.click('.vil-po-act'); await pause(250); check('confirmation avant dépense', mat('herbes') === 40); await s.shot('confirmer-390'); await s.page.locator('.vil-confirm .vil-btn-primary').first().click(); await s.page.waitForSelector('.vil-works'); check('débit exact', mat('herbes') === 36 && mat('viande') === 10); await s.shot('attente-390');
      db.exec('DROP TRIGGER IF EXISTS trg_potion_crafts_once'); db.prepare('UPDATE potion_crafts SET started_ms = started_ms - 600000, ready_ms = ready_ms - 600000 WHERE user_id = ?').run(uid);   // base de TEST : échéance avancée
      await s.lab(); await s.page.click('.vil-po-act'); await pause(800); check('récupérée', own(uid, 'force') === 2, String(own(uid, 'force')));
      await s.dig(); const before = await strike(s); await openPop(s); await fits(s, 'panneau 390', '.rage-pick'); await s.shot('panneau-390'); await s.page.click('.rage-drink.is-force'); await s.page.waitForSelector('.rage-force'); await pause(500);
      const during = await strike(s); check('pendant : exactement +5', Math.abs(during - before - 5) < 0.001, `${before} → ${during}`); await fits(s, 'effet 390', '.rage-force'); await s.shot('effet-390'); check('une seule potion bue', own(uid, 'force') === 1);
      const codes = await s.page.evaluate(async () => { const out = []; for (const [u, b] of [['/api/rage/force', {}], ['/api/rage/activate', { source: 'potion', item: 'rage_1' }]]) out.push((await _apiFetch('POST', u, { ...b, controllerId: _tabId, requestId: crypto.randomUUID() })).data.code); return out; });
      check('seconde Force et Rage refusées, rien perdu', codes.join() === 'force_active,force_active' && own(uid, 'force') === 1 && own(uid, 'rage_1') >= 1, codes.join()); errors.splice(0, errors.length, ...errors.filter(e => !/api\/rage\/(force|activate)/.test(e)));
      await s.page.reload(); await s.page.waitForSelector('.rage-force'); await pause(600); check('F5 : effet et temps retrouvés', /\+5/.test(await s.txt('.rage-force'))); await s.shot('f5-390'); check('F5 : ligne « Pioche » à jour', /\b6\b/.test(await s.txt('#block-reward')), await s.txt('#block-reward'));
      await s.page.waitForFunction(() => !document.querySelector('.rage-force'), null, { timeout: 40000 }); const eff = db.prepare('SELECT ends_ms - started_ms d FROM potion_effects WHERE user_id = ?').all(uid); check('durée serveur : 30 s', eff.length === 1 && eff[0].d === 30000);
      const after = await strike(s); check('après : dégâts normaux', after === before, `${before} / ${after}`); await s.shot('apres-390'); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true); await s.lab(); check('profondeur requise dite', /150 m/.test(await s.txt()), await s.txt()); check('bouton inactif', await s.page.locator('.vil-po-act').isDisabled().catch(() => true)); await fits(s, 'verrou 320'); await s.shot('verrou-320');
      const before = real(A.b.uid), t = Date.now(); await openTrial(s.page, 'force_trial'); await s.page.waitForSelector('.fyd-block'); await pause(300); check('phrase d\'isolation', /Essai gratuit : aucune ressource réelle/.test(await s.txt('.fyd-box'))); await fits(s, 'essai départ 320', '.fyd-box'); await s.shot('essai-320');
      const breakIt = async n => { for (let i = 0; i < n; i++) { await s.page.click('.fyd-block'); await pause(60); } }, stats = () => s.txt('.fyd-stats');
      await breakIt(7); await s.press('Préparer'); await s.press('Récupérer'); await s.press('Boire'); await s.page.waitForSelector('[data-k="again"]'); await breakIt(5); check('7 coups avant, 5 pendant', /7[^]*5/.test(await stats()), await stats()); await fits(s, 'essai effet 320', '.fyd-box'); await s.shot('essai-effet-320');
      await s.page.click('[data-k="again"]'); await pause(400); await s.shot('essai-refus-320'); check('refus expliqué', /Rien n'a été consommé/.test(await s.txt('.fyd-box'))); await s.page.click('[data-k="rage"]'); await pause(400); check('stock gardé', /En stock : 1/.test(await s.txt('.fyd-box')));
      await s.page.waitForSelector('.fyd-done', { timeout: 40000 }); await breakIt(7); check('après : 7 coups', /7[^]*5[^]*7/.test(await stats()), await stats()); await fits(s, 'essai fin 320', '.fyd-box'); await s.shot('essai-fin-320');
      check('essai complet en moins de 3 min', Date.now() - t < 180000); results.push(`     durée de l'essai : ${Math.round((Date.now() - t) / 1000)} s`); const now = real(A.b.uid); check('essai : rien de réel ne change', now === before, `${before} → ${now}`);
      errors.splice(0, errors.length, ...errors.filter(e => !/409.*quick-trial\/force/.test(e))); await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.lab(); await fits(s, 'PC'); await s.shot('atelier-pc'); await s.dig(); await openPop(s); await fits(s, 'panneau PC', '.rage-pick'); await s.shot('panneau-pc');
      await s.page.click('.rage-drink.is-force'); await s.page.waitForSelector('.rage-force'); await pause(400); await fits(s, 'effet PC', '.rage-force'); await s.shot('effet-pc'); await s.page.click('.stat-pick-val'); await pause(400); check('fiche des dégâts : Force +5', /Potion de Force[^]{0,20}\+5/.test(await s.page.innerText('body'))); await s.shot('fiche-pc'); await s.page.keyboard.press('Escape'); await pause(200);
      await openTrial(s.page, 'force_trial'); await s.page.waitForSelector('.fyd-block'); await fits(s, 'essai PC', '.fyd-box'); await s.shot('essai-pc'); await s.page.keyboard.press('Escape'); await pause(200); check('Échap ferme l\'essai', await s.page.locator('.fyd-box').count() === 0); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true); let first = true;
      for (const l of ['en', 'nl', 'es']) {
        await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.lab(); await fits(s, `${l} atelier`, '.vil-bscreen', '.vil-po-act'); await s.shot(`atelier-${l}-320`);
        await s.dig(); if (first) { await openPop(s); await fits(s, `${l} panneau`, '.rage-pick', '.rage-drink.is-force'); await s.shot(`panneau-${l}-320`); await s.page.click('.rage-drink.is-force'); first = false; }
        await s.page.waitForSelector('.rage-force', { timeout: 4000 }).then(async () => { await fits(s, `${l} effet`, '.rage-force'); await s.shot(`effet-${l}-320`); }).catch(() => results.push(`     ${l} : effet déjà fini`));
        await openTrial(s.page, 'force_trial'); await s.page.waitForSelector('.fyd-block'); await fits(s, `${l} essai`, '.fyd-box'); await s.shot(`essai-${l}-320`); await s.page.keyboard.press('Escape'); await pause(150);
      } await s.ctx.close();
    },
    admin: async () => {
      if (!ADMIN) return; const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`admin ${e.message}`)); page.on('dialog', d => d.accept());
      await page.goto(`${BASE}/admin/`); await page.fill('input[type=password]', ADMIN); await page.keyboard.press('Enter'); await pause(1200); await page.goto(`${BASE}/admin/#village/alchemy`); await page.waitForSelector('#pot-rows tr[data-item="force"]'); await page.locator('#pot-card').scrollIntoViewIfNeeded(); await pause(300); await page.screenshot({ path: `${SHOTS}/f242-admin.png` });
      const save = async v => { await page.fill('#pot-force-damage', v); await page.click('#pot-save'); await pause(600); return page.innerText('#pot-msg'); };
      check('panel : valeur lue', await page.inputValue('#pot-force-damage') === '5'); check('panel : hors bornes refusé', /entre/.test(await save('50'))); check('panel : enregistré', /enregistrés/.test(await save('4.5'))); await save('5'); await ctx.close();
    },
  };
  const { admin, ...players } = jobs;
  for (const set of [players, { admin }]) await Promise.all(Object.entries(set).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n').slice(0, 4).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
