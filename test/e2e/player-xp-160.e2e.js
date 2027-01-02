/**
 * Parcours Chromium réel #160 — Profil → Compétences : ligne du Profil, niveau, XP, trois compétences, verrous, apprendre (confirmation, double tap), historique, règles, niveau gagné à une
 * sauvegarde, durée réduite à la Scierie, Retour du navigateur, panel. Serveur de TEST seulement ; 320 FR · 390 ES · PC EN · 320 NL · 390 IT en parallèle.
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/player-xp-160.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang) => {
    const touch = w < 800, id = `${w}-${lang}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (location.protocol === 'about:') return; localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /skills|sawmill|assets|village/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const M = '#skills-modal', shot = n => p.screenshot({ path: `${SHOTS}/160-${id}-${n}.png` });
    const fits = async n => { const r = await p.evaluate(b => {
      const x = document.querySelector(b); if (!x) return `absent ${b}`; const seen = [...x.querySelectorAll('button, li, p, b, small, span, summary')].filter(e => e.offsetHeight), bad = seen.filter(e => e.offsetWidth > 1 && e.tagName !== 'SUMMARY' && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 30)}`);
      const low = [...x.querySelectorAll('button, summary')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\b[a-z]_[a-z]+/.test(x.innerText) ? x.innerText : ''; }, M); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const user = `c160_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, sid = db.prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, a, b] of [['maison', 12, 12, 4, 4], ['scierie', 16, 13, 2, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, a, b);
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'bois', 52)").run(uid);
    const blocks = n => db.prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active) VALUES (?, ?, 1, ?, ?, 1) ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(sid, uid, n, n);
    const row = () => db.prepare('SELECT * FROM player_xp WHERE user_id = ?').get(uid), rank = s => db.prepare('SELECT rank FROM player_skills WHERE user_id = ? AND skill = ?').get(uid, s)?.rank ?? 0;
    const ready = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(900); };
    const profile = async () => { await p.evaluate(() => switchView('profile')); await p.waitForSelector('#prof-row-skills'); await pause(500); };
    // Départ : niveau 1, aucun point
    await ready(); await profile(); const rowText = await p.innerText('#prof-row-skills'); check(`${id} ligne du Profil au départ`, /1 · 0 \/ 50 XP/.test(rowText), rowText); const b = await p.locator('#prof-row-skills').boundingBox(); check(`${id} ligne visible sans défiler`, b.y + b.height < h, JSON.stringify(b)); await shot('00-profil');
    await press('#prof-row-skills'); await p.waitForSelector(`${M} .ps-card`); await pause(400); check(`${id} trois compétences, aucune proposée sans point`, await p.locator(`${M} .ps-card`).count() === 3 && await p.locator(`${M} [data-k^="learn-"]`).count() === 0); check(`${id} endurance et magie verrouillées avec leur raison`, await p.locator(`${M} .ps-lock`).count() === 2); await fits('départ'); await shot('01-depart');
    await p.goBack(); await p.waitForSelector(M, { state: 'detached' }); check(`${id} Retour ferme la fenêtre`, await p.evaluate(() => isViewActive('profile')));
    // Blocs validés, puis une sauvegarde : niveau gagné annoncé une fois
    blocks(360); await p.evaluate(() => { switchView('dig'); GameState.stats.totalClicks += 1; }); const saved = await p.evaluate(() => { Save.save(); return _pushSave(); }).catch(() => null);
    await pause(500); await shot('02-niveau'); check(`${id} niveau annoncé une fois`, (await p.evaluate(() => NotifLog.list().filter(n => /4$/.test(n.text) && /5/.test(n.text)).length)) === 1); check(`${id} niveau 5 acquis, 4 points`, row() && row().level === 5 && row().points === 4, `${saved} ${JSON.stringify(row())}`);
    await profile(); check(`${id} pastille de points`, (await p.innerText('#prof-row-skills .fr-count')) === '4'); await press('#prof-row-skills'); await p.waitForSelector(`${M} [data-k="learn-main_experte"]`); await pause(400); await fits('avec points'); await shot('03-points');
    const lb = await p.locator(`${M} [data-k="learn-main_experte"]`).boundingBox(); check(`${id} action visible sans défiler`, lb.y + lb.height <= h, JSON.stringify(lb));
    await press(`${M} [data-k="learn-main_experte"]`); await p.waitForSelector(`${M} [data-k="yes"]`); await pause(300); await fits('confirmation'); await shot('04-confirmer'); check(`${id} rien dépensé avant la confirmation`, row().points === 4); await p.keyboard.press('Escape'); await pause(200); check(`${id} Échap annule seulement la question`, await p.locator(`${M} [data-k="yes"]`).count() === 0 && await p.locator(M).count() === 1);
    await press(`${M} [data-k="learn-main_experte"]`); await p.locator(`${M} [data-k="yes"]`).dblclick().catch(() => {}); await p.waitForSelector(`${M} .fr-msg.is-ok`); await shot('05-appris'); await pause(600); check(`${id} double tap : rang 1, 1 point`, rank('main_experte') === 1 && row().points === 3, `${rank('main_experte')} ${row().points}`); await fits('appris');
    await press(`${M} [data-k="learn-main_experte"]`); await press(`${M} [data-k="yes"]`); await p.waitForFunction(m => document.querySelectorAll(`${m} [data-skill="main_experte"] .ps-pips i.is-on`).length === 2, M); await pause(900); check(`${id} rang 2, 2 points`, rank('main_experte') === 2 && row().points === 1);
    for (const s of await p.locator(`${M} summary`).all()) await s.click(); await pause(300); await fits('historique et règles'); await p.evaluate(m => { document.querySelector(m).scrollTop = 9999; }, M); await shot('06-historique');
    await p.click(`${M} [data-k="close"]`); await p.waitForSelector(M, { state: 'detached' }); check(`${id} ligne du Profil à jour`, (await p.innerText('#prof-row-skills .fr-count')) === '1');
    // Scierie : durée réduite affichée avant de payer, puis réelle
    await p.goto('about:blank'); await pause(500); db.prepare("INSERT INTO user_saves (user_id, data) SELECT ?, '{}' WHERE NOT EXISTS (SELECT 1 FROM user_saves WHERE user_id = ?)").run(uid, uid); db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', 900000, '$.coinsCents', 90000000) WHERE user_id = ?").run(uid);
    await ready(); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(() => DigVillage.goTo('scierie')); await p.waitForSelector('.vil-bscreen .vil-saw-act'); await pause(500); await shot('07-scierie'); const gives = await p.innerText('.vil-bscreen .vil-smelt-gives'); check(`${id} durée et mention avant commande`, /−4/.test(gives), gives);
    check(`${id} Scierie sans débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await press('.vil-bscreen .vil-saw-act'); await p.locator('.vil-confirm .vil-btn-primary').click(); let j = null; for (let i = 0; i < 40 && !j; i++) { await pause(200); j = db.prepare('SELECT * FROM sawmill_crafts WHERE user_id = ?').get(uid); } check(`${id} durée réelle −4 %`, j && j.ready_ms - j.started_ms === Math.round(j.qty * 600_000 * 0.96), JSON.stringify(j));
    await ctx.close();
  };
  const nextSeason = async () => {
    const sid = db.prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get(), old = db.prepare('SELECT start_at FROM seasons WHERE id = ?').get(sid.id).start_at; db.prepare("UPDATE seasons SET start_at = '2027-01-04 00:00:00' WHERE id = ?").run(sid.id);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`saison ${e.message}`));
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); });
    const user = `c160_s_${RUN}`; await p.goto(BASE); await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id; db.prepare('INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active) VALUES (?, ?, 1, 3400, 3400, 1)').run(sid.id, uid);
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && PickaxeCharges.isActive()); await pause(900); const a = await p.evaluate(() => ({ cap: PickaxeCharges.capacity(), ch: Math.floor(GameState.pickaxe.charges) }));
    await p.evaluate(() => DigSkills.open()); await p.waitForSelector('#skills-modal [data-k="learn-endurance"]');
    for (let r = 1; r <= 5; r++) { await p.click('#skills-modal [data-k="learn-endurance"]'); await p.click('#skills-modal [data-k="yes"]'); await p.waitForFunction(n => document.querySelectorAll('#skills-modal [data-skill="endurance"] .ps-pips i.is-on').length === n, r); await pause(250); } await pause(900); await p.evaluate(() => { document.querySelector('#skills-modal').scrollTop = 0; }); await p.screenshot({ path: `${SHOTS}/160-endurance-max.png` });
    const z = await p.evaluate(() => ({ cap: PickaxeCharges.capacity(), ch: Math.floor(GameState.pickaxe.charges) })); check('endurance rang 5 : +5 % de réserve, aucune charge offerte', z.cap === Math.round(a.cap * 1.05) && z.ch - a.ch <= 1, JSON.stringify([a, z]));
    await ctx.close(); db.prepare('UPDATE seasons SET start_at = ? WHERE id = ?').run(old, sid.id);
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); p.on('dialog', d => d.accept()); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
    await p.goto(`${BASE}/admin/#player-xp`); await p.waitForSelector('#pxp-form [data-pxp="base"]'); await pause(600); check('panel : contrôle juste', /✓/.test(await p.innerText('#pxp-check')), await p.innerText('#pxp-check'));
    for (const x of ['60', '50']) { await p.fill('[data-pxp="base"]', x); await Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/player-xp/.test(r.url())), p.click('#pxp-save')]); await pause(300); check(`panel courbe ${x}`, JSON.parse(db.prepare('SELECT data FROM player_xp_settings').get().data).base === Number(x)); }
    await p.selectOption('#pxp-skill', 'main_experte'); await p.click('#pxp-refund'); await pause(900); check('panel : points rendus', db.prepare("SELECT COUNT(*) n FROM player_skills WHERE skill = 'main_experte' AND rank > 0").get().n === 0 && /✓/.test(await p.innerText('#pxp-check'))); await p.screenshot({ path: `${SHOTS}/160-admin.png`, fullPage: true }); await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 640, 'fr')), safe('390', run(390, 844, 'es')), safe('pc', run(1280, 900, 'en')), safe('nl', run(320, 568, 'nl')), safe('it', run(390, 844, 'it'))]); await safe('saison', nextSeason()); await safe('admin', admin());
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
