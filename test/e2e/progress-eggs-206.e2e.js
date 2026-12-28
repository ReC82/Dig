/**
 * Parcours Chromium réel #206 — serveur de TEST seulement (base neuve, décisions appliquées au démarrage) :
 *  - écran de minage : pastille « premier œuf à 50 m » (barre, explication au toucher, aucun chevauchement), invité puis inscrit ;
 *  - palier franchi : fenêtre illustrée ; rattrapage de plusieurs paliers : UNE seule fenêtre ; pastille retirée après 1 000 m ;
 *  - Objets spéciaux (paliers, cartes), Diglings (filtre Progression), bestiaire ; FR/EN/NL/ES, 320 / 390 / 1280, admin.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/progress-eggs-206.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const shell = fs.readdirSync(PW).filter(d => d.startsWith('chromium_headless_shell-')).sort().pop();
const EXE = `${PW}/${shell}/chrome-headless-shell-linux64/chrome-headless-shell`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
let bad = 0;
const check = (name, cond, extra = '') => { if (!cond) bad++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const RUN = Date.now().toString(36).slice(-5);
const SIZES = [[320, 640, '320', 'fr'], [390, 844, '390', 'nl'], [390, 844, '390', 'es'], [1280, 900, 'pc', 'en']];
const NAMES = /Pebbo|Tuftik|Embrik|Ripplo|Clayto|Glinto|Sleeto|Wafto|Rumblo/;
const db = new Database(DBF);
const setDepth = (uid, d) => db.prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES ((SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1), ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth`).run(uid, d);

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  for (const [w, h, tag, lang] of SIZES) {
    const id = `${tag}-${lang}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, deviceScaleFactor: 2 });
    await ctx.addInitScript(l => {
      localStorage.setItem('dig_lang', l);
      localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); });
    }, lang);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${id} ${e.message}`));
    const shot = n => page.screenshot({ path: `${SHOTS}/206-${id}-${n}.png` });
    const noScroll = async n => check(`${id} ${n} : aucun débordement`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(BASE); await pause(1500);
    check(`${id} invité : pastille 50 m`, await page.locator('#egg-goal').isVisible() && /50/.test(await page.locator('#egg-goal-d').innerText()));
    const overlap = () => page.evaluate(() => {
      const r = e => e.getBoundingClientRect(), a = r(document.getElementById('egg-goal'));
      return ['block', 'block-name', 'btn-pvp', 'hp-bar-wrap', 'bomb-quick', 'key-quick', 'rune-quick', 'block-rarity'].filter(i => { const e = document.getElementById(i); if (!e || e.hidden) return false; const b = r(e); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; });
    });
    let over = await overlap();
    check(`${id} pastille sans chevauchement (invité)`, !over.length, over.join(','));
    await page.locator('#egg-goal').click(); await pause(200); await shot('1-objectif-invite');
    check(`${id} explication ouverte`, await page.locator('#egg-goal-pop').isVisible());
    await page.keyboard.press('Escape');
    check(`${id} explication fermée`, await page.locator('#egg-goal-pop').isHidden());
    // Compte inscrit (interface de jeu relue après inscription)
    const user = `e206_${RUN}_${tag}${lang}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(`${id} inscription`, reg < 300, String(reg));
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    setDepth(uid, 52);
    await page.reload(); await pause(3500);
    const modal = page.locator('#discovery-modal');
    check(`${id} fenêtre du premier œuf`, await modal.isVisible());
    let txt = await modal.innerText();
    check(`${id} premier œuf : palier dit, Digling secret`, /50/.test(txt) && !NAMES.test(txt), txt.replace(/\s+/g, ' ').slice(0, 260));
    await shot('2-premier-oeuf'); await noScroll('fenêtre');
    await page.locator('#btn-discovery-close').click(); await pause(600);
    check(`${id} objectif suivant 100 m`, /100/.test(await page.locator('#egg-goal-d').innerText()));
    over = await overlap();
    check(`${id} pastille sans chevauchement (inscrit : duel, bombe)`, !over.length, over.join(','));
    check(`${id} pastille : texte entier`, await page.evaluate(() => { const b = document.getElementById('egg-goal'); return b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight; }));
    await shot('3-objectif-suivant');
    setDepth(uid, 1000);
    await page.reload(); await pause(3500);
    check(`${id} UNE fenêtre pour 8 œufs`, await page.locator('.disc-egg-one').count() === 8);
    txt = await modal.innerText();
    check(`${id} groupe : Digling secret`, !NAMES.test(txt), txt.replace(/\s+/g, ' ').slice(0, 260));
    check(`${id} groupe : œufs au-dessus du titre`, await page.evaluate(() => document.getElementById('discovery-title').getBoundingClientRect().top >= Math.max(...[...document.querySelectorAll('.disc-egg-one')].map(e => e.getBoundingClientRect().bottom)) - 1));
    await shot('4-groupe'); await noScroll('groupe');
    await page.locator('#btn-discovery-close').click(); await pause(600);
    check(`${id} aucune autre fenêtre`, await modal.isHidden());
    check(`${id} pastille retirée après 1 000 m`, await page.locator('#egg-goal').isHidden());
    await page.reload(); await pause(3000);
    check(`${id} fenêtre jamais rejouée`, await modal.isHidden());
    await page.evaluate(() => _openEggInventory()); await pause(1500);
    check(`${id} œufs : 9 paliers reçus`, await page.locator('.cr-pg-step.is-got').count() === 9);
    await shot('5-oeufs'); await noScroll('œufs');
    await page.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await pause(1500);
    const seg = page.locator('.cr-seg-btn'); if (await seg.count() > 1) { await seg.nth(1).click(); await pause(600); }
    const f = page.locator('.cr-origin');
    check(`${id} filtres de provenance`, await f.count() >= 3, (await f.allInnerTexts()).join(' | '));
    await f.nth(1).click(); await pause(500);
    check(`${id} bestiaire Progression : 9 espèces`, await page.locator('.cr-btile').count() === 9);
    await shot('6-bestiaire'); await noScroll('bestiaire');
    await page.locator('.cr-btile').first().click(); await pause(400); await shot('7-fiche');
    await ctx.close();
  }
  check('aucune erreur JavaScript', !errors.length, errors.join(' ; '));
  await browser.close(); db.close();
  console.log(bad ? `${bad} échec(s)` : 'TOUT VERT'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
