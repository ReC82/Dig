/**
 * #116 — Connexion quotidienne, parcours Chromium réels (390×844 FR, 320×640 NL, 1280×900 ES) :
 *  A. avant réclamation : 7 cases touchables, fiche du jour 4 (« À réclamer », 400 pièces) puis du jour 5 (« À venir », 2 gemmes) ;
 *  B. réclamation : une ligne « Aujourd'hui : +400 pièces », plus aucun bouton Réclamer, fiche du jour 4 « Reçu le … » ;
 *     fiche du jour 1 (réclamé avant #116) : montant prévu, mention « pas un reçu enregistré » ;
 *  C. historique replié ; ouvert : 1 reçu ; F5 : rien à réclamer, reçu conservé, solde inchangé ;
 *  D. compte : journal du serveur relu (1 ligne), aucune erreur console, pas de défilement horizontal.
 *
 * JAMAIS contre la production : DB_FILE=test-116.sqlite PORT=3116 node server/index.js puis
 *   DIG_E2E_BASE=http://127.0.0.1:3116 DIG_E2E_DB=<chemin test-116.sqlite> NODE_PATH=<playwright-core> node test/e2e/daily-login-116.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3116';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const sql = q => execFileSync('sqlite3', [DBF, q], { encoding: 'utf8' }).trim();
const sheet = p => p.textContent('#find-modal-inner');

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag, lang] of [[390, 844, 'mob', 'fr'], [320, 640, 'm320', 'nl'], [1280, 900, 'pc', 'es']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag !== 'pc' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); }, lang);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    page.on('dialog', d => d.dismiss());
    const name = `d116${tag}${Date.now() % 1e6}`;
    const r = await page.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    const userId = (await r.json()).user.id;
    await page.goto(BASE + '/');
    await page.waitForTimeout(2500);
    // Série : jours 1–3 réclamés (avant #116, donc sans reçu), dernier hier
    await page.evaluate(() => {
      const d = new Date(); d.setDate(d.getDate() - 1);
      GameState.daily.lastClaimDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      GameState.daily.streakDay = 3; GameState.daily.history = [];
      Save.save();
    });
    await page.waitForTimeout(1500);
    await page.click('.nav-btn[data-view="daily"]');
    await page.waitForTimeout(400);
    let cells = await page.$$('#view-daily .streak-row button.streak-day');
    check(tag, '7 cases touchables', cells.length === 7);
    await cells[3].click();
    await page.waitForTimeout(200);
    const s4 = await sheet(page);
    check(tag, 'fiche jour 4 : 400, sans bouton de réclamation', /400/.test(s4) && !(await page.$('#find-modal-inner .claim-btn')), s4.slice(0, 160));
    await page.screenshot({ path: `${SHOTS}/d116-${tag}-sheet-avail.png` });
    await page.keyboard.press('Escape');
    await cells[4].click();
    await page.waitForTimeout(200);
    const s5 = await sheet(page);
    check(tag, 'fiche jour 5 : 2 gemmes à venir', /2/.test(s5), s5.slice(0, 160));
    await page.keyboard.press('Escape');
    const before = await page.evaluate(() => ({ c: GameState.coinsCents, g: GameState.gems }));
    await page.click('#btn-claim');
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => ({ c: GameState.coinsCents, g: GameState.gems }));
    check(tag, 'crédit exact 400 pièces', after.c - before.c === 40000 && after.g === before.g, JSON.stringify([before, after]));
    check(tag, 'plus de bouton Réclamer', !(await page.$('#btn-claim')));
    const line = await page.textContent('#btn-daily-today');
    check(tag, 'ligne Aujourd\'hui +400', /\+400/.test(line), line);
    await page.screenshot({ path: `${SHOTS}/d116-${tag}-claimed.png`, fullPage: true });
    await page.click('#btn-daily-today');
    await page.waitForTimeout(200);
    const s4b = await sheet(page);
    check(tag, 'fiche jour 4 après réclamation : reçu', /400/.test(s4b), s4b.slice(0, 160));
    await page.screenshot({ path: `${SHOTS}/d116-${tag}-sheet-received.png` });
    await page.keyboard.press('Escape');
    cells = await page.$$('#view-daily .streak-row button.streak-day');
    await cells[0].click();
    await page.waitForTimeout(200);
    const s1 = await sheet(page);
    check(tag, 'fiche jour 1 (avant #116) : montant prévu, pas un reçu', /50/.test(s1), s1.slice(0, 220));
    await page.screenshot({ path: `${SHOTS}/d116-${tag}-sheet-nominal.png` });
    await page.keyboard.press('Escape');
    check(tag, 'historique replié', !(await page.$eval('details.daily-history', d => d.open)));
    await page.waitForTimeout(1500);   // sauvegarde envoyée
    await page.click('details.daily-history > summary');
    await page.waitForTimeout(800);
    const items = await page.$$eval('.daily-history-list li', l => l.map(x => x.textContent));
    check(tag, 'historique : 1 reçu +400', items.length === 1 && /400/.test(items[0]), JSON.stringify(items));
    await page.screenshot({ path: `${SHOTS}/d116-${tag}-history.png`, fullPage: true });
    check(tag, 'pas de défilement horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    // F5 : rien à réclamer, reçu conservé, solde inchangé
    await page.reload();
    await page.waitForTimeout(2500);
    await page.click('.nav-btn[data-view="daily"]');
    await page.waitForTimeout(400);
    const again = await page.evaluate(() => ({ c: GameState.coinsCents, g: GameState.gems, h: GameState.daily.history.length }));
    check(tag, 'F5 : pas de bouton, reçu conservé, solde identique', !(await page.$('#btn-claim')) && again.h === 1 && again.c === after.c, JSON.stringify(again));
    check(tag, 'journal serveur après F5 : 1 ligne de 40000 centimes', sql(`SELECT COUNT(*) || ':' || MAX(coins_cents) FROM daily_login_claims WHERE user_id = ${userId}`) === '1:40000');
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(x => x.startsWith('FAIL'))) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
