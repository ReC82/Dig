/**
 * Parcours Chromium réel #291 — Z tracé directement sur le bloc. Serveur de TEST seulement (base neuve, sans NODE_ENV=test).
 *   RATE_LIMIT=off DB_FILE=… PORT=3128 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=… DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/magic-direct-291.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3128', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const RUN = Date.now() % 1000000, results = [], errors = [], lat = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond ? ` — ${extra}` : ''}`);
const Z = [[.18, .2], [.82, .2], [.18, .8], [.82, .8]], SQUARE = [[.2, .2], [.8, .2], [.8, .8], [.2, .8], [.2, .2]];

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const season = db.prepare('SELECT id FROM seasons ORDER BY id DESC').get().id, U = {};
  for (const [k, m, learned] of [['touch', 20, 1], ['small', 5, 1], ['pc', 20, 1], ['net', 20, 1], ['plain', null], ['lang', 2, 1], ['fresh', 0, null]]) {
    const name = `d291${k}${RUN}`, r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${k} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id; U[k] = { name, uid };
    db.prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, 200) ON CONFLICT DO UPDATE SET max_depth = 200').run(season, uid);
    if (m !== null) db.prepare('INSERT INTO magic_players (user_id, found_ms, learned_ms, mana) VALUES (?, 1, ?, ?)').run(uid, learned, m);
  }
  const ids = Object.entries(U).filter(([k]) => k !== 'plain').map(([, u]) => u.uid);   // la liste privée est bornée : seulement les comptes de ce passage
  db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('mining_magic', 'private', ?) ON CONFLICT(feature_key) DO UPDATE SET mode = 'private', private_ids = excluded.private_ids").run(JSON.stringify(ids));
  const mana = u => db.prepare('SELECT mana FROM magic_players WHERE user_id = ?').get(u.uid)?.mana, casts = u => db.prepare('SELECT * FROM spell_casts WHERE user_id = ? ORDER BY id').all(u.uid);
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (u, w, h, touch, { hint = false, lang = 'fr' } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(([hint, lang]) => { if (!hint) localStorage.setItem('dig_magic_hint', '1'); if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', lang); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      setInterval(() => { if (document.querySelector('#discovery-modal:not(.hidden)')) document.getElementById('btn-discovery-close').click(); }, 150); }, [hint, lang]);
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push(`${u.name} ${e.message}`); });
    await page.goto(BASE + '/'); await page.evaluate(n => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, password: 'secret123' }) }), u.name);
    /** Découvertes d'un compte neuf (œufs de progression, donnés à la première sauvegarde) : fermées avant de jouer. */
    const calm = async need => { for (let k = 0, n = 0; k < need && n < 60; k++, n++) { if (await page.evaluate(() => discoveryOpen())) k = -1; await pause(200); } };
    const ready = async () => { await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' }); await pause(1500);
await page.evaluate(async () => { Save.save(); await _syncToCloud(); }); await calm(6); };
    await page.goto(BASE + '/'); await ready();
    const cdp = touch ? await ctx.newCDPSession(page) : null, box = () => page.locator('#block').boundingBox(), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const at = (b, p) => ({ x: b.x + p[0] * b.width, y: b.y + p[1] * b.height });
    /** Geste réel sur le bloc ; `mid` : ce qui arrive au milieu du tracé. */
    const draw = async (v = Z, { mid = null, end = true } = {}) => {
      const b = await box(), pts = []; for (let i = 0; i < v.length - 1; i++) for (let k = 0; k <= 8; k++) pts.push([0, 1].map(a => v[i][a] + (v[i + 1][a] - v[i][a]) * k / 8));
      if (touch) await T('touchStart', [at(b, pts[0])]); else { const s = at(b, pts[0]); await page.mouse.move(s.x, s.y); await page.mouse.down(); }
      for (const [i, p] of pts.slice(1).entries()) { const q = at(b, p); if (touch) await T('touchMove', [q]); else await page.mouse.move(q.x, q.y); await pause(9); if (mid && i === 15) await mid(b); }
      if (end) { if (touch) await T('touchEnd', []); else await page.mouse.up(); }
    };
    return { ctx, page, ready, draw, T, at, box, shot: n => page.screenshot({ path: `${SHOTS}/d291-${n}.png` }),
      state: () => page.evaluate(() => ({ hp: Blocks.current.hp, seq: Blocks.current.seq, clicks: GameState.seasonStats.manualClicks, dmg: GameState.damage, y: scrollY, trail: !!document.querySelector('.mg-draw') })),
      toast: () => page.evaluate(() => { const t = document.querySelector('.mg-toast'); return t && !t.hidden ? t.textContent : ''; }),
      big: async (id = 'pierre', hp = 6000) => { await page.evaluate(async ([id, hp]) => { const t = id === 'coffre' ? Blocks.TYPES.find(x => x.isChest) : Blocks.TYPES.find(x => Blocks.idOf(x) === id); Object.assign(Blocks.current, { type: t, hp, maxHp: hp, handHit: false }); for (const k of ['magic', 'festiveId', 'runeId', 'nature']) delete Blocks.current[k]; GameState.blockSeq = ++Blocks.current.seq; renderBlock(); Save.save(); await _syncToCloud(); }, [id, hp]); await calm(2); },
      cast: (after = 0) => page.waitForFunction(n => Blocks.current.magic > n, after, { polling: 'raf' }) };
  };
  const inside = (s, name) => s.page.evaluate(() => { const t = document.querySelector('.mg-toast'), r = t.getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.left >= 0 && r.right <= innerWidth && t.scrollWidth <= t.clientWidth + 1 && getComputedStyle(t).pointerEvents === 'none'; }).then(ok => check(`${name} : phrase entière, sans bloquer les coups`, ok));
  const jobs = {
    touch: async () => {
      const u = U.touch, s = await open(u, 390, 844, true, { hint: true }), p = s.page; await s.big();
      await p.evaluate(() => { addEventListener('pointerup', () => { window.__t0 = performance.now(); }, true); const f = DigMagic.strike; DigMagic.strike = (...a) => { window.__t1 = performance.now(); f(...a); }; });
      check('indication mémorisée au premier sort possible', await p.evaluate(() => localStorage.getItem('dig_magic_hint') === '1')); await p.evaluate(() => { localStorage.removeItem('dig_magic_hint'); DigMagic.hintOnce(); }); await pause(250); check('indication : modèle et phrase sur le bloc', /directement sur le bloc/.test(await s.toast()) && (await s.state()).trail, await s.toast()); await s.shot('indication-390'); await p.evaluate(() => DigMagic.hintOnce()); await pause(4700); check('indication effacée seule', !await s.toast() && !(await s.state()).trail);
      let a = await s.state(); const b = await s.box(); for (let i = 0; i < 12; i++) { const q = s.at(b, Z[i % 4]); await s.T('touchStart', [q]); await s.T('touchEnd', []); await pause(110); } let z = await s.state();
      check('12 tapes rapides aux coins du Z = 12 coups, aucun sort', z.clicks - a.clicks === 12 && !casts(u).length && !z.trail, JSON.stringify([a, z]));
      a = z; await s.T('touchStart', [s.at(b, [.5, .5])]); await pause(900); await s.T('touchMove', [s.at(b, [.53, .5])]); await s.T('touchEnd', []); await s.draw([[.5, .9], [.52, .1]]); await s.draw([[.1, .2], [.9, .8]]); z = await s.state();
      check('maintien, défilement et diagonale : un coup chacun, ni message ni sort', z.clicks - a.clicks === 3 && z.y === a.y && !await s.toast() && !casts(u).length, JSON.stringify([a, z, await s.toast()]));
      await s.draw(SQUARE); check('carré : « non reconnu », aucun mana', /non reconnu/.test(await s.toast()) && mana(u) === 20, await s.toast()); await inside(s, 'non reconnu 390'); await s.shot('non-reconnu-390');
      await s.draw(Z, { mid: async bb => { await s.T('touchStart', [s.at(bb, [.5, .5]), s.at(bb, [.9, .9])]); await s.T('touchEnd', [s.at(bb, [.5, .5])]); } }); check('second doigt : tracé abandonné', !casts(u).length && !(await s.state()).trail);
      await s.draw(Z, { end: false }); await s.T('touchCancel', []); check('pointercancel : rien', !casts(u).length);
      await s.draw(Z, { mid: () => p.evaluate(() => { GameState.blockSeq = ++Blocks.current.seq; }) }); await pause(300); check('bloc changé pendant le tracé : rien, aucun débit', !casts(u).length && mana(u) === 20 && !await p.evaluate(() => Blocks.current.magic));
      await s.draw(Z, { mid: () => p.evaluate(() => switchView('shop')) }); await pause(300); check('écran changé pendant le tracé : rien', !casts(u).length); await p.evaluate(() => switchView('dig')); await pause(500);
      await s.big(); await pause(100); a = await s.state(); await s.draw(Z, { end: false }); await s.shot('trait-390'); await s.T('touchEnd', []); await s.cast(); lat.push(await p.evaluate(() => Math.round(__t1 - __t0))); await pause(130); await s.shot('eclair-390'); z = await s.state(); const k = casts(u);
      check('Z au doigt : 1 coup au contact + 20 % des PV max, un seul débit de 5', Math.abs(a.hp - z.hp - a.dmg - 1200) < .01 && z.clicks - a.clicks === 1 && mana(u) === 15 && k.length === 1 && k[0].damage === 1200 && k[0].input === 'trace', JSON.stringify([a, z, k]));
      check('aucune fenêtre ouverte', !await p.locator('#magic-modal').count()); a = await s.state(); await s.draw(); await s.cast(k[0].id); z = await s.state(); check('second sort sur le même bloc, aussitôt : mêmes dégâts, un débit', Math.abs(a.hp - z.hp - a.dmg - 1200) < .01 && mana(u) === 10 && casts(u).length === 2, JSON.stringify([a, z])); await pause(130); await s.shot('second-390');
      await p.reload(); await s.ready(); check('F5 : aucun second débit', casts(u).length === 2 && mana(u) === 10 && (await s.state()).hp === z.hp); await p.evaluate(() => { addEventListener('pointerup', () => { window.__t0 = performance.now(); }, true); const f = DigMagic.strike; DigMagic.strike = (...a) => { window.__t1 = performance.now(); f(...a); }; });
// Serveur lent : le Z tracé pendant l'envoi du précédent part après lui, sur le même bloc, chacun payé une fois
      await p.route('**/api/magic/cast', async r => { await pause(900); await r.continue(); }); const m0 = casts(u).at(-1).id; a = await s.state(); await s.draw(); await s.draw(); await p.waitForFunction(h => Blocks.current.hp <= h, a.hp - 2400, { polling: 'raf' }); await p.unroute('**/api/magic/cast'); await pause(300); check('deux Z enchaînés : deux sorts, réserve vide', casts(u).length === 4 && mana(u) === 0 && casts(u).at(-1).id > m0, `${casts(u).length} ${mana(u)}`);
      await s.draw(); await pause(200); check('cinquième Z : pas assez de mana, aucun sort', /Pas assez de mana/.test(await s.toast()) && casts(u).length === 4, await s.toast()); await s.shot('vide-390'); await s.ctx.close();
    },
    small: async () => {
      const u = U.small, s = await open(u, 320, 568, true), p = s.page;
      for (const [id, re] of [['coffre', /protégé/], ['diamant', /protégé/]]) { await s.big(id); await s.draw(); await pause(150); check(`${id} : protégé, aucun débit`, re.test(await s.toast()) && mana(u) === 5, await s.toast()); } await inside(s, 'protégé 320'); await s.shot('protege-320');
      await s.big('pierre', 1200); const a = await s.state(); await s.draw(); await s.cast(); const z = await s.state(); check('mana exact (5) : le sort part', mana(u) === 0 && Math.abs(a.hp - z.hp - a.dmg - 240) < .01, JSON.stringify([a, z]));
      await p.evaluate(() => DigMagic.load()); await s.big(); await s.draw(); await pause(150); check('sans mana : refus discret', /Pas assez de mana/.test(await s.toast()) && casts(u).length === 1, await s.toast()); await s.shot('sans-mana-320'); await s.ctx.close();
      const f = await open(U.fresh, 430, 932, true); await f.big(); await f.draw(); await pause(150); check('sort non appris : indique l\'atelier', /Atelier des arcanes/.test(await f.toast()), await f.toast()); await inside(f, 'non appris 430'); await f.shot('non-appris-430'); await f.ctx.close();
    },
    pc: async () => {
      const u = U.pc, s = await open(u, 1280, 900, false), p = s.page; await s.big(); let a = await s.state(); const b = await s.box(), c = s.at(b, [.5, .5]);
      for (let i = 0; i < 8; i++) { await p.mouse.click(c.x, c.y); await pause(120); } await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 9, c.y + 6, { steps: 4 }); await p.mouse.up(); await pause(120); await s.draw([[.2, .5], [.8, .5]]); let z = await s.state();
      check('souris : clics, petit déplacement et glissé = un coup chacun', z.clicks - a.clicks === 10 && !casts(u).length, JSON.stringify([a, z]));
      a = z; await s.draw(Z, { end: false }); await s.shot('trait-pc'); await p.mouse.up(); await s.cast(); await pause(200); z = await s.state(); check('Z à la souris : 20 % des PV max, aucun coup en plus', Math.abs(a.hp - z.hp - 1200) < .01 && z.clicks === a.clicks && mana(u) === 15, JSON.stringify([a, z])); await s.shot('eclair-pc');
      await p.mouse.click(c.x, c.y); await pause(150); check('le clic suivant mine normalement', (await s.state()).clicks === z.clicks + 1); await p.focus('#block'); await p.keyboard.press('Enter'); await pause(100); check('clavier : Entrée mine toujours', (await s.state()).clicks === z.clicks + 2);
      await p.evaluate(() => DigMagic.load()); await s.big(); await p.click('#magic-quick'); await p.waitForSelector('.mg-tip'); await pause(400); await s.shot('aide-pc'); check('aide de l\'icône : dit de tracer sur le bloc', /directement sur le bloc/.test(await p.innerText('.mg-tip')));
      await p.click('.mg-alt'); for (const i of [1, 2, 3, 4]) { await p.focus(`[data-k="dot${i}"]`); await p.keyboard.press('Enter'); } await s.cast(); check('accès clavier : 4 points, même coût', mana(u) === 10 && casts(u).at(-1).input === 'steps'); await s.ctx.close();
    },
    net: async () => {
      const u = U.net, s = await open(u, 390, 700, true), p = s.page; let n = 0;
      await s.big(); await p.route('**/api/magic/cast', async r => { n++; if (n === 1) { await r.fetch(); return r.abort(); } return r.continue(); }); await s.draw(); await s.cast(); check('réponse perdue : renvoi de la même clé, un seul débit', n === 2 && casts(u).length === 1 && mana(u) === 15, `${n} ${mana(u)}`);
      await p.unroute('**/api/magic/cast'); await p.evaluate(() => DigMagic.load()); await s.big(); await p.route('**/api/magic/cast', r => r.abort()); await s.draw(); await p.waitForFunction(() => /réseau/.test(document.querySelector('.mg-toast')?.textContent || '')); await s.shot('reseau-390'); let a = await s.state(); const b = await s.box(); await s.T('touchStart', [s.at(b, [.5, .5])]); await s.T('touchEnd', []); await pause(100);
      check('réseau coupé : dit, sans débit, le minage continue', mana(u) === 15 && (await s.state()).clicks === a.clicks + 1); await p.unroute('**/api/magic/cast'); await s.draw(); await s.cast(); check('retracé après la coupure : un débit', mana(u) === 10 && casts(u).length === 2);
      // Sort mortel : bloc fini par la magie, un seul mètre, aucun bloc manuel, rien sur le bloc suivant
      db.prepare('UPDATE magic_players SET mana = 15 WHERE user_id = ?').run(u.uid); await p.evaluate(() => DigMagic.load()); await s.big(); await p.evaluate(() => { Blocks.current.hp = 300; renderBlock(); }); const k0 = await p.evaluate(() => [GameState.depth, GameState.seasonStats.manualBlocks]); await s.draw(); await p.waitForFunction(d => GameState.depth === d + 1, k0[0]); await pause(900); const k1 = await p.evaluate(() => [GameState.depth, GameState.seasonStats.manualBlocks, Blocks.current.hp === Blocks.current.maxHp, !Blocks.current.magic]); check('sort mortel : un mètre, jamais manuel, bloc suivant intact', k1[0] === k0[0] + 1 && k1[1] === k0[1] && k1[2] && k1[3] && casts(u).at(-1).hp_after === 0, JSON.stringify([k0, k1])); db.prepare('UPDATE magic_players SET mana = 10 WHERE user_id = ?').run(u.uid);
      // Réponse très lente : le minage reprend après 6 s, le jeu relit le sort payé et le porte, sans attendre la réponse
      await p.evaluate(() => DigMagic.load()); await s.big(); await p.route('**/api/magic/cast', async r => { const x = await r.fetch(); await pause(7500); await r.fulfill({ response: x }).catch(() => {}); }); await s.draw(); await pause(6500); a = await s.state(); await s.T('touchStart', [s.at(b, [.5, .5])]); await s.T('touchEnd', []); await pause(100); check('réponse lente : coups rendus après 6 s', (await s.state()).clicks === a.clicks + 1); await s.cast(); check('réponse lente : sort porté une fois', casts(u).length === 4 && mana(u) === 5); await pause(2500); await p.unroute('**/api/magic/cast'); a = await s.state(); await s.draw(); await p.waitForFunction(h => Blocks.current.hp <= h, a.hp - 1200, { polling: 'raf' }); check('puis un nouveau Z est bien un nouveau sort', casts(u).length === 5 && mana(u) === 0, `${casts(u).length} ${mana(u)}`);
      // Autre appareil : la partie passe en lecture seule, le tracé ne fait rien
      db.prepare('UPDATE magic_players SET mana = 5 WHERE user_id = ?').run(u.uid); await p.evaluate(() => DigMagic.load()); await s.big(); await p.evaluate(() => { Save.disabled = true; }); await s.draw(); await pause(300); check('page sans la main : aucun sort', casts(u).length === 5); await s.ctx.close();
    },
    plain: async () => {
      const u = U.plain, s = await open(u, 390, 844, true, { hint: true }); await s.big(); const a = await s.state(); let trail = true; await s.draw(Z, { mid: async () => { trail = (await s.state()).trail; } }); await pause(300); const z = await s.state();
      check('compte non autorisé : un coup ordinaire, ni trait, ni phrase, ni sort', z.clicks - a.clicks === 1 && !trail && !await s.toast() && !casts(u).length && !await s.page.evaluate(() => document.getElementById('block').classList.contains('magic-draw')), JSON.stringify([a, z, trail])); await s.ctx.close();
    },
    lang: async () => { for (const lang of ['en', 'nl', 'es', 'it']) { const s = await open(U.lang, 320, 640, true, { lang }); await s.page.evaluate(l => I18n.getCurrent() === l, lang); await s.big(); await s.draw(); await pause(150); const t = await s.toast(); check(`${lang} : refus traduit`, t.length > 8 && !/mana : il/.test(t) && !/[{}]/.test(t), t); await inside(s, lang); await s.shot(`${lang}-320`); await s.ctx.close(); } },
  };
  const only = (process.env.DIG_E2E_ONLY || '').split(',').filter(Boolean);
  // Trois parcours à la fois : au-delà, la machine partagée ralentit et les mesures ne valent plus rien
  const queue = Object.entries(jobs).filter(([k]) => !only.length || only.includes(k)), worker = async () => { for (let x; (x = queue.shift());) await x[1]().catch(e => check(`parcours ${x[0]}`, false, e.message.split('\n').slice(0, 4).join(' ').slice(0, 400))); };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); console.log(`latence relâcher → dégâts (serveur local) : ${lat.join(', ')} ms`); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
