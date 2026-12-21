/**
 * Auto-Dig « barème D » (#129) — parcours joueur sur un serveur de TEST seulement (barème D déjà publié sur la base
 * de test, par exemple avec `node test/e2e/autodig-bareme-d-129.e2e.js --prepare <base.sqlite>`).
 * Compte inscrit neuf, Auto-Dig 2, 3 💎 et 450 000 🪙 : achète le niveau 3 en gemmes puis le niveau 4 en pièces ;
 * vérifie gemmes/pièces/niveau, les deux boutons et l'absence de débordement ; captures 320 / 390 / 1280.
 *
 *   NODE_ENV=test DB_FILE=test-129.sqlite PORT=3129 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3129 DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/autodig-bareme-d-129.e2e.js
 */
if (process.argv[2] === '--prepare') {
  process.env.DB_FILE = process.argv[3];
  const db = require('../../server/db');
  const catalog = require('../../server/upgradeCatalog');
  db.initDb(); catalog.init();
  const D = catalog.OWNER_DECISIONS.find(d => d.id === 'issue129-autodig-bareme-d');
  console.log(JSON.stringify(catalog.applyOwnerDecisions({ list: [D], now: Date.parse(D.at) })));
  process.exit(0);
}
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3129';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const pause = ms => new Promise(r => setTimeout(r, ms));
const check = (ok, msg) => { if (!ok) { console.error(`ÉCHEC : ${msg}`); process.exitCode = 1; } else console.log(`ok — ${msg}`); };

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[320, 640, 'mob320'], [390, 844, 'mob390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const user = `ad129${tag}${Date.now() % 100000}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/');
    await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(600);
    await page.evaluate(async () => {
      await Upgrades.fetchCatalog();
      GameState.upgrades.autodig = 2; GameState.gems = 3; GameState.coins = 450_000;
      switchView('upgrades'); renderUpgrades(); window.scrollTo(0, 0);
    });
    await pause(500);
    const before = await page.evaluate(() => ({
      n: document.querySelectorAll('.upgrade-btn[data-id="autodig"]').length,
      coinsTxt: document.querySelector('.upgrade-btn--coins[data-id="autodig"]')?.textContent.replace(/\s+/g, ' ').trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    }));
    check(before.n === 2, `[${tag}] deux boutons Auto-Dig (gemmes + pièces)`);
    check(/100K/.test(before.coinsTxt ?? ''), `[${tag}] bouton pièces « ${before.coinsTxt} »`);
    check(!before.overflow, `[${tag}] aucun débordement horizontal`);
    const card = page.locator('.upgrade-card', { has: page.locator('.upgrade-btn[data-id="autodig"]') });
    await card.scrollIntoViewIfNeeded();
    await card.screenshot({ path: `${SHOTS}/ad129-carte-avant-${tag}.png` });
    await page.click('.upgrade-btn[data-id="autodig"][data-pay="gems"]');
    await page.waitForFunction(() => GameState.upgrades.autodig === 3, null, { timeout: 5000 }).catch(() => {});
    await pause(300);
    await page.click('.upgrade-btn[data-id="autodig"][data-pay="coins"]');
    await page.waitForFunction(() => GameState.upgrades.autodig === 4, null, { timeout: 5000 }).catch(() => {});
    const after = await page.evaluate(() => ({ lvl: GameState.upgrades.autodig, gems: GameState.gems, coins: GameState.coins, mask: GameState.upgrades.autodig_coin_mask,
      gemsDisabled: document.querySelector('.upgrade-btn[data-id="autodig"][data-pay="gems"]')?.disabled,
      coinsDisabled: document.querySelector('.upgrade-btn[data-id="autodig"][data-pay="coins"]')?.disabled }));
    check(after.lvl === 4 && after.gems === 0 && after.coins >= 150_000 && after.coins < 160_000 && after.mask === 16, `[${tag}] niveau 3 en 💎 puis niveau 4 en 🪙 (pièces de l'Auto-Dig en plus) : ${JSON.stringify(after)}`);
    check(after.gemsDisabled && after.coinsDisabled, `[${tag}] niveau 5 : ni 8 💎 ni 800K 🪙 → deux boutons grisés`);
    await card.screenshot({ path: `${SHOTS}/ad129-carte-apres-${tag}.png` });
    await page.screenshot({ path: `${SHOTS}/ad129-ecran-${tag}.png` });
    check(!errors.length, `[${tag}] aucune erreur JS ${errors.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
