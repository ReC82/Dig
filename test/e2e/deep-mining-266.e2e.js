/**
 * Parcours Chromium réel #266 — essai « actuel / proposé » du minage profond (Paramètres → Bêta), chronométré, à la main. 320 FR · 390 NL · PC EN.
 * Serveur de TEST seulement : DIG_E2E_BASE, DIG_E2E_DB, DIG_E2E_SHOTS.
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs'), path = require('path'), Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], M = '#mining-trial-modal';
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE });
  db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const run = async (w, h, lang) => {
    const touch = w < 800, id = `${w}-${lang}`, user = `e266_${lang}${RUN}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /quick-trial/.test(r.url())) errors.push(`${id} ${r.status()} ${r.url()}`); });
    const shot = n => p.screenshot({ path: `${SHOTS}/266-${id}-${n}.png` }), press = async s => { const l = p.locator(s).first(); if (touch) await l.tap(); else await l.click(); };
    const fits = async n => { const r = await p.evaluate(s => { const x = document.querySelector(`${s} .wc-box`), bad = [...x.querySelectorAll('button, b, small, span')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.slice(0, 24)), low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 44).length;
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low ? `${low} petit(s)` : /undefined|NaN|\{|\bb[êeè]ta\b/i.test(x.innerText) ? x.innerText : ''; }, M); check(`${id} ${n} : tient à l'écran`, !r, r); };
    await p.goto(BASE); await p.waitForFunction(() => typeof DigNews !== 'undefined');
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await pause(500);
    const stats = () => p.evaluate(() => JSON.stringify([GameState.stats, GameState.depth, GameState.coins])), before = await stats();
    await p.evaluate(() => switchView('settings')); await pause(900); await openTrial(p, 'mining_trial'); const t0 = Date.now();
    await p.waitForSelector(`${M} .mt-cols`); await pause(300); await fits('accueil'); await shot('1-accueil');
    check(`${id} action visible sans défiler`, await p.locator(`${M} [data-k="main"]`).evaluate(e => e.getBoundingClientRect().bottom <= innerHeight));
    for (const side of ['now', 'next']) {
      await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} .fyd-block`); await pause(200); if (side === 'now') { await fits('manche'); await shot('2-manche'); }
      const end = Date.now() + 45_000; while (Date.now() < end && await p.locator(`${M} .fyd-block:not([disabled])`).count()) { await p.locator(`${M} .fyd-block`).dispatchEvent('click').catch(() => {}); await pause(110); }
      await p.waitForSelector(`${M} .mt-cols`);
    }
    const nums = await p.locator(`${M} .mt-cols .mt-stat b`).allInnerTexts(); check(`${id} résultats des deux côtés`, nums.length === 6 && nums.every(x => /\d/.test(x)), nums.join(' '));
    await fits('résultats'); await shot('3-resultats'); await press(`${M} summary`); await pause(150); await fits('bloc par bloc'); await shot('4-journal');
    const secs = Math.round((Date.now() - t0) / 1000); check(`${id} essai complet sous 3 min`, secs < 180, `${secs} s`);
    await press(`${M} .wc-close`); check(`${id} fermé`, !await p.locator(M).count()); check(`${id} partie réelle inchangée`, before === await stats());
    await ctx.close();
  };
  const only = process.env.DIG_E2E_ONLY, views = [[320, 640, 'fr'], [390, 844, 'nl'], [1280, 900, 'en']].filter(v => !only || only.split(',').includes(String(v[0])));
  await Promise.all(views.map(v => run(...v).catch(e => check('parcours', false, e.message.slice(0, 300)))));
  await browser.close(); db.close();
  check('aucune erreur de page', !errors.length, errors.join(' | ')); console.log(out.join('\n')); process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
