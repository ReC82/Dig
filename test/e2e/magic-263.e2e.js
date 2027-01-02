/**
 * Parcours Chromium réel #263 — Magie du mineur. Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test).
 * lody (prototype réel) 390 : fragment → atelier → apprendre → fabriquer → récupérer → Z au doigt → dégâts exacts → F5 → fin à la main ·
 * 320 : essai rapide complet, gestes ratés, 4 points au clavier · PC : souris, blocs protégés, sans mana · 320 en/nl/es · compte ordinaire · panel.
 *   RATE_LIMIT=off DB_FILE=… PORT=3128 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=… DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/magic-263.e2e.js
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
  const prepare = async (tag, { depth = 200, magic = null, name = `m263${tag}${RUN}` } = {}) => {
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `m263${tag}${RUN}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status} ${await r.text()}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, w] of [['maison', 12, 4], ...(magic === null ? [] : [['atelier_arcanes', 16, 2]])]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, 1, '2026-12-01 00:00:00')").run(uid, t, x, w, w);
    for (const i of ['charbon', 'minerai_fer', 'pierre']) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, 60)').run(uid, i);
    db.prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET max_depth = excluded.max_depth').run(season, uid, depth);
    if (magic > 0) db.prepare('INSERT INTO magic_players (user_id, found_ms, learned_ms, mana) VALUES (?, 1, 1, ?)').run(uid, magic);
    return { USER: name, uid };
  };
  const A = { a: await prepare('a', { name: 'lody' }), b: await prepare('b', { depth: 20 }), c: await prepare('c', { magic: 20 }), d: await prepare('d', { magic: 20 }) };
  // La décision d'ouverture attend le compte `lody`, absent d'une base neuve : même état posé ici
  db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('mining_magic', 'private', ?) ON CONFLICT(feature_key) DO UPDATE SET mode = 'private', private_ids = excluded.private_ids").run(JSON.stringify(['a', 'c', 'd'].map(k => A[k].uid)));
  const mana = uid => db.prepare('SELECT mana FROM magic_players WHERE user_id = ?').get(uid)?.mana, casts = uid => db.prepare('SELECT * FROM spell_casts WHERE user_id = ? ORDER BY id').all(uid);
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { setInterval(() => { if (document.querySelector('#discovery-modal:not(.hidden)')) document.getElementById('btn-discovery-close').click(); }, 150); if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push(`${user} ${e.message}`); });
    page.on('response', r => { if (r.status() >= 400 && /magic|assets/.test(r.url()) && !(r.status() === 404 && /api\/magic$/.test(r.url()))) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/'); await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const ready = async () => { await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' }); await pause(2200); };
    const dig = async () => { await page.goto(BASE + '/'); await ready(); };
    const shop = async () => { await dig(); await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(600); await page.evaluate(() => DigVillage.goTo('atelier_arcanes')); await pause(900); };
    /** Geste réel : doigt (CDP) ou souris, sur le modèle affiché. */
    const draw = async (v = [[.18, .2], [.82, .2], [.18, .8], [.82, .8]]) => {
      const el = page.locator('.mg-pad'); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox(), pts = []; for (let i = 0; i < v.length - 1; i++) for (let k = 0; k <= 8; k++) pts.push([0, 1].map(a => v[i][a] + (v[i + 1][a] - v[i][a]) * k / 8)); const at = p => ({ x: b.x + p[0] * b.width, y: b.y + p[1] * b.height });
      if (touch) { const cdp = await ctx.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(pts[0])] }); for (const p of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(p)] }); await pause(12); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { const s = at(pts[0]); await page.mouse.move(s.x, s.y); await page.mouse.down(); for (const p of pts.slice(1)) { const q = at(p); await page.mouse.move(q.x, q.y); await pause(8); } await page.mouse.up(); }
    };
    return { ctx, page, dig, ready, shop, draw, txt: s => page.innerText(s || '.vil-bscreen'), shot: n => page.screenshot({ path: `${SHOTS}/m263-${n}.png` }), hp: () => page.evaluate(() => Blocks.current.hp),
      /** Gros bloc ordinaire, sauvegardé sur le serveur. */
      big: (o = {}) => page.evaluate(async o => { const t = Blocks.TYPES.find(x => Blocks.idOf(x) === (o.id || 'pierre')); Object.assign(Blocks.current, { type: t, hp: 6000, maxHp: 6000, handHit: false }, o.set || {}); delete Blocks.current.magic; delete Blocks.current.festiveId; renderBlock(); Save.save(); await _syncToCloud(); }, o) };
  };
  const fits = async (s, name, root = '.fyd-box', act = null) => { const r = await s.page.evaluate(([root, act]) => {
    const box = document.querySelector(root); if (!box) return `absent : ${root}`; if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth + 1) return 'déborde';
    const vis = e => e.getClientRects().length && !e.closest('.vil-hero');
    const low = [...box.querySelectorAll('button')].filter(b => vis(b) && b.offsetHeight < 43).map(b => b.textContent || b.className); if (low.length) return `petit : ${low.join()}`;
    const cut = [...box.querySelectorAll('button, p, li, b, span')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    const bad = [...box.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src); if (bad.length) return `image : ${bad.join()}`;
    if (/\b(mg_\w+|undefined|NaN|BÊTA|TEST)\b|\{\w+\}/.test(box.innerText)) return `texte brut : ${box.innerText}`;
    if (!act) return true; const g = box.querySelector(act); if (!g) return `action absente : ${act}`; const b = g.getBoundingClientRect(); return (b.top >= 0 && b.bottom <= innerHeight) || `action hors écran (${Math.round(b.bottom)} / ${innerHeight})`;
  }, [root, act]); check(`${name} : tient à l'écran`, r === true, String(r)); };
  const ignore = re => errors.splice(0, errors.length, ...errors.filter(e => !re.test(e)));
  const jobs = {
    a: async () => {
      const s = await open('lody', 390, 844, true), uid = A.a.uid, inv = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i).qty, p = s.page;
      await s.dig(); await p.waitForSelector('#magic-quick.is-shard'); await s.shot('fragment-hud-390'); await p.click('#magic-quick'); await p.waitForSelector('.mg-shard'); await fits(s, 'fragment 390', '.fyd-box', '[data-k="main"]'); await s.shot('fragment-390');
      await p.click('[data-k="main"]'); await p.waitForFunction(() => /Atelier des arcanes/.test(document.querySelector('.fyd-box')?.innerText)); await s.shot('fragment-pris-390');
      await p.click('[data-k="main"]'); await pause(1500); check('le lien ouvre le catalogue du village sur l\'atelier', /Atelier des arcanes/.test(await p.innerText('#view-village, .vil-root').catch(() => p.innerText('body')))); await s.shot('catalogue-390');
      db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, 'atelier_arcanes', 16, 12, 2, 2, 1, '2026-12-01 00:00:00')").run(uid);
      await p.evaluate(async () => { Save.save(); await _syncToCloud(); }); await p.goto('about:blank'); await pause(500);   // pièces posées en base de TEST : le serveur refuse un gain inventé par le navigateur
      db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', 9000, '$.coinsCents', 900000, '$.coinSub', 0, '$.walletV', 2), version = version + 5 WHERE user_id = ?").run(uid);
      await s.shop(); await fits(s, 'atelier à apprendre 390', '.vil-bscreen', '.vil-mg-act'); await s.shot('apprendre-390'); await p.click('.vil-mg-act'); await p.waitForFunction(() => /Sort appris/.test(document.querySelector('.vil-bscreen').innerText)); await fits(s, 'recette 390', '.vil-bscreen', '.vil-mg-act'); await s.shot('recette-390');
      const c0 = inv('charbon'); await p.click('.vil-mg-act'); await pause(300); check('confirmation avant dépense', inv('charbon') === c0); await s.shot('confirmer-390'); await p.locator('.vil-confirm .vil-btn-primary').first().click(); await p.waitForSelector('.vil-works'); check('débit exact du lot', inv('charbon') === c0 - 3 && inv('minerai_fer') === 59); await s.shot('en-cours-390');
      db.prepare('UPDATE mana_batches SET started_ms = started_ms - 900000, ready_ms = ready_ms - 900000 WHERE user_id = ?').run(uid);   // base de TEST : échéance avancée
      await s.shop(); await s.shot('pret-390'); await p.click('.vil-mg-act'); await p.waitForFunction(() => /\+5 mana/.test(document.querySelector('.vil-bscreen').innerText)); check('mana versé une fois', mana(uid) === 5); await s.shot('recu-390');
      await s.dig(); await s.big(); await p.waitForFunction(() => /5\/20/.test(document.getElementById('magic-quick').textContent)); const hud = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), m = r('magic-quick'), hit = o => o.width && m.left < o.right && o.left < m.right && m.top < o.bottom + 0 && o.top < m.bottom + 12; return [document.documentElement.scrollWidth <= innerWidth && m.right <= innerWidth && m.width >= 44, ...['block', 'rune-quick', 'bomb-quick'].map(i => !hit(r(i)))]; }); check('bouton ✨ : dans l\'écran, sans recouvrir bloc, rune ni bombe', hud.every(Boolean), hud.join()); await s.shot('hud-390');
      const h0 = await s.hp(); await p.click('#magic-quick'); await p.waitForSelector('.mg-pad:not(.is-off)'); await fits(s, 'sort 390', '.fyd-box', '.mg-pad'); await s.shot('sort-390'); check('part des PV max annoncée', /20\s*% des PV max/.test(await s.txt('.mg-facts')), await s.txt('.mg-facts')); check('dégâts exacts annoncés', /−1200/.test((await s.txt('.mg-dmg')).replace(/\s/g, '')), await s.txt('.mg-dmg'));
      await p.locator('.mg-pad').click(); await pause(200); check('un simple toucher ne fait rien', mana(uid) === 5 && !casts(uid).length); await s.draw([[.2, .5], [.8, .5]]); await pause(200); check('mauvais symbole expliqué, sans débit', /Aucun mana dépensé/.test(await s.txt('.mg-say')) && mana(uid) === 5, await s.txt('.mg-say')); await s.shot('rate-390');
      const y0 = await p.evaluate(() => document.querySelector('.fyd-box').scrollTop); await s.draw(); await p.waitForFunction(() => !document.querySelector('.mg-pad')); await pause(120); await s.shot('eclair-390'); const h1 = await s.hp(), k = casts(uid);
      check('Z au doigt : dégâts exacts, un débit, pas de défilement', Math.abs(h0 - h1 - 1200) < 0.01 && mana(uid) === 0 && k.length === 1 && k[0].input === 'trace' && k[0].damage === 1200 && y0 >= 0, `${h0} → ${h1}, ${JSON.stringify(k)}`);
      check('journal : une ligne', await p.evaluate(() => JSON.parse(localStorage.getItem('dig_notif_log') || '[]').filter(e => e.ev === 'spell').length) === 1); check('aucune recharge : réserve affichée', /0\/20/.test(await p.textContent('#magic-quick')));
      await p.reload(); await s.ready(); check('F5 : PV et marque du sort gardés', await s.hp() === h1 && await p.evaluate(() => Blocks.current.magic > 0)); check('F5 : aucun second débit', casts(uid).length === 1);
      // Réponse perdue : la partie revient à l'état d'avant le sort, le serveur rend le sort payé
      await p.evaluate(async () => { delete Blocks.current.magic; Blocks.current.hp = 6000; Save.save(); await _syncToCloud(); }); await p.reload(); await s.ready(); check('sort payé mais perdu : repris sans second débit', await s.hp() === h1 && casts(uid).length === 1, String(await s.hp()));
      const m = await p.evaluate(async () => { const st = GameState.seasonStats, a = [st.manualBlocks, st.handFinalBlocks || 0, GameState.depth, GameState.coins]; Blocks.current.hp = 1; const b = document.getElementById('block').getBoundingClientRect(); onBlockHit(b.x + 40, b.y + 50, { isTrusted: true }); await new Promise(r => setTimeout(r, 900)); return [a, [st.manualBlocks, st.handFinalBlocks || 0, GameState.depth, GameState.coins]]; });
      check('fini à la main : pièces et mètre, jamais manuel', m[1][0] === m[0][0] && m[1][1] === m[0][1] && m[1][2] === m[0][2] + 1 && m[1][3] > m[0][3], JSON.stringify(m)); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 568, true), p = s.page; await s.dig(); check('compte ordinaire : aucun bouton de magie', await p.locator('#magic-quick').isHidden());
      const tables = ['magic_players', 'mana_ledger', 'mana_batches', 'spell_casts', 'inventory_stock', 'inventory_ledger'], real = () => JSON.stringify(tables.map(t => db.prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(A.b.uid))), before = real(), t = Date.now();
      await openTrial(p, 'magic_trial'); await p.waitForSelector('.mg-shard'); check('phrase d\'isolation', /Essai gratuit : aucune ressource réelle/.test(await s.txt('.fyd-box'))); await fits(s, 'essai départ 320', '.fyd-box', '[data-k="main"]'); await s.shot('essai-320');
      const press = async re => { await p.waitForFunction(r => new RegExp(r).test(document.querySelector('.fyd-box [data-k="main"]')?.textContent || ''), re, { timeout: 40000 }); await p.click('.fyd-box [data-k="main"]'); };
      await press('Ramasser'); await press('Apprendre'); await p.waitForSelector('.fyd-cost'); await fits(s, 'essai recette 320', '.fyd-box', '[data-k="main"]'); await s.shot('essai-recette-320'); await press('Fabriquer'); await press('Récupérer'); await p.waitForSelector('.mg-pad'); await fits(s, 'essai tracé 320', '.fyd-box', '.mg-pad'); await s.shot('essai-trace-320');
      await s.draw([[.2, .2], [.8, .2], [.8, .8], [.2, .8], [.2, .2]]); await pause(200); check('carré refusé', /non reconnu/.test(await s.txt('.mg-say'))); await s.draw(); await pause(350); await s.shot('essai-eclair-320'); await p.waitForFunction(() => /Sort 2 sur 2/.test(document.querySelector('.fyd-box').innerText)); check('second sort aussitôt, même bloc entamé', /4\D?800 \/ 6\D?000/.test(await s.txt('.mg-hp')) && /1\D?200/.test(await s.txt('.mg-dmg')), await s.txt('.fyd-box')); await s.shot('essai-second-320');
      await p.waitForSelector('.mg-pad:not(.is-off)', { timeout: 20000 }); await p.click('.mg-alt'); await fits(s, 'essai points 320'); await s.shot('essai-points-320'); await p.focus('[data-k="dot2"]'); await p.keyboard.press('Enter'); check('mauvais ordre refusé', /non reconnu/.test(await s.txt('.mg-say')));
      for (const i of [1, 2, 3, 4]) { await p.focus(`[data-k="dot${i}"]`); await p.keyboard.press('Enter'); } await p.waitForSelector('.fyd-done'); await fits(s, 'essai fin 320', '.fyd-box'); await s.shot('essai-fin-320');
      check('essai complet en moins de 3 min', Date.now() - t < 180000); results.push(`     durée de l'essai : ${Math.round((Date.now() - t) / 1000)} s`); check('essai : rien de réel ne change', real() === before); await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false), p = s.page, uid = A.c.uid; await s.dig(); await s.big({ set: { hp: 1200, maxHp: 1200 } }); await s.shot('hud-pc'); await p.click('#magic-quick'); await p.waitForSelector('.mg-pad:not(.is-off)'); await fits(s, 'sort PC', '.fyd-box', '.mg-pad'); await s.shot('sort-pc');
      const b = await p.locator('.mg-pad').boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 150, b.y + 40, { steps: 6 }); await p.keyboard.press('Escape'); await p.mouse.up(); check('Échap annule le tracé, la fenêtre reste, aucun débit', await p.locator('.mg-pad').count() === 1 && mana(uid) === 20);
      // Le bloc change pendant le tracé (Auto-Dig) : aucun débit
      await p.mouse.move(b.x + 40, b.y + 45); await p.mouse.down(); await p.mouse.move(b.x + 180, b.y + 45, { steps: 6 }); await p.evaluate(() => { Blocks.current.seq += 1; GameState.blockSeq += 1; }); await p.mouse.move(b.x + 40, b.y + 185, { steps: 6 }); await p.mouse.move(b.x + 180, b.y + 185, { steps: 6 }); await p.mouse.up(); await pause(500); check('bloc changé pendant le tracé : refus sans débit', /Le bloc a changé/.test(await s.txt('.fyd-box')) && mana(uid) === 20, await s.txt('.fyd-box')); await p.keyboard.press('Escape');
      await s.big({ set: { hp: 1200, maxHp: 1200 } }); await p.click('#magic-quick'); await p.waitForSelector('.mg-pad:not(.is-off)'); const h0 = await s.hp(); await s.draw(); await p.waitForFunction(() => !document.querySelector('.mg-pad')); await pause(300); const h1 = await s.hp(); check('Z à la souris', Math.abs(h0 - h1 - 240) < 0.01 && mana(uid) === 15, `${h0} → ${h1}`);
      for (let i = 2; i <= 3; i++) { await pause(300); await p.click('#magic-quick'); await p.waitForSelector('.mg-pad'); if (!await p.locator('[data-k="dot1"]').count()) await p.click('.mg-alt'); for (const k of [1, 2, 3, 4]) { await p.focus(`[data-k="dot${k}"]`); await p.keyboard.press('Enter'); } await p.waitForFunction(() => !document.querySelector('.mg-pad')); await pause(300); check(`clavier, sort ${i} sur le même bloc : dégâts et débit`, Math.abs(h0 - await s.hp() - 240 * i) < 0.01 && mana(uid) === 20 - 5 * i, `${await s.hp()} ${mana(uid)}`); }
      await p.evaluate(() => { Blocks.current.hp = 100; renderBlock(); }); await p.click('#magic-quick'); await p.waitForSelector('.mg-pad'); check('bloc presque fini : annoncé', /finit le bloc/.test(await s.txt('.mg-facts')) && /−100/.test(await s.txt('.mg-dmg')), await s.txt('.mg-facts')); await s.shot('finit-pc'); await p.click('.mg-alt'); await p.keyboard.press('Escape');
      for (const [id, re] of [['coffre', /protégé/], ['diamant', /protégé/]]) { const ok = await p.evaluate(id => { const t = id === 'coffre' ? Blocks.TYPES.find(x => x.isChest) : Blocks.TYPES.find(x => x.isGem); delete Blocks.current.magic; Blocks.current.type = t; renderBlock(); return !!t; }, id); await p.click('#magic-quick'); await pause(500); const x = await s.txt('.fyd-box'); check(`${id} : protégé, aucune zone de tracé`, ok && re.test(x) && !await p.locator('.mg-pad').count(), x); if (id === 'coffre') await s.shot('protege-pc'); await p.keyboard.press('Escape'); }
      db.prepare('UPDATE magic_players SET mana = 2 WHERE user_id = ?').run(uid); await pause(500); await s.dig(); await s.big(); await p.click('#magic-quick'); await pause(500); check('sans mana : lien vers l\'atelier', /Pas assez de mana/.test(await s.txt('.fyd-box')) && /Fabriquer/.test(await s.txt('[data-k="main"]'))); await s.shot('sans-mana-pc'); await p.keyboard.press('Escape'); await pause(500); await s.shop(); await fits(s, 'atelier PC', '.vil-bscreen'); await s.shot('atelier-pc'); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true), p = s.page;
      for (const l of ['en', 'nl', 'es']) {
        await p.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.shop(); await fits(s, `${l} atelier`, '.vil-bscreen'); await s.shot(`atelier-${l}-320`);
        await s.dig(); await s.big(); await p.click('#magic-quick'); await p.waitForSelector('.mg-pad'); await fits(s, `${l} sort`, '.fyd-box', '.mg-pad'); await s.shot(`sort-${l}-320`); await p.keyboard.press('Escape'); await pause(500);
        await openTrial(p, 'magic_trial'); await p.waitForSelector('.mg-shard'); await fits(s, `${l} essai`, '.fyd-box'); await p.keyboard.press('Escape'); await pause(500);
      } await s.ctx.close();
    },
    admin: async () => {
      if (!ADMIN) return; const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`admin ${e.message}`)); page.on('dialog', d => d.accept());
      await page.goto(`${BASE}/admin/`); await page.fill('input[type=password]', ADMIN); await page.keyboard.press('Enter'); await pause(1200); await page.goto(`${BASE}/admin/#village/alchemy`); await page.waitForSelector('#mgc-basePct'); await page.locator('#mgc-card').scrollIntoViewIfNeeded(); await pause(300); await page.screenshot({ path: `${SHOTS}/m263-panel.png` });
      const save = async v => { await page.fill('#mgc-stepPct', v); await page.click('#mgc-save'); await pause(600); return page.innerText('#mgc-msg'); };
      check('panel : valeur lue', await page.inputValue('#mgc-basePct') === '20' && await page.inputValue('#mgc-stepPct') === '0.25'); check('panel : hors bornes refusé', /entre/.test(await save('900')) && /décimales/.test(await save('0.255'))); check('panel : enregistré', /enregistrés/.test(await save('0.3'))); await save('0.25'); await ctx.close();
    },
  };
  const only = (process.env.DIG_E2E_ONLY || '').split(',').filter(Boolean), { admin, ...players } = Object.fromEntries(Object.entries(jobs).filter(([k]) => !only.length || only.includes(k)));
  // Trois parcours à la fois (#291) : au-delà, la machine partagée ralentit et les attentes expirent
  const queue = [...Object.entries(players), ...(admin ? [['admin', admin]] : [])], worker = async () => { for (let x; (x = queue.shift());) await x[1]().catch(e => check(`parcours ${x[0]}`, false, e.message.split('\n').slice(0, 4).join(' ').slice(0, 400))); };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close(); ignore(/^409 .*magic/); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
