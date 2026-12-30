/**
 * Parcours Chromium #276 — niveaux avancés payés en pièces (serveur de TEST seulement, base neuve) : page ouverte pendant la bascule (refus sans débit),
 * prix affiché = prix débité, niveaux suivants dépliables, retour arrière ; 320 / 390 / PC, 4 langues.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-276.sqlite PORT=3176 node server/index.js      (la bascule est vérifiée chaque minute : parcours ≈ 2 min 30)
 *   DIG_E2E_BASE=http://127.0.0.1:3176 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/advanced-costs-276.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3176', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + extra : ''}`); };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push('pageerror ' + e.message); }); page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/'); const name = `cou${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const [t, x, w] of [['maison', 12, 4], ['puits', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, w, w);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  const coins = () => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents / 100;
  const cost = lv => JSON.parse(db.prepare("SELECT recipe FROM village_levels WHERE type = 'puits' AND level = ?").get(lv).recipe).coins;
  const from = async (day, want) => { db.prepare("UPDATE admin_config SET value = ? WHERE key = 'village_costs_from'").run(day); for (let i = 0; i < 140 && cost(3) !== want; i++) await pause(500); return cost(3) === want; };
  const open = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(300); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(400); await page.evaluate(() => DigVillage.goTo('puits')); await page.waitForSelector('.vil-up-go'); await pause(300); };
  const text = () => page.innerText('.vil-bscreen'), later = () => page.locator('.vil-later > summary');
  const buy = async () => { await page.locator('.vil-up-go').click(); await pause(300); const said = await page.innerText('.vil-confirm'); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(900); return said; };
  await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1500);
  const save = JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data); await page.goto('about:blank'); await pause(500);
  save.coinsCents = 200_000_000; save.coins = 2_000_000; db.prepare('UPDATE user_saves SET data = ?, version = version + 1 WHERE user_id = ?').run(JSON.stringify(save), uid);
  for (const k of ['pierre', 'planche_bois', 'lingot_fer']) put(k, 300);
  db.prepare("UPDATE village_buildings SET level = 2 WHERE user_id = ? AND type = 'puits'").run(uid);

  await from('jamais', 20_000); await open(); check('avant : ancien prix', /20\s?000/.test(await text()), await text());
  await page.locator('.vil-up-go').click(); await pause(300); check('bascule appliquée par le serveur', await from('2026-12-01', 60_000));
  await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(900); let t = await text();
  check('page restée ouverte : refus, rien débité, nouveau prix affiché', coins() === 2_000_000 && /vient de changer/.test(t) && /60\s?000/.test(t), `${coins()} ${t}`);
  check('niveaux suivants repliés', !/250\s?000/.test(t)); await later().scrollIntoViewIfNeeded(); await later().click(); await pause(200); t = await text();
  check('niveaux suivants : prix et durée', /Niveau 4 : 250\s?000 pièces, 2 h/.test(t) && /Niveau 5 : 800\s?000 pièces, 4 h/.test(t), t);
  for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(250); if (!await page.locator('.vil-later[open]').count()) await later().click(); await later().scrollIntoViewIfNeeded(); await pause(150);
    check(`${tag} : aucun débordement`, !await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.vil-bscreen *')].map(e => e.getBoundingClientRect().right - innerWidth)].some(x => x > 1)));
    check(`${tag} : cible d'au moins 44 px`, await page.evaluate(() => document.querySelector('.vil-later > summary').getBoundingClientRect().height >= 44)); await page.screenshot({ path: `${SHOTS}/c276-${tag}.png` }); }
  for (const [l, re] of [['en', /Level 4: 250,000 coins/], ['nl', /Niveau 4: 250\.000 munten/], ['es', /Nivel 4: 250\.000 monedas/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await page.setViewportSize({ width: 320, height: 640 }); await open(); await later().click(); await pause(200); check(`langue ${l}`, re.test(await text()), await text()); await page.screenshot({ path: `${SHOTS}/c276-${l}-320.png` }); }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.setViewportSize({ width: 390, height: 844 }); await open();
  const said = await buy(); check('prix confirmé = prix débité', /60\s?000/.test(said) && coins() === 1_940_000, `${coins()} ${said}`);
  check('retour arrière', await from('jamais', 20_000)); check('chantier payé conservé', db.prepare("SELECT work_target t FROM village_buildings WHERE user_id = ? AND type = 'puits'").get(uid).t === 3 && coins() === 1_940_000);
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 400)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
