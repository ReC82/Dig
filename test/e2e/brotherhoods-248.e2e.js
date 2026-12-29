/**
 * Parcours Chromium réel #248 — chef et invité : Profil → créer, inviter, rejoindre, participer, lancer, actions du jour, lots, membres ; voie seule ; panel ; essai chronométré.
 * Serveur de TEST seulement. 390 fr · 320 (nl, es, it, en) · PC. Les points des jours passés sont écrits dans la base de test : le navigateur ne peut pas en envoyer.
 *   RATE_LIMIT=off ADMIN_SECRET=<32+> DB_FILE=test-248.sqlite PORT=3199 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3199 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/brotherhoods-248.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3199';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 100000, results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const make = async tag => {
    const name = `${tag}${RUN}`, r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const id = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
    db.prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (1, ?, 100, 100) ON CONFLICT DO UPDATE SET manual_blocks = 100, effective_manual_blocks = 100').run(id);
    return { name, id };
  };
  const chief = await make('bram'), mate = await make('noor'), alone = await make('sol'), browser = await chromium.launch({ executablePath: EXE });
  for (const [a, b] of [[chief, mate], [mate, chief]]) db.prepare('INSERT INTO friend_links (user_id, friend_id, since_ms) VALUES (?, ?, 0)').run(a.id, b.id);
  const open = async (user, w, h, lang = 'fr') => {
    const touch = w < 700, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /brotherhood|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(`${BASE}/`); await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    await page.goto(`${BASE}/`); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
    return { ctx, page, shot: n => page.screenshot({ path: `${SHOTS}/b248-${n}.png` }) };
  };
  const fits = async (s, name, sel = '.bh-box') => { const r = await s.page.evaluate(q => {
    const box = document.querySelector(q); if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) return 'déborde';
    const low = [...box.querySelectorAll('button, summary')].filter(b => b.getClientRects().length && b.offsetHeight < 40).map(b => b.className || b.tagName); if (low.length) return `petit : ${low}`;
    const cut = [...box.querySelectorAll('button, p, b, small')].filter(e => e.clientWidth && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent); if (cut.length) return `coupé : ${cut}`;
    return /undefined|NaN|\{\w+\}|\b[elastmhio]_\w+/.test(box.innerText) ? 'texte brut' : true;
  }, sel); check(`${name} : tient à l'écran`, r === true, r === true ? '' : String(r)); };
  const show = async s => { await s.page.evaluate(() => { DigBrotherhood.close(); return DigBrotherhood.open(); }); await s.page.waitForSelector('.bh-site'); await pause(350); };
  const ok = (s, k) => s.page.click(`.bh-box [data-k="${k}"]`).then(() => s.page.waitForSelector('.bh-box .fr-msg.is-ok')).then(() => pause(150));
  /** `n` points de jours passés de cette semaine, comme les écrit le serveur. */
  const past = (u, n) => { const from = db.prepare("SELECT COUNT(*) n FROM brotherhood_points WHERE user_id = ? AND day < '2001'").get(u.id).n; const p = db.prepare('SELECT * FROM brotherhood_plays WHERE user_id = ? ORDER BY week').get(u.id); for (let i = from; i < from + n; i++) db.prepare('INSERT INTO brotherhood_points (user_id, week, day, action, group_id, created_ms) VALUES (?, ?, ?, ?, ?, ?)').run(u.id, p.week, `2000-02-${10 + (i >> 1)}`, i % 2 ? 'trip' : 'blocks', p.group_id, Date.now()); if (p.group_id) db.prepare('UPDATE brotherhood_sites SET points = points + ? WHERE group_id = ? AND week = ?').run(n, p.group_id, p.week); };

  const together = async () => {
  // 1. Profil → Ma confrérie → créer, inviter
  const a = await open(chief.name, 390, 844); await a.page.evaluate(() => switchView('profile')); await a.page.waitForSelector('#prof-row-brotherhood'); await a.shot('profil-390'); await a.page.click('#prof-row-brotherhood'); await a.page.waitForSelector('.bh-site'); await pause(300); await fits(a, '390 départ'); await a.shot('depart-390');
  check('« Créer » visible sans défiler', await a.page.evaluate(() => document.querySelector('.bh-box [data-k="main"]').getBoundingClientRect().bottom <= innerHeight)); await a.page.click('.bh-box [data-k="main"]'); await a.page.fill('.bh-box [data-k="name"]', `Lampes ${RUN}`); await a.page.keyboard.press('Enter'); await a.page.waitForSelector('.fr-invite input'); await a.page.fill('.fr-invite input', mate.name.slice(0, 5)); await a.page.waitForSelector('.bh-sugs .btn'); await fits(a, '390 suggestions'); await a.page.click('.bh-sugs .btn'); await a.page.click('.bh-box [data-k="invite"]'); await a.page.waitForSelector(`[data-k="can-${mate.name}"]`); await a.shot('invite-390');

  // 2. Invité à 320 : cloche, rejoindre, participer ; le chef lance
  const m = await open(mate.name, 320, 640); await show(m); await fits(m, '320 invitation'); await m.shot('invitation-320'); await ok(m, 'main'); await fits(m, '320 membre'); await ok(m, 'main'); await fits(m, '320 prêt'); await m.shot('pret-320');
  await show(a); await ok(a, 'main'); check('« Lancer à 2 »', (await a.page.innerText('.bh-box [data-k="main"]')).includes('2')); await a.page.click('.bh-box [data-k="main"]'); await a.page.waitForSelector('[data-k="yes"]'); await fits(a, '390 confirmation'); await a.shot('lancer-390'); await ok(a, 'yes'); check('chantier à 2', db.prepare('SELECT n FROM brotherhood_sites').get()?.n === 2); await fits(a, '390 lancé'); await a.shot('lance-390');

  // 3. Points, palier, lot
  past(chief, 4); past(mate, 3); await show(a); await a.page.click('.bh-tier.is-due .btn'); await a.page.waitForSelector('.bh-lots'); await pause(200); await fits(a, '390 choix du lot'); await a.shot('lots-390'); await a.page.click('.bh-lot'); await a.page.waitForSelector('.bh-tier.is-got'); await pause(600); await a.shot('lot-pris-390'); check('lot crédité une fois', db.prepare('SELECT COUNT(*) n FROM brotherhood_claims WHERE user_id = ?').get(chief.id).n === 1 && db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'bois'").get(chief.id)?.qty === 3);
  await a.page.locator('.fr-row').first().scrollIntoViewIfNeeded(); await a.shot('membres-390'); await a.page.click('.fr-more'); await a.page.click('[data-k="o-exclude"]'); await a.page.waitForSelector('[data-k="yes"]'); await a.page.goBack().catch(() => {}); await pause(400); check('Retour : la confirmation se ferme, pas la fenêtre', !(await a.page.$('[data-k="yes"]')) && !!(await a.page.$('.bh-box')));
  await a.page.click(`[data-k="vis-${mate.name}"]`); await a.page.waitForSelector('#friends-modal .fr-msg'); check('« Visiter » passe par les droits des amis', !(await a.page.$('.bh-box'))); await a.page.keyboard.press('Escape');

  // 4. Cinq langues à 320, tout déplié ; PC
  const tongue = async l => { const s = await open(chief.name, 320, 640, l); await show(s); await s.page.evaluate(() => document.querySelectorAll('.bh-box .fr-fold').forEach(d => { d.open = true; })); await pause(200); await fits(s, `320 ${l} déplié`); await s.shot(`site-320-${l}`); await s.page.locator('.bh-box').screenshot({ path: `${SHOTS}/b248-tout-320-${l}.png` }).catch(() => {}); await s.ctx.close(); };
  await Promise.all([['fr', 'nl', 'es'], ['it', 'en']].map(async g => { for (const l of g) await tongue(l); }));
  past(chief, 5); past(mate, 6); const pc = await open(chief.name, 1366, 768); await show(pc); await fits(pc, 'PC'); await pc.shot('fini-pc'); check('ouvrage achevé affiché', !!(await pc.page.$('.bh-done'))); await pc.ctx.close();

  // 5. Quitter en cours : points conservés, suite seule
  await show(m); await m.page.locator('[data-k="f-opts"]').click(); await m.page.click('[data-k="leave"]'); await m.page.waitForSelector('[data-k="yes"]'); await fits(m, '320 quitter'); await ok(m, 'yes'); await fits(m, '320 après départ'); await m.shot('parti-320'); check('points et lots conservés', (await m.page.$$('.bh-tier.is-due')).length === 3);

  };
  const solo = async () => {
  // 6. Voie seule, compte sans village
  const s = await open(alone.name, 390, 844); await show(s); await s.page.click('[data-k="solo"]'); await s.page.waitForSelector('[data-k="yes"]'); await fits(s, '390 seul ?'); await ok(s, 'yes'); await fits(s, '390 seul'); await s.shot('seul-390');

  // 7. Essai : Paramètres → Bêta, à 4 puis reprise
  await s.page.keyboard.press('Escape'); await s.page.evaluate(() => switchView('settings')); const t = s.page.locator('#btn-trial-brotherhood'); await t.scrollIntoViewIfNeeded(); await s.shot('parametres-390'); const t0 = Date.now(), T = '#brotherhood-trial'; await t.click(); await s.page.waitForSelector(`${T} [data-k="main"]`); await pause(300); await fits(s, 'essai départ', `${T} .fyd-box`); await s.shot('essai-depart-390'); await s.page.click(`${T} [data-k="s-4"]`); await s.page.waitForSelector(`${T} .bh-try`);
  await fits(s, 'essai jour 1', `${T} .fyd-box`); await s.shot('essai-jour1-390');
  for (let d = 1; d <= 7; d++) { for (let k = 0; k < 2; k++) { if (!(await s.page.$(`${T} .bh-try`))) break; const n = await s.page.innerText(`${T} .bh-site`); await s.page.click(`${T} .bh-try .btn:not(:disabled)`); await s.page.waitForFunction(([q, x]) => document.querySelector(q).innerText !== x, [`${T} .bh-site`, n]); await pause(120); } if (d === 4) { await fits(s, 'essai jour 4', `${T} .fyd-box`); await s.shot('essai-jour4-390'); } if (d < 7) { const n = await s.page.innerText(`${T} .bh-site`); await s.page.click(`${T} .bh-site > .wc-go`); await s.page.waitForFunction(([q, x]) => document.querySelector(q).innerText !== x, [`${T} .bh-site`, n]); await pause(120); } }
  for (let i = 1; i <= 3; i++) { await s.page.click(`${T} .bh-tier.is-due > .btn`); await s.page.click(`${T} .bh-lot`); await s.page.waitForFunction(([q, n]) => document.querySelectorAll(q).length === n, [`${T} .bh-tier.is-got`, i]); await pause(120); } await fits(s, 'essai fin', `${T} .fyd-box`); await s.shot('essai-fin-390'); check('essai complet à 4', true, `${Math.round((Date.now() - t0) / 1000)} s`); check('essai : aucun lot réel', db.prepare('SELECT COUNT(*) n FROM brotherhood_claims WHERE user_id = ?').get(alone.id).n === 0);

  };
  await Promise.all([together(), solo()]);   // comptes distincts, un seul navigateur

  // 8. Panel (lit les groupes créés plus haut)
  if (process.env.DIG_E2E_ADMIN) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } }), p = await ctx.newPage(); p.on('pageerror', e => errors.push(`panel ${e.message}`)); await p.goto(`${BASE}/admin/`, { waitUntil: 'load' }); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await pause(1500); await p.evaluate(() => loadBrotherhoodAdmin()); await p.waitForFunction(() => document.getElementById('bh-groups').rows.length > 0);
    await p.evaluate(() => { document.querySelectorAll('.tab-content').forEach(x => x.classList.add('hidden')); document.getElementById('tab-brotherhoods').classList.remove('hidden'); }); await p.click('#btn-bh-sim'); await p.waitForFunction(() => /étape 3/.test(document.getElementById('bh-sim-out').textContent)); await p.fill('#bh-blocks', '11'); await p.click('#btn-bh-save'); await p.waitForFunction(() => /enregistré/.test(document.getElementById('bh-msg').textContent)); await p.fill('#bh-blocks', '10'); await p.click('#btn-bh-save'); await pause(500); await p.screenshot({ path: `${SHOTS}/b248-panel.png`, fullPage: true }); check('panel : simuler et enregistrer', true);
  }
  await browser.close(); db.close();
  console.log(results.join('\n')); console.log('erreurs :', errors.length ? errors.join('\n') : 'aucune'); process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e, errors); process.exit(1); });
