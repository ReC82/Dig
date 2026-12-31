/**
 * Parcours Chromium #288 (serveur de TEST seulement, base neuve) : Boutique → matériau recherché → « Vendre » → conseil de réserve → vente au prix affiché ;
 * 320 / 390 / PC, 4 langues.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-288.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/material-balance-288.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + extra : ''}`); };

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push(e.message); });
  await page.goto(BASE + '/'); const name = `mat${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0)").run(uid);
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  for (const [i, q] of [['pierre', 120], ['gres', 5], ['charbon', 30]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, i, q);
  const ranks = JSON.parse(db.prepare('SELECT parcel_ranks r FROM village_settings').get().r); check('serveur : première extension sans argile', JSON.stringify(ranks[0].materials) === '{"pierre":20,"gres":8}', JSON.stringify(ranks[0]));
  const ready = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1500); await page.evaluate(() => _openShopTab('materials')); await page.waitForSelector('.matshop-sell'); await pause(300); };
  const fits = sel => page.evaluate(s => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(`${s}, ${s} *`)].every(e => e.getBoundingClientRect().right <= innerWidth + 1), sel);
  const row = () => page.locator('.matshop-row', { has: page.locator('.matshop-sell') }).filter({ hasText: /Pierre|Stone|Steen|Piedra/ }).first();
  for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
    await page.setViewportSize({ width: w, height: h }); await ready(); const t = await row().innerText();
    check(`${tag} : Pierre recherchée, prix de vente affiché`, /Recherché · Vendre 3\d\d/.test(t), t); check(`${tag} : Boutique sans débordement`, await fits('.matshop')); await page.screenshot({ path: `${SHOTS}/m288-shop-${tag}.png` });
    await row().locator('.matshop-sell').click(); await page.waitForSelector('.inv-sell-li .mon-form'); await pause(400); const f = await page.innerText('.inv-sell-li');
    check(`${tag} : conseil de réserve`, /en demandent \d+\. Tu peux en vendre \d+/.test(f), f); check(`${tag} : étiquette entière`, await page.evaluate(() => [...document.querySelectorAll('.inv-wanted')].length > 1 && [...document.querySelectorAll('.inv-wanted')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= e.closest('.inv-row').getBoundingClientRect().right))); check(`${tag} : vente sans débordement`, await fits('.inv-sell-li')); await page.screenshot({ path: `${SHOTS}/m288-sell-${tag}.png` });
  }
  await page.locator('.inv-spare').click(); const price = await page.evaluate(async () => (await (await fetch('/api/inventory/sale')).json()).prices.pierre);
  const q = Number(await page.inputValue('.inv-sell-qty')); await page.locator('.inv-sell-confirm').click(); await pause(1800);
  const s = db.prepare('SELECT * FROM material_sales WHERE user_id = ?').get(uid); check('vente du surplus au prix affiché, stock commun approvisionné', s && s.qty === q && s.unit_cents === price && db.prepare("SELECT qty FROM material_pool WHERE scope = 'real' AND item = 'pierre'").get().qty === q, JSON.stringify(s));
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of [['en', /Wanted · Sell/], ['nl', /Gezocht · Verkopen/], ['es', /Buscado · Vender/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await ready(); check(`langue ${l}`, re.test(await page.innerText('.matshop')) && await fits('.matshop')); }
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 400)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
