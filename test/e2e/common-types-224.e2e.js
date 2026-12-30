/**
 * Parcours Chromium réel #224 — neuf paliers, fenêtre groupée d'un joueur déjà profond, bestiaire, essai rapide du carnivore de Glace. Serveur de TEST
 * seulement (base neuve, décisions appliquées). Comptes en parallèle : 320 FR · 390 NL · 390 ES · PC EN (clavier).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/common-types-224.e2e.js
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
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const SECRET = /Sleeto|Wafto|Rumblo/, REAL = ['inventory_stock', 'creature_eggs', 'creatures', 'creature_incubations', 'creature_explorations'];

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `e224_${lang}${RUN}`, touch = w < 800;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /quick-trial|assets|media/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const shot = n => p.screenshot({ path: `${SHOTS}/224-${id}-${n}.png` });
    const flat = async n => check(`${id} ${n} : aucun débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    db.prepare("INSERT OR REPLACE INTO season_rankings (season_id, user_id, max_depth) VALUES ((SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1), ?, 620)").run(uid);
    await p.goto(BASE); await p.waitForSelector('#discovery-modal:visible'); await pause(900);
    check(`${id} une fenêtre, 7 œufs, Diglings secrets`, await p.locator('.disc-egg-one').count() === 7 && !SECRET.test(await p.innerText('#discovery-modal')));
    await shot('1-groupe'); await flat('fenêtre'); await p.click('#btn-discovery-close'); await pause(500);
    check(`${id} objectif suivant 750 m`, /750/.test(await p.innerText('#egg-goal-d')));
    await p.evaluate(() => _openEggInventory()); await p.waitForSelector('.cr-pg-step'); await pause(500);
    const card = await p.evaluate(() => { const s = [...document.querySelectorAll('.cr-pg-step')]; return { n: s.length, got: s.filter(x => x.classList.contains('is-got')).length, rows: new Set(s.map(x => Math.round(x.getBoundingClientRect().top))).size, cut: s.some(x => x.scrollWidth > x.clientWidth + 1), low: [...document.querySelectorAll('.cr-pg-link')].some(b => b.offsetHeight < 44) }; });
    check(`${id} carte : 9 paliers, 7 reçus, deux lignes au plus, rien de coupé`, card.n === 9 && card.got === 7 && card.rows <= 2 && !card.cut && !card.low, JSON.stringify(card));
    await p.locator('.cr-progress-card').first().scrollIntoViewIfNeeded(); await shot('2-paliers'); await flat('paliers');
    // Essai rapide
    const real = () => JSON.stringify(REAL.map(t => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${t === 'creature_eggs' || t === 'creatures' ? 'owner_id' : 'user_id'} = ?`).get(uid).n)), before = real(), t0 = Date.now();
    const main = '.fyd-box [data-k="main"]', step = async () => { await p.waitForSelector(main, { timeout: 25000 }); if (touch) await p.click(main); else { await p.focus(main); await p.keyboard.press('Enter'); } await pause(300); };
    const fits = async n => { const r = await p.evaluate(() => { const b = document.querySelector('.fyd-box'), m = b.querySelector('[data-k="main"]'), i = [...b.querySelectorAll('img')].filter(x => x.complete && !x.naturalWidth).map(x => x.src);
      return b.scrollWidth > b.clientWidth ? 'déborde' : i.length ? i.join() : /undefined|NaN|viande|sleeto/.test(b.innerText) && !/fr/.test(document.documentElement.lang) ? b.innerText : m && m.getBoundingClientRect().bottom > innerHeight ? 'action sous l\'écran' : ''; }); check(`${id} ${n} tient à l'écran`, !r, r); };
    await openTrial(p, 'hunt_trial'); await p.waitForSelector(main); await pause(400); await fits('essai : œuf'); await shot('3-essai-oeuf');
    await step(); await p.waitForSelector('.fyd-busy'); await step(); await p.waitForFunction(() => /silhouette/.test(document.querySelector('.fyd-pic img').src)); await pause(400); await fits('essai : éclos'); await shot('4-essai-eclos');
    await step(); await step(); await p.waitForSelector('.fyd-done'); await pause(500);
    check(`${id} essai : œuf, éclosion et chasse en moins de 60 s`, Date.now() - t0 < 60000, `${Math.round((Date.now() - t0) / 1000)} s`);
    await step(); await step(); await pause(500); await p.waitForFunction(() => document.querySelectorAll('.fyd-loot').length === 2); await fits('essai : deux sorties'); await shot('5-essai-butin');
    check(`${id} essai : nom gardé secret, rien de réel`, !SECRET.test(await p.innerText('.fyd-box')) && real() === before);
    await p.keyboard.press('Escape'); await pause(300); check(`${id} essai fermé`, await p.locator('.fyd-box').count() === 0);
    // Bestiaire
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await pause(1200);
    const seg = p.locator('.cr-seg-btn'); if (await seg.count() > 1) { await seg.nth(1).click(); await pause(400); }
    await p.locator('.cr-origin').nth(1).click(); await pause(400);
    check(`${id} bestiaire : 9 espèces de progression, noms cachés`, await p.locator('.cr-btile').count() === 9 && !SECRET.test(await p.innerText('.cr-bgrid'))); await shot('6-bestiaire'); await flat('bestiaire');
    await ctx.close();
  };
  await Promise.all([[320, 568, 'fr'], [390, 844, 'nl'], [390, 844, 'es'], [1280, 900, 'en']].map(a => run(...a).catch(e => check(`parcours ${a.join('-')}`, false, e.message.split('\n').slice(0, 3).join(' ')))));
  await browser.close(); db.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(out.join('\n')); process.exitCode = out.some(x => x.startsWith('FAIL')) ? 1 : 0;
})();
