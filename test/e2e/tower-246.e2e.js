/**
 * Parcours Chromium réel #246 — Tour des mineurs : essai gratuit chronométré (réussite, échec, nouvelle tentative, étage suivant), vraie partie (seuil,
 * arrêt volontaire, abandon, rechargement en plein essai, coupure du réseau à l'envoi, second appareil), duel → défi solo, mine intacte, panel.
 * Serveur de TEST seulement. 320 FR · 390 NL (tactile) · PC EN (clavier et souris).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/tower-246.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], pages = {};
const PARTS = (process.env.DIG_E2E_PARTS || 'essai,reel').split(',');
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare("INSERT INTO challenge_play_settings (id, data, version) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1").run(JSON.stringify(Object.fromEntries(['filons', 'galleries', 'survival', 'tower'].map(k => [k, { enabled: false }]))));   // #260 : parties libres ici, la règle a son parcours (plays-260)
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang, key = `${w}-${lang}`, state) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block', storageState: state });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000); pages[key] = p; p.on('pageerror', e => errors.push(`${key} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && r.status() !== 409 && !/api\/admin/.test(r.url()) && /tower|challenges/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang, part) => {
    const id = `${w}-${lang}`, user = `e246_${lang}_${part}${RUN}`, { ctx, p, touch } = await page(w, h, lang, `${w}-${lang}-${part}`), t00 = Date.now(), B = '.wc-box';
    const shot = n => p.screenshot({ path: `${SHOTS}/246-${id}-${n}.png` });
    const fits = async n => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(), bad = [...x.querySelectorAll('button, .fil-row-t b, .fil-row-t small, .tw-top b, .tw-pick b, .tw-got')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/.test(x.innerText) ? x.innerText : ''; }, B); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.tap(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const seen = s => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, s);
    /** Frappe jusqu'à `n` coups comptés, à un rythme irrégulier ; doigt, clavier ou souris. */
    const hits = async (n, how = touch ? 'touch' : 'key') => { const box = await p.locator('.tw-hit').boundingBox(); let i = 0; const count = () => p.evaluate(() => parseInt(document.querySelector('.tw-end') ? '999' : document.querySelector('.tw-top > div:last-child b')?.textContent ?? '999', 10));
      while (await count() < n) { const x = box.x + box.width * (0.4 + Math.random() * 0.2), y = box.y + box.height * (0.4 + Math.random() * 0.2); if (how === 'touch') await p.touchscreen.tap(x, y); else if (how === 'mouse') await p.mouse.click(x, y); else await p.keyboard.press(' '); await pause(70 + Math.random() * 90); if (++i > n * 3) throw new Error('frappes non comptées'); } };
    /** Juste avant l'objectif, une rafale réelle de `n + 6` appuis : l'arène doit s'arrêter seule à `n`. La réponse du serveur est retenue le temps de la voir. */
    const stopAt = async (n, shotName) => {
      await hits(n - 1); await p.evaluate(() => { const b = document.querySelector('.tw-hit'), w = window.__e = { anims: 0, top: '' }; new MutationObserver(() => { if (b.classList.contains('is-hit')) w.anims += 1; }).observe(b, { attributes: true, attributeFilter: ['class'] }); new MutationObserver(() => { w.top = document.querySelector('.tw-top').innerText.replace(/\s+/g, ' '); }).observe(document.querySelector('.tw-top'), { subtree: true, childList: true, characterData: true }); });
      let sent = 0, free; const held = new Promise(r => { free = r; }), URL = /tower\/submit/; await p.route(URL, async r => { sent += 1; await held; await r.continue(); });
      const box = await p.locator('.tw-hit').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2; for (let i = 0; i < 7; i++) { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await pause(60); }
      const a = await p.evaluate(() => [document.querySelector('.tw-top b').textContent, window.__e.top, document.querySelector('.tw-hit').getAttribute('aria-disabled'), getComputedStyle(document.querySelector('.tw-out')).visibility, window.__e.anims]); await pause(1100);
      const b = await p.evaluate(() => document.querySelector('.tw-top b').textContent); if (shotName) { await fits('objectif atteint'); await shot(shotName); }
      check(`${id} arrêt net à ${n}/${n} malgré 6 appuis de plus, chrono figé, cible inactive`, a[1].includes(`${n} / ${n}`) && a[0] === b && b !== '0 s' && a[2] === 'true' && a[3] === 'hidden' && a[4] <= 2 && sent === 1, `${a} | ${b} | ${sent} envoi`); free(); await p.unroute(URL, { behavior: 'wait' }).catch(() => {});
    };
    const go = async () => { await press(`${B} .wc-go`); await p.waitForSelector('.tw-hit'); await p.waitForFunction(() => !document.querySelector('.tw-hit.is-wait')); };
    const ended = async () => { await p.waitForSelector('.tw-end', { timeout: 20_000 }); await pause(1000); };
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, last = () => db.prepare('SELECT * FROM tower_attempts WHERE user_id = ? ORDER BY started_ms DESC LIMIT 1').get(uid), count = () => db.prepare('SELECT COUNT(*) n FROM tower_attempts WHERE user_id = ?').get(uid).n, stock = () => Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ?').all(uid).map(r => [r.item, r.qty]));
    const load = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForSelector('#btn-challenges:not([hidden])'); await pause(600); await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => m.id === 'discovery-modal' && m.classList.add('hidden'))); };
    await load(); const mine = () => p.evaluate(() => JSON.stringify([GameState.stats.blocksDestroyed, GameState.stats.totalClicks ?? 0, GameState.coins])), m0 = await mine();
    await press('#btn-challenges'); await p.waitForSelector('.ch-card'); await pause(400); await p.locator('.ch-card').last().scrollIntoViewIfNeeded(); await shot('0-epreuves');
    await press('.ch-card[data-disc-node="ch:tower"]'); await p.waitForSelector('.tw-pick'); await pause(400); await fits('accueil'); await shot('1-accueil'); check(`${id} « Commencer » visible sans défiler`, await seen(`${B} .wc-go`)); check(`${id} six étages, deuxième fermé`, await p.locator('[data-k^="s:e"]').count() === 6 && await p.locator('[data-k="s:e2"]').isDisabled());
    if (part === 'essai') {   // Essai gratuit, chronométré
    await openTrial(p, 'tower_trial'); await p.waitForSelector('.tw-pick'); await pause(300); await fits('essai'); await shot('2-essai'); const t0 = Date.now();
    await press(`${B} .wc-go`); await p.waitForSelector('.tw-hit.is-wait'); await pause(300); await shot('3-compte'); await p.waitForFunction(() => !document.querySelector('.tw-hit.is-wait')); check(`${id} arène entière visible`, await seen('.tw-out') && await seen('.tw-hit')); await stopAt(15, '4-atteint'); await ended(); await fits('réussite'); await shot('5-reussite'); await press('.tw-end [data-k="main"]'); await p.waitForSelector('.tw-pick'); await go(); await hits(5); await ended(); const fail = await p.locator('.tw-end.is-won').count(); await fits('échec'); await shot('6-echec');
    await press('.tw-end [data-k="main"]'); await p.waitForFunction(() => document.querySelector('.tw-hit') && !document.querySelector('.tw-hit.is-wait')); await hits(25); await ended(); const secs = Math.round((Date.now() - t0) / 1000);
    check(`${id} essai : réussite, échec, nouvelle tentative réussie, sous 1 min 30, rien de réel`, fail === 0 && await p.locator('.tw-end.is-won').count() === 1 && secs < 90 && count() === 0 && !Object.keys(stock()).length, `${secs} s`);
    await press('.tw-end [data-k="home"]'); await press('[data-k="real"]'); await p.waitForSelector('#tower-modal .tw-pick');
    } else {   // Vraie partie : abandon, puis réussite arrêtée dès l'objectif
    await go(); await hits(3); await press('.tw-out'); await p.waitForSelector('.tw-pick'); await pause(300); check(`${id} abandon sans perte`, last().status === 'left' && !Object.keys(stock()).length);
    await go(); await hits(12, touch ? 'touch' : 'mouse'); const kept = await p.evaluate(() => parseInt(document.querySelector('.tw-top > div:last-child b').textContent, 10)), n0 = count(); await load(); await p.waitForSelector('.tw-hit'); const back = await p.evaluate(() => [parseInt(document.querySelector('.tw-top > div:last-child b').textContent, 10), parseInt(document.querySelector('.tw-top b').textContent, 10)]);
    const max = Math.ceil((33_000 - (Date.now() - last().started_ms)) / 1000) + 1; check(`${id} rechargement : même essai, frappes gardées, aucun temps rendu`, count() === n0 && back[0] === kept && back[1] <= max, `${back} / ${kept}, ${max} s au plus`); await shot('7-reprise');
    // Second appareil pendant l'essai
    const two = await page(390, 844, lang, `${id}-2`, { cookies: (await ctx.storageState()).cookies, origins: [] }), q = two.p; await q.goto(BASE); await q.waitForFunction(() => typeof _account !== 'undefined' && _account); await q.waitForSelector('#btn-challenges:not([hidden])'); await q.evaluate(() => DigTower.open()); await q.waitForSelector('.tw-hero'); await pause(300); check(`${id} second appareil : essai signalé, aucun second départ`, await q.locator('.wc-go').count() === 0 && await q.locator('.fyd-busy').count() === 1); await q.screenshot({ path: `${SHOTS}/246-${id}-8-autre.png` }); await q.locator('.wc-card [data-k="main"]').click(); await q.waitForSelector('.wc-go'); await two.ctx.close();
    await p.evaluate(() => { DigTower.close(); DigChallenges.onAccount(null); localStorage.removeItem('dig_tower_runs'); DigChallenges.onAccount(_account); }); await pause(500); await load(); await press('#btn-challenges'); await press('.ch-card[data-disc-node="ch:tower"]'); await p.waitForSelector('.tw-pick .wc-go'); check(`${id} abandon depuis l'autre appareil`, last().status === 'left' && !Object.keys(stock()).length);
    // Réseau coupé à l'envoi
    await go(); await hits(29); await ctx.setOffline(true); await hits(30); await pause(900); await fits('hors ligne'); await shot('9-hors-ligne'); check(`${id} hors ligne : rien d'écrit, résultat gardé`, last().status === 'open' && await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('dig_tower_runs'))).length) === 1); await ctx.setOffline(false);
    await ended(); await fits('réussite réelle'); await shot('10-reussite'); const s1 = stock(); check(`${id} étage 1 : récompense exacte, une fois`, last().status === 'won' && s1.bois === 2 && s1.pierre === 5 && await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('dig_tower_runs'))).length) === 0, JSON.stringify(s1)); check(`${id} type d'appui noté`, last().input === (touch ? 'touch' : 'key'), last().input);
    await press('.tw-end [data-k="again"]'); await p.waitForFunction(() => document.querySelector('.tw-hit') && !document.querySelector('.tw-hit.is-wait')); await stopAt(30); await ended(); const w = last(); check(`${id} score exact enregistré`, w.score === 30 && w.raw === 30 && w.reached_ms > 0, `${w.score} / ${w.raw}`); check(`${id} rejouer : aucune seconde récompense`, last().status === 'won' && JSON.stringify(stock()) === JSON.stringify(s1));
    // Étages avancés : état préparé, sommet et défi du jour affichés
    const add = db.prepare("INSERT OR IGNORE INTO tower_clears (user_id, slot, attempt_id, reward, first_ms) VALUES (?, ?, 'e2e', '[]', ?)"); for (let i = 2; i <= 6; i++) add.run(uid, `e${i}`, Date.now());
    await load(); await press('#btn-challenges'); await press('.ch-card[data-disc-node="ch:tower"]'); await p.waitForSelector('.tw-master'); await pause(400); await p.evaluate(() => document.querySelectorAll('.wc-box details').forEach(d => { d.open = true; })); await fits('sommet'); await shot('11-sommet'); check(`${id} vraie Tour : aucun essai proposé`, await p.locator('.wc-box > .fyd-wide').count() === 0); await shot('12-sommet-bas');
    await p.evaluate(() => history.back()); await pause(600); check(`${id} bouton Retour ferme la Tour`, await p.locator('.tw-hero').count() === 0);
    if (await p.locator('.wc-modal').count()) { await p.keyboard.press('Escape'); await pause(300); }
    await p.evaluate(() => DigPvp.enabled && DigPvp.openModal()); await pause(700); const solo = await p.locator('.pvp-solo').count(); if (solo) { await p.locator('.pvp-solo').scrollIntoViewIfNeeded(); await shot('13-duel'); await press('.pvp-solo'); await p.waitForSelector('.tw-hero'); } check(`${id} duel → défi solo`, solo === 1 && await p.locator('#pvp-modal').isHidden());
    check(`${id} mine intacte`, await mine() === m0, `${m0} → ${await mine()}`); check(`${id} aucun duel créé`, db.prepare('SELECT COUNT(*) n FROM pvp_rounds WHERE user_id = ?').get(uid).n === 0);
    }
    console.log(`--   ${id} ${part} : ${Math.round((Date.now() - t00) / 1000)} s`); await ctx.close();
  };
  const admin = async (w, h) => {
    const { ctx, p } = await page(w, h, 'fr', 'admin'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#tow-rows tr', { state: 'attached' }); await pause(800); check('admin carte visible, sept lignes', await p.locator('#tow-card').isVisible() && await p.locator('#tow-rows tr').count() === 7); await p.locator('#tow-card').scrollIntoViewIfNeeded(); await p.locator('#tow-card').screenshot({ path: `${SHOTS}/246-admin.png` });
    const put = async v => { const s = p.waitForResponse(r => r.request().method() === 'PUT' && /challenges\/tower/.test(r.url())); await p.locator('#tow-rows tr:nth-child(6) [data-f="target"]').fill(v); await p.click('#tow-save'); return (await s).status(); };
    check('admin enregistrement et refus', await put('999') === 400 && await put('320') === 200 && await put('330') === 200, await p.innerText('#tow-msg')); await ctx.close();
  };
  // Comptes indépendants : trois écrans, essai et vraie partie séparés, et le panel, en même temps
  await Promise.all([...[[320, 640, 'fr'], [390, 844, 'nl'], [1280, 800, 'en']].filter(a => !process.env.DIG_E2E_WIDTHS || process.env.DIG_E2E_WIDTHS.split(',').includes(String(a[0]))).flatMap(a => PARTS.map(k => [...a, k])).map(a => run(...a).catch(async e => { const p = pages[`${a[0]}-${a[2]}-${a[3]}`]; await p.screenshot({ path: `${SHOTS}/246-${a[0]}-${a[2]}-${a[3]}-ECHEC.png` }).catch(() => {}); check(`${a[0]}-${a[2]} parcours ${a[3]}`, false, e.message.split('\n').slice(0, 3).join(' ')); })),
    PARTS.includes('essai') && admin(1280, 900).catch(e => check('admin', false, e.message.split('\n')[0]))]);
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
