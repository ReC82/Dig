/**
 * Parcours Chromium réel #250 — trophée → Saison officielle (par défaut, inchangée) → Palmarès : catégories, mesures, matériau, période, propre rang, page suivante, fiche
 * publique et retour, visibilité, tableau vide, réseau coupé, bouton Retour du navigateur ; vrais blocs cassés à la main puis comptés ; panel. 320 FR · 390 NL · PC EN en parallèle.
 * Serveur de TEST seulement :
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/palmares-250.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const season = db.prepare("SELECT id FROM seasons WHERE status = 'active'").get().id;
  // 70 mineurs synthétiques : pierre et classement officiel
  if (!db.prepare("SELECT 1 FROM users WHERE username LIKE 'mineur\\_%' ESCAPE '\\'").get()) db.transaction(() => { for (let i = 1; i <= 70; i++) {
    const u = db.prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(i === 3 ? 'mineur_au_pseudo_tres_long' : `mineur_${i}`).lastInsertRowid;
    db.prepare("INSERT INTO palmares_ore VALUES (?, ?, 'pierre', ?, 1)").run(u, season, 2000 - i * 20);
    db.prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:pierre', 2000)").run(u);
    db.prepare("INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active) VALUES (?, ?, ?, ?, ?, 1)").run(season, u, 10 + i, 3000 - i, 3000 - i);
  } })();
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, touch = w < 800, user = `e250_${lang}${RUN}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /palmares|seasons|profile/.test(r.url())) errors.push(`${id} ${r.status()} ${r.url()}`); });
    const shot = n => p.screenshot({ path: `${SHOTS}/250-${id}-${n}.png` }), V = '#view-season';
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.tap(); else await l.click(); };
    const ready = () => p.waitForFunction(() => document.querySelector('.pal-body') && !document.querySelector('.pal-body .season-loading'));
    const fits = async n => { const r = await p.evaluate(v => {
      const x = document.querySelector(v), vis = e => e.offsetHeight > 0, bad = [...x.querySelectorAll('button, .pal-one, .pal-me, .pal-help, .pal-cat span')].filter(e => vis(e) && !e.closest('.lb-row') && e.scrollWidth > e.clientWidth + 1).map(e => e.className || e.textContent);
      const low = [...x.querySelectorAll('.pal-switch button, .pal button, .pal select, .pal-show')].filter(e => vis(e) && e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|Invalid Date/.test(x.innerText) ? 'texte' : '';
    }, V); check(`${id} ${n} : tient, rien de coupé, cibles ≥ 44 px`, !r, r); };
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await pause(1200);
    // Vrais coups sur le bloc, puis sauvegarde : le serveur compte
    const box = await p.locator('#block').boundingBox(), t0 = Date.now();
    while (Date.now() - t0 < 14_000 && await p.evaluate(() => GameState.seasonStats.manualBlocks) < 4) { const x = box.x + box.width * (0.3 + Math.random() * 0.4), y = box.y + box.height * (0.3 + Math.random() * 0.4); if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await pause(150 + Math.random() * 90); }
    await p.evaluate(() => _syncToCloud()); await pause(300);
    const mined = await p.evaluate(() => [GameState.seasonStats.manualBlocks, JSON.stringify(GameState.seasonStats.manualByType)]);
    // Trophée : saison officielle d'abord
    await press('#btn-season'); await p.waitForSelector(`${V} .season-tabs`); await p.waitForSelector(`${V} .lb-row-btn`);
    const off = await p.evaluate(v => [document.querySelector(`${v} .pal-view.is-active`).dataset.seasonView, document.querySelectorAll(`${v} .pal`).length, document.querySelectorAll(`${v} [data-season-tab]`).length, document.querySelector(`${v} .lb-row-btn .lb-name`).textContent.trim()], V);
    check(`${id} officielle par défaut, trois onglets, tri officiel`, off[0] === 'official' && off[1] === 0 && off[2] === 3 && off[3].includes('mineur_1'), off.join(' · ')); await fits('saison officielle'); await shot('1-officielle');
    const official = () => JSON.stringify(db.prepare('SELECT user_id, effective_manual_blocks FROM season_rankings WHERE season_id = ? AND user_id NOT IN (SELECT id FROM users WHERE username LIKE ?) ORDER BY 1').all(season, 'e250%')), o0 = official();
    // Palmarès
    await press('[data-season-view="palmares"]'); await ready(); await p.waitForSelector('.pal-row.lb-row-btn');
    const s = await p.evaluate(() => ({ cats: document.querySelectorAll('.pal-cat').length, rows: document.querySelectorAll('.pal-list li').length, tabs: document.querySelectorAll('.season-tabs').length, first: document.querySelector('.pal-list .lb-name').textContent.trim(), help: document.querySelector('.pal-help').textContent, firstRowY: document.querySelector('.pal-list li').getBoundingClientRect().bottom, vh: innerHeight }));
    check(`${id} un seul tableau, dix lignes, premier rang visible sans défiler`, s.cats === 5 && s.rows === 10 && s.tabs === 0 && s.first.startsWith('mineur_1') && s.firstRowY < s.vh, JSON.stringify(s)); await fits('matériaux'); await shot('2-pierre');
    await press('[data-pal-more]'); await p.waitForFunction(() => document.querySelectorAll('.pal-list li').length > 50);
    check(`${id} suite chargée : 60 lignes, rangs continus`, await p.evaluate(() => { const r = [...document.querySelectorAll('.pal-list [data-player-id]')].map(e => parseInt(e.getAttribute('aria-label'), 10)); return r.length === 60 && r.every((x, i) => x === i + 1); }));
    // Fiche publique et retour à la même ligne
    const r55 = '.pal-list li:nth-child(55) button', who = await p.locator(r55).getAttribute('data-player-id'); await p.locator(r55).scrollIntoViewIfNeeded(); await press(r55); await p.waitForSelector('#player-modal:not([hidden]) .pcard-head'); await pause(200); await shot('3-fiche');
    await p.keyboard.press('Escape'); await p.waitForSelector('#player-modal', { state: 'hidden' }); check(`${id} retour de fiche : même ligne, liste conservée`, await p.evaluate(x => document.activeElement?.dataset.playerId === x && document.querySelectorAll('.pal-list li').length === 60, who));
    // Chaque catégorie, mesure et période
    let views = 0; for (const c of ['mine', 'diglings', 'challenges', 'village', 'collections']) {
      if (c !== 'mine') { await press(`[data-pal-cat="${c}"]`); await ready(); }
      const keys = await p.evaluate(() => [...(document.querySelector('[data-pal-pick="key"]')?.options || [{ value: '' }])].map(o => o.value));
      for (const k of keys) { if (k) { await p.selectOption('[data-pal-pick="key"]', k); await ready(); }
        for (const per of await p.evaluate(() => [...(document.querySelector('[data-pal-pick="period"]')?.options || [{ value: '' }])].map(o => o.value))) { if (per) { await p.selectOption('[data-pal-pick="period"]', per); await ready(); } views++; const n = out.length; await fits(`${c}/${k}/${per}`); if (out[n].startsWith('OK')) out.length = n; }
        if (k === 'depth' || k === 'puzzles') await shot(`4-${k}`); } }
    check(`${id} toutes les vues parcourues`, views === 16, views);
    await shot('5-collections');
    // Ses propres blocs, comptés par le serveur
    await press('[data-pal-cat="mine"]'); await ready(); const mineRow = db.prepare('SELECT item, blocks FROM palmares_ore WHERE user_id = ? ORDER BY blocks DESC').all(uid);
    if (mineRow.length) { const it = mineRow[0].item; if (await p.locator(`[data-pal-pick="item"] option[value="${it}"]`).count()) { await p.selectOption('[data-pal-pick="item"]', it); await ready(); } }
    check(`${id} blocs cassés à la main (${mined}) → comptés`, mineRow.length ? (await p.textContent('.pal-me')).includes(String(mineRow[0].blocks)) : false, JSON.stringify(mineRow));
    await shot('6-moi');
    // Visibilité
    await p.locator('[data-pal-show]').scrollIntoViewIfNeeded(); await p.locator('[data-pal-show]').click(); await pause(700); check(`${id} retrait : plus dans la liste, chiffres gardés`, db.prepare('SELECT hidden FROM palmares_prefs WHERE user_id = ?').get(uid)?.hidden === 1 && await p.evaluate(u => !document.querySelector(`.pal-list [data-player-id="${u}"]`) && !!document.querySelector('.pal-me-v'), uid));
    await p.locator('[data-pal-show]').click(); await pause(500);
    // Réseau coupé
    await p.route('**/api/palmares/**', r => r.abort()); await press('[data-pal-cat="village"]'); await p.waitForSelector('[data-pal-retry]'); await fits('réseau coupé'); await p.unroute('**/api/palmares/**'); await press('[data-pal-retry]'); await ready(); check(`${id} réessai après coupure`, await p.locator('[data-pal-retry]').count() === 0);
    // Retour du navigateur : officielle, puis mine
    await p.goBack(); await p.waitForSelector(`${V} .season-tabs`); check(`${id} Retour → saison officielle`, await p.evaluate(() => document.querySelector('.pal-view.is-active').dataset.seasonView === 'official'));
    await p.goBack(); await p.waitForSelector('#view-dig:not(.hidden)'); check(`${id} Retour → mine`, true); await press('#btn-season'); await p.waitForSelector(`${V} .season-tabs`); check(`${id} réouverture : officielle`, await p.locator('.pal').count() === 0);
    check(`${id} classement officiel identique`, official() === o0);
    await ctx.close();
  };
  const admin = async () => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(`panel ${e.message}`));
    await p.goto(`${BASE}/admin`, { waitUntil: 'load' }); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await pause(1200);
    await p.evaluate(() => { location.hash = '#leaderboard'; }); await p.waitForSelector('#pal-rows tr'); await p.click('#pal-verify'); await p.waitForFunction(() => /vérifié|Écarts/.test(document.getElementById('pal-msg').textContent));
    check('panel : neuf mesures, contrôle lancé', await p.locator('#pal-rows tr').count() === 9 && /vérifié/.test(await p.textContent('#pal-msg')), await p.textContent('#pal-msg'));
    await p.locator('#pal-card').screenshot({ path: `${SHOTS}/250-panel.png` });
  };
  const jobs = await Promise.allSettled([(async () => { await run(320, 640, 'fr'); await admin(); })(), (async () => { await run(390, 844, 'nl'); await run(1280, 900, 'en'); })()]);
  for (const j of jobs) if (j.status === 'rejected') out.push(`FAIL ${j.reason.message.split('\n').slice(0, 3).join(' ')}`);
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS\n' + [...new Set(errors)].join('\n'));
  process.exit(out.some(x => x.startsWith('FAIL')) || errors.length ? 1 : 0);
})();
