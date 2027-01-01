/**
 * Parcours Chromium réel #292 — Grimoire des voiles : morceau trouvé en minant (vraie sauvegarde), fenêtre, onglet, page complète, assemblage, incantation (doigt,
 * souris, clavier), œuf dans l'inventaire, éclosion en Digling Esprit, essai rapide. 320 (tactile), 390 (tactile), PC (clavier), en parallèle.
 *   PW=<playwright-core> BASE=http://127.0.0.1:3101 DB=<base de test> OUT=<dossier> [ADMIN=<secret de test>] node test/e2e/grimoire-292.e2e.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const { BASE, DB, OUT, PW, ADMIN } = process.env, { chromium } = require(PW || 'playwright-core');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
if (!/^http:\/\/127\.0\.0\.1:3[1-9]\d\d$/.test(BASE || '') || !DB || /\/home\/ubuntu\/Dig\//.test(DB)) throw new Error('Serveur et base de test uniquement.');
const root = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(root).sort().reverse().flatMap(d => [`${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${root}/${d}/chrome-linux64/chrome`]).find(f => fs.existsSync(f));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${ok || x === '' ? '' : ` — ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); }, RUN = Date.now() % 1e6;

(async () => {
  const db = new Database(DB); db.pragma('busy_timeout = 5000'); const browser = await chromium.launch({ executablePath: exe });
  const one = async ([w, h, lang]) => {
    const id = `${w}-${lang}`, user = `g292_${w}${lang}${RUN}`, touch = w < 800, errors = [];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', timezoneId: 'Europe/Brussels', reducedMotion: w === 320 ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(l => {
      delete window.SpeechRecognition; delete window.webkitSpeechRecognition;   // parcours des signes seuls ; la voix (#293) a le sien
      localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro,#news-modal,#soon-modal,#whatsnew-modal,#whatsnew-recap{display:none!important}'; document.head.appendChild(e); });
    }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', e => errors.push(e.message)); const shot = n => p.screenshot({ path: `${OUT}/292-${id}-${n}.png` });
    await p.goto(BASE); await p.request.post(`${BASE}/api/register`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, ready = () => p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && DigGrimoire.isOpen());
    await p.goto(BASE); await ready(); await p.waitForTimeout(1000);
    const add = (...ids) => ids.forEach(i => db.prepare("INSERT OR IGNORE INTO grimoire_pieces (user_id, page_id, piece, source, via, tries, depth, found_ms) VALUES (?, 'voiles', ?, ?, 'luck', 3, ?, ?)").run(uid, `p${i}`, ['mine', 'challenge', 'trip', 'discovery', 'harvest'][i - 1], i === 1 ? 52 : null, Date.now()));
    const fits = async (n, sel = '#grimoire-panel') => { const r = await p.evaluate(s => { const t = document.querySelector(s), W = innerWidth, all = [t, ...t.querySelectorAll('*')].filter(e => e.getClientRects().length); return { wide: document.documentElement.scrollWidth > W, out: all.filter(e => e.getBoundingClientRect().right > W + 1 && !e.closest('.gr-page')).length, cut: all.filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !e.closest('.gr-page') && !e.querySelector('.gr-page') && !e.classList.contains('wc-head')).map(e => e.className || e.tagName), low: [...t.querySelectorAll('button')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 43.5).map(b => b.className), text: t.innerText }; }, sel); check(`${id} ${n} : entier, rien de coupé, touches de 44 px`, !r.wide && !r.out && !r.cut.length && !r.low.length && !/undefined|\{|evanyth/i.test(r.text), r); return r.text; };
    const seen = sel => p.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(), nav = document.querySelector('#bottom-nav, nav')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= (nav && nav.top > innerHeight / 2 ? nav.top : innerHeight) + 1 ? true : [r && Math.round(r.top), r && Math.round(r.bottom), nav && Math.round(nav.top)]; }, sel);
    const close = async () => { while (await p.locator('#discovery-modal').isVisible()) { await p.waitForTimeout(950); await p.locator('#btn-discovery-close').click(); await p.waitForTimeout(350); } };

    // 0/5 : une piste seulement
    await p.locator('.nav-btn[data-view="collection"]').click(); const tabs = await p.evaluate(() => [...document.querySelectorAll('#collection-tabs .coll-tab')].filter(b => !b.hidden).map(b => ({ t: b.innerText.trim(), cut: b.scrollWidth > b.clientWidth + 1, h: b.offsetHeight }))); check(`${id} onglets entiers`, tabs.some(x => /Grimo/.test(x.t)) && tabs.every(x => !x.cut && x.h >= 44), tabs);
    await p.locator('#coll-tab-grimoire').click(); await p.waitForSelector('.gr-row'); await p.waitForTimeout(500); await fits('0/5'); await shot('1-zero'); check(`${id} une seule piste au départ`, await p.locator('.gr-bar').count() === 1);
    // Premier morceau : vraie sauvegarde après une vraie progression (compteur du serveur à la garantie)
    await p.evaluate(async () => { switchView('dig'); GameState.stats.blocksDestroyed += 1; Save.save(); await _syncToCloud(); });
    add(1); await p.evaluate(async () => { GameState.stats.blocksDestroyed += 1; Save.save(); await _syncToCloud(); }); await p.waitForSelector('#discovery-modal', { state: 'visible' }); await p.waitForTimeout(1000); await shot('2-decouverte');
    const m = await p.locator('#discovery-modal').innerText(); check(`${id} fenêtre du premier morceau`, /52/.test(m) && /1 \/ 5/.test(m) && !/undefined|\{/.test(m), m); await fits('fenêtre', '#discovery-inner');
    await p.locator('#btn-discovery-alt').click(); await p.waitForSelector('.gr-row.is-found'); await p.waitForTimeout(400); await fits('1/5'); await shot('3-un'); check(`${id} acquitté`, !!db.prepare("SELECT seen_ms FROM grimoire_pieces WHERE user_id = ? AND piece = 'p1'").get(uid).seen_ms); check(`${id} journal`, await p.evaluate(() => NotifLog.list ? NotifLog.list().some(x => x.ev === 'grimoire') : JSON.stringify(localStorage).includes('grimoire:voiles:p1')));
    await p.locator('.gr-rules summary').click(); await p.waitForTimeout(200); await fits('règles'); await p.locator('.gr-rules').scrollIntoViewIfNeeded(); await shot('4-regles');
    add(3, 4); db.prepare('UPDATE grimoire_pieces SET seen_ms = 1 WHERE user_id = ?').run(uid); await p.reload(); await ready(); await p.evaluate(() => _openGrimoire()); await p.waitForTimeout(700); await fits('3/5, plafond du jour'); await shot('5-trois');
    // 5/5 : assembler
    add(2, 5); db.prepare('UPDATE grimoire_pieces SET seen_ms = 1 WHERE user_id = ?').run(uid); await p.reload(); await ready(); await p.evaluate(() => _openGrimoire()); await p.waitForSelector('.gr-hit'); await p.waitForTimeout(500); await fits('5/5'); await shot('6-cinq'); check(`${id} assemblage visible sans défiler`, await seen('.gr-main') === true, await seen('.gr-main'));
    if (w === 320) await p.locator('.gr-main').click(); else for (let i = 0; i < 5; i++) { if (w === 390) await p.locator('.gr-hit').first().tap(); else { await p.locator('.gr-hit').first().focus(); await p.keyboard.press('Enter'); } await p.waitForTimeout(80); }
    await p.waitForSelector('.gr-formula'); await p.waitForTimeout(400); await fits('page assemblée'); await shot('7-page'); check(`${id} bouton d'incantation visible`, await seen('.gr-main') === true, await seen('.gr-main')); check(`${id} aucun œuf avant l'incantation`, db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND edition_id = 'grimoire_voiles'").get(uid).n === 0);
    // Incantation
    await p.locator('.gr-main').click(); await p.waitForSelector('.gr-sign'); await p.waitForTimeout(700); check(`${id} cinq signes à la vue`, await p.evaluate(() => [...document.querySelectorAll('.gr-sign')].every(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e && e.closest('.gr-sign') === b; }))); await fits('signes'); await shot('8-signes');
    await p.evaluate(() => _loadGrimoire()); check(`${id} relecture périodique : signes gardés`, await p.locator('.gr-sign').count() === 5);
    const at = await p.evaluate(() => [...document.querySelectorAll('.gr-sign')].map(b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    if (w === 390) { const cdp = await ctx.newCDPSession(p), t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await t('touchStart', ...at[0]); for (let i = 1; i < 5; i++) for (let k = 1; k <= 4; k++) { await t('touchMove', at[i - 1][0] + (at[i][0] - at[i - 1][0]) * k / 4, at[i - 1][1] + (at[i][1] - at[i - 1][1]) * k / 4); await p.waitForTimeout(12); } await t('touchEnd'); }
    else if (w === 320) { await p.locator('.gr-sign').nth(3).tap(); for (let i = 0; i < 5; i++) await p.locator('.gr-sign').nth(i).tap(); }
    else for (let i = 0; i < 5; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(60); }
    if (w !== 320) { await p.waitForTimeout(1300); await shot('9-lumiere'); }
    await p.waitForSelector('#discovery-modal', { state: 'visible' }); await p.waitForTimeout(1000); await shot('10-oeuf'); const e = await p.locator('#discovery-modal').innerText(); check(`${id} fenêtre de l'œuf, espèce secrète`, !/evanyth|undefined|\{/i.test(e) && e.length > 20, e); check(`${id} un seul œuf`, db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND edition_id = 'grimoire_voiles'").get(uid).n === 1);
    await p.locator('#btn-discovery-alt').click(); await p.waitForTimeout(1300); const inv = await p.locator('#inventory-panel').innerText(); check(`${id} œuf dans l'inventaire`, /Grimo/.test(inv) && !/evanyth/i.test(inv), inv.slice(0, 300)); await shot('11-inventaire');
    await p.evaluate(() => _openGrimoire()); await p.waitForTimeout(600); await fits('accomplie'); await shot('12-accomplie'); await p.reload(); await ready(); await p.waitForTimeout(1200); check(`${id} rien ne revient après rechargement`, !(await p.locator('#discovery-modal').isVisible()));
    // Essai rapide
    await p.evaluate(() => DigGrimoire.openTrial()); await p.waitForSelector('#grimoire-trial-modal .gr-hit'); await p.waitForTimeout(300); await fits('essai', '#grimoire-trial-modal'); await shot('13-essai'); await p.locator('#grimoire-trial-modal .gr-main').click(); await p.waitForSelector('#grimoire-trial-modal .gr-formula'); await p.locator('#grimoire-trial-modal .gr-main').click();
    for (let i = 0; i < 5; i++) await p.locator('#grimoire-trial-modal .gr-sign').nth(i).click(); await p.waitForFunction(() => document.querySelector('#grimoire-trial-modal [data-k="main"]') && !document.querySelector('#grimoire-trial-modal .gr-sign')); await fits('essai fini', '#grimoire-trial-modal'); await shot('14-essai-fini'); await p.keyboard.press('Escape');
    check(`${id} l'essai ne donne rien`, db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND edition_id = 'grimoire_voiles'").get(uid).n === 1);
    await close(); check(`${id} aucune erreur de page`, !errors.length, errors); await ctx.close();
  };
  const admin = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(10_000);
    await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#gri-sources tr', { state: 'attached' }); await p.waitForTimeout(600);
    check('admin : cinq sources', await p.locator('#gri-sources tr').count() === 5); await p.locator('#gri-card').scrollIntoViewIfNeeded(); await p.locator('#gri-card').screenshot({ path: `${OUT}/292-admin.png` });
    const put = async v => { await p.fill('#gri-sources [data-source="trip"] [data-f="pct"]', v); const [r] = await Promise.all([p.waitForResponse(x => x.url().endsWith('/api/admin/grimoire') && x.request().method() === 'PUT'), p.click('#gri-save')]); return r.status(); };
    check('admin : refus hors bornes, réglage puis retour', await put('150') === 400 && await put('25.5') === 200 && await put('20') === 200); check('admin : aucune erreur de page', !errors.length, errors); await ctx.close();
  };
  await Promise.all([[320, 640, 'nl'], [390, 844, 'fr'], [1280, 900, 'es']].map(a => one(a).catch(e => check(`${a[0]} parcours`, false, e.message))).concat(ADMIN ? admin().catch(e => check('admin', false, e.message)) : []));
  await browser.close(); console.log(bad ? `${bad} échec(s)` : 'Tout est bon'); process.exit(bad ? 1 : 0);
})();
