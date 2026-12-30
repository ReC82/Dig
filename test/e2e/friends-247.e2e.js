/**
 * Parcours Chromium réel #247 — deux comptes : inviter (suggestions), accepter depuis le Profil, visiter, aider, journal et avis ; puis l'essai rapide chronométré.
 * Serveur de TEST seulement. 390 fr · 320 (nl, es, it, en) · PC.
 *   RATE_LIMIT=off DB_FILE=test-247.sqlite PORT=3199 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3199 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/friends-247.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3199';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 100000, H = 3.6e6, results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();   // section Bêta des Paramètres, comme en ligne
  const make = async (tag, land) => {
    const name = `${tag}${RUN}`, r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const id = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id, now = Date.now();
    db.prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (1, ?, 500, 500) ON CONFLICT DO UPDATE SET manual_blocks = 500, effective_manual_blocks = 500').run(id);
    if (land) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
      [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
      for (const [t, x, y, w, l] of [['maison', 12, 12, 4, 1], ['forge', 16, 12, 3, 1], ['artisanat', 8, 12, 2, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, w, l);
      db.prepare("UPDATE village_buildings SET work_target = 2, work_started_ms = ?, work_ends_ms = ?, work_request = 'e2e' WHERE user_id = ? AND type = 'maison'").run(now - H, now + 5 * H, id);
      db.prepare("INSERT INTO village_parcel_works (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 3, 2, 5, ?, ?, ?)").run(id, now, now + 6 * H, `e2e${id}abcdef`);
    }
    return { name, id };
  };
  const helper = await make('bram', false), owner = await make('noor', true), browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, lang = 'fr') => {
    const touch = w < 700, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /friends|village|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(`${BASE}/`); await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    await page.goto(`${BASE}/`); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
    return { ctx, page, shot: n => page.screenshot({ path: `${SHOTS}/f247-${n}.png` }) };
  };
  const fits = async (s, name, sel = '.fr-box') => { const r = await s.page.evaluate(q => {
    const box = document.querySelector(q); if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) return 'déborde';
    const low = [...box.querySelectorAll('button:not(.fr-bld), summary')].filter(b => b.getClientRects().length && b.offsetHeight < 40).map(b => b.className || b.tagName); if (low.length) return `petit : ${low}`;
    const cut = [...box.querySelectorAll('button:not(.fr-bld), p, b, small')].filter(e => e.clientWidth && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent); if (cut.length) return `coupé : ${cut}`;
    return /undefined|NaN|\{\w+\}|\b[ekc]_\w+/.test(box.innerText) ? 'texte brut' : true;
  }, sel); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const settings = async s => { return { click: () => openTrial(s.page, 'friends_trial') }; };

  // 1. Profil → Amis → inviter avec les suggestions (compte sans village)
  const a = await open(helper.name, 390, 844);
  await a.page.evaluate(() => switchView('profile')); await a.page.waitForSelector('#prof-row-friends'); await a.shot('profil-390'); await a.page.click('#prof-row-friends'); await a.page.waitForSelector('.fr-invite input'); await pause(300); await fits(a, '390 liste vide'); await a.shot('vide-390');
  await a.page.fill('.fr-invite input', owner.name.slice(0, 5)); await a.page.waitForSelector('.fr-sug'); await a.shot('suggestions-390'); await a.page.keyboard.press('ArrowDown'); await a.page.keyboard.press('Enter'); check('clavier : pseudo choisi', await a.page.inputValue('.fr-invite input') === owner.name); await a.page.keyboard.press('Enter');
  await a.page.waitForSelector('.fr-msg.is-ok'); check('demande envoyée', (await a.page.innerText('.fr-msg')).includes(owner.name));

  // 2. Village → bulle → accepter (320 px, cinq langues sur la liste)
  const o = await open(owner.name, 320, 640); await o.page.waitForFunction(() => DigVillage.isAllowed()); await o.page.evaluate(() => switchView('village')); await o.page.waitForSelector('.vil-bub-friends'); await pause(900);
  check('bulle : pastille', await o.page.innerText('.vil-bub-friends .vil-bub-todo') === '1'); check('320 : bulles sur l\'écran', await o.page.evaluate(() => [...document.querySelectorAll('.vil-bub')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }))); await o.shot('village-320');
  await o.page.click('.vil-bub-friends'); await o.page.waitForSelector('.fr-row'); await fits(o, '320 demande reçue'); await o.shot('demande-320'); await o.page.click('.fr-row .btn-primary'); await o.page.waitForSelector('.fr-more'); check('amis', db.prepare('SELECT COUNT(*) n FROM friend_links').get().n >= 2);

  // 3. Visiter, aider
  await a.page.keyboard.press('Escape'); check('Échap ferme', !(await a.page.$('.fr-box'))); await a.page.evaluate(() => DigFriends.open()); await a.page.waitForSelector('.fr-who .is-help'); await fits(a, '390 liste'); await a.shot('liste-390');
  await a.page.click('.fr-row .btn-primary'); await a.page.waitForSelector('.fr-site'); await pause(700); await fits(a, '390 visite'); await a.shot('visite-390');
  check('« Aider » visible sans défiler', await a.page.evaluate(() => document.querySelector('.fr-site .wc-go').getBoundingClientRect().bottom <= innerHeight)); await a.page.click('.fr-bld >> nth=1'); check('nom du bâtiment', (await a.page.innerText('.fr-cap')).includes('·'));
  const end = () => db.prepare("SELECT work_ends_ms e FROM village_buildings WHERE user_id = ? AND type = 'maison'").get(owner.id).e, before = end(); await a.page.locator('.fr-site .wc-go').first().click(); await a.page.waitForSelector('.fr-fx'); await pause(700); await a.shot('aide-390');
  check('échéance avancée de 15 min', before - end() === 15 * 60_000, `${(before - end()) / 60_000} min`); check('plus de bouton « Aider » aujourd\'hui', !(await a.page.$('.fr-site .wc-go'))); await fits(a, '390 après l\'aide');
  await a.page.goBack().catch(() => {}); await pause(500); check('bouton Retour : liste', await a.page.isVisible('.fr-invite').catch(() => false)); await a.page.click('.fr-fold summary >> nth=0'); await a.shot('journal-390');

  // 4. Le propriétaire voit le merci, le journal, puis le gain sur son chantier
  await o.page.keyboard.press('Escape'); await o.page.evaluate(() => DigFriends.open()); await o.page.waitForSelector('.fr-thanks'); await fits(o, '320 aide reçue'); await o.shot('merci-320'); await o.page.click('.fr-more'); await o.page.click('[data-k="o-block"]'); await fits(o, '320 confirmation'); await o.shot('bloquer-320'); await o.page.click('[data-k="no"]');
  await o.page.keyboard.press('Escape'); await pause(600); await o.page.evaluate(id => DigVillage.goToBuilding(id), db.prepare("SELECT id FROM village_buildings WHERE user_id = ? AND type = 'maison'").get(owner.id).id); await o.page.waitForSelector('.vil-helped'); await o.shot('maison-320'); await o.ctx.close();

  // 5. Quatre autres langues à 320, PC
  for (const l of ['nl', 'es', 'it', 'en']) { const s = await open(helper.name, 320, 640, l); await s.page.evaluate(() => DigFriends.open()); await s.page.waitForSelector('.fr-more'); await s.page.evaluate(() => document.querySelectorAll('.fr-fold').forEach(d => { d.open = true; })); await fits(s, `320 ${l} liste`); await s.page.click('.fr-row .btn-secondary'); await s.page.waitForSelector('.fr-site'); await fits(s, `320 ${l} visite`); if (l === 'nl') { await pause(500); await s.shot('visite-320-nl'); } await s.ctx.close(); }
  const pc = await open(helper.name, 1366, 768); await pc.page.evaluate(() => DigFriends.open()); await pc.page.waitForSelector('.fr-more'); await pc.shot('liste-pc'); await pc.page.click('.fr-row .btn-secondary'); await pc.page.waitForSelector('.fr-site'); await pause(700); await fits(pc, 'PC visite'); await pc.shot('visite-pc'); await pc.ctx.close();

  // 6. Essai : Paramètres → Bêta, compte sans village, chronométré
  await a.ctx.close(); const e = await open(helper.name, 390, 844); const t = await settings(e); await e.shot('parametres-390'); const t0 = Date.now(); await t.click();
  for (const [sel, n] of [['.fr-empty', 'depart'], ['.fr-site .wc-go', 'aider'], ['.fr-fx', 'aide']]) { await e.page.waitForSelector(`#friends-trial ${sel}`); await pause(400); await fits(e, `essai ${n}`, '#friends-trial .fyd-box'); await e.shot(`essai-${n}-390`); await e.page.click('#friends-trial [data-k="main"]'); }
  for (let i = 1; i <= 3; i++) { await e.page.waitForFunction(k => document.querySelectorAll('#friends-trial .fyd-row .btn-secondary').length === k - 1, i); await pause(500); if (i === 2) { await fits(e, 'essai reçu', '#friends-trial .fyd-box'); await e.shot('essai-recu-390'); } await e.page.click('#friends-trial .fyd-row [data-k="main"]'); }
  await e.page.waitForSelector('#friends-trial > .fyd-box > .fyd-done'); await pause(500); await e.shot('essai-fin-390'); check('essai complet', true, `${Math.round((Date.now() - t0) / 1000)} s`); check('essai : aucune aide réelle', db.prepare('SELECT COUNT(*) n FROM friend_helps WHERE friend_id = ?').get(helper.id).n === 0);
  await browser.close(); db.close();
  console.log(results.join('\n')); console.log('erreurs :', errors.length ? errors.join('\n') : 'aucune'); process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e, errors); process.exit(1); });
