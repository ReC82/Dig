/**
 * Parcours Chromium réel #225 — œuf caché trouvé par une vraie sauvegarde, carte et fenêtre, bestiaire filtré, essai rapide, panel (couverture). Serveur de
 * TEST seulement (base neuve, décisions appliquées). 320 FR · 390 NL · 320 ES · PC EN (clavier) ; admin en 390 et PC.
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/hidden-eggs-225.e2e.js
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
const H = require('../../server/hiddenEggs225'), CARDS = H.EDITIONS_225.length, UNCOMMON = H.SPECIES_225.filter(x => x.rarity === 'peu-commun').length;
const pause = ms => new Promise(r => setTimeout(r, ms));
const SECRET = new RegExp([...H.SPECIES_225.map(x => x.names.fr), 'Opal'].join('|')), REAL = ['inventory_stock', 'creature_eggs', 'creatures', 'creature_incubations', 'creature_explorations', 'creature_hidden_cursors'];

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /quick-trial|assets|media|creatures/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `e225_${lang}${RUN}`, { ctx, p, touch } = await page(w, h, lang);
    const shot = n => p.screenshot({ path: `${SHOTS}/225-${id}-${n}.png` });
    const flat = async n => check(`${id} ${n} : aucun débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    // Œuf réel au canal « hidden » (le tirage lui-même : test/hidden-eggs-225.test.js)
    const ed = db.prepare("SELECT species_id s, status FROM creature_editions WHERE id = 'cache_air_2'").get(); check(`${id} édition active`, ed && ed.status === 'active');
    const serial = db.prepare("SELECT COALESCE(MAX(serial), 0) + 1 n FROM creature_eggs WHERE edition_id = 'cache_air_2'").get().n;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, mint_key, provenance) VALUES (?, 'real', 'cache_air_2', 'hushlo', ?, 'hidden', ?, ?, ?, '{\"source\":\"hidden\"}')").run(require('crypto').randomUUID(), serial, uid, uid, `hidden:cache_air_2:${uid}`);
    await p.goto(BASE); await p.waitForSelector('#discovery-modal:visible'); await pause(900);
    const win = await p.innerText('#discovery-modal'); check(`${id} fenêtre : œuf caché, type et rareté, Digling secret`, !SECRET.test(win) && !/disc_|undefined|\{/.test(win), win.replace(/\s+/g, ' ').slice(0, 130));
    await shot('1-fenetre'); await flat('fenêtre'); await p.click('#btn-discovery-close'); await pause(500);
    await p.evaluate(() => _openEggInventory()); await p.waitForSelector('.cr-hidden-card'); await pause(500); await p.locator('.cr-hidden-card').first().scrollIntoViewIfNeeded();
    const card = await p.evaluate(() => { const k = document.querySelector('.cr-hidden-card'), c = [...k.querySelectorAll('.cr-fossil-chip')]; return { n: c.length, got: c.filter(x => x.classList.contains('is-owned')).length, wide: k.scrollWidth > k.clientWidth + 1, h: Math.round(k.offsetHeight), cut: c.some(x => x.scrollWidth > x.clientWidth + 1), cols: new Set(c.map(x => Math.round(x.getBoundingClientRect().left))).size, low: [...k.querySelectorAll('button')].some(b => b.offsetHeight < 44), t: k.innerText }; });
    check(`${id} carte : ${CARDS} œufs, 1 trouvé, rien de coupé`, card.n === CARDS && card.got === 1 && !card.wide && !card.cut && card.cols >= 2 && !card.low && !SECRET.test(card.t), `hauteur ${card.h}, ${card.cols} colonnes`);
    await shot('2-carte'); await flat('carte');
    // Essai rapide
    const real = () => JSON.stringify(REAL.map(t => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${t === 'creature_eggs' || t === 'creatures' ? 'owner_id' : 'user_id'} = ?`).get(uid).n)), before = real(), t0 = Date.now();
    const main = '.fyd-box [data-k="main"]', step = async () => { await p.waitForSelector(main, { timeout: 40000 }); if (touch) await p.click(main); else { await p.focus(main); await p.keyboard.press('Enter'); } await pause(300); };
    const fits = async n => { const r = await p.evaluate(() => { const b = document.querySelector('.fyd-box'), m = b.querySelector('[data-k="main"]'), i = [...b.querySelectorAll('img')].filter(x => x.complete && !x.naturalWidth).map(x => x.src);
      return b.scrollWidth > b.clientWidth ? 'déborde' : i.length ? i.join() : /undefined|NaN|mine_go|got_egg/.test(b.innerText) ? b.innerText : m && m.getBoundingClientRect().bottom > innerHeight ? 'action sous l\'écran' : ''; }); check(`${id} ${n} tient à l'écran`, !r, r); };
    await openTrial(p, 'hidden_trial'); await p.waitForSelector(main); await pause(400); await fits('essai : mine'); await shot('3-essai-mine');
    let taps = 0; while (taps < 4 && await p.locator('.fyd-rock').count()) { await step(); taps++; await pause(300); }
    check(`${id} essai : œuf en ${taps} fois au plus 4`, taps >= 1 && !(await p.locator('.fyd-rock').count())); await fits('essai : œuf'); await shot('4-essai-oeuf');
    await step(); await p.waitForSelector('.fyd-busy'); await step(); await p.waitForFunction(() => /silhouette/.test(document.querySelector('.fyd-pic img').src)); await fits('essai : éclos');
    await step(); await p.waitForSelector('.fyd-busy'); await step(); await p.waitForSelector('.fyd-loot'); await pause(400); await fits('essai : butin'); await shot('5-essai-butin');
    check(`${id} essai : moins de 90 s, nom secret, rien de réel`, Date.now() - t0 < 90000 && !SECRET.test(await p.innerText('.fyd-box')) && real() === before, `${Math.round((Date.now() - t0) / 1000)} s`);
    await p.keyboard.press('Escape'); await pause(300);
    // Bestiaire : provenance, puis filtres
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await pause(1200);
    const seg = p.locator('.cr-seg-btn'); if (await seg.count() > 1) { await seg.nth(1).click(); await pause(400); }
    const vis = () => p.locator('.cr-btile:visible').count(), total = await vis();
    await shot('6-bestiaire'); await flat('bestiaire');
    // #262 : recherche visible sans défiler ni déplier, carte des œufs repliée, critères combinés
    const top = await p.evaluate(() => { const y = s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }, q = document.querySelector('.cr-bf-q').getBoundingClientRect(); return { q: y('.cr-bf-q'), nav: y('.cr-origins'), grid: y('.cr-bgrid'), seen: q.bottom <= innerHeight, h: q.height }; });
    check(`${id} recherche au-dessus des provenances, visible tout de suite`, top.q < top.nav && top.nav < top.grid && top.seen && top.h >= 44, JSON.stringify(top));
    const hid = p.locator('.cr-origin').nth(await p.evaluate(() => [...document.querySelectorAll('.cr-origin')].findIndex(b => /Cachés|Hidden|Verborgen|Ocultos/.test(b.textContent))));
    await hid.click(); await pause(250); check(`${id} provenance cachée : ${CARDS} espèces`, await vis() === CARDS, String(await vis()));
    const fold = await p.evaluate(() => { const k = document.querySelector('.cr-hidden-card'), d = k.querySelector('.cr-hd-fold'); return { open: d.open, h: Math.round(k.offsetHeight) }; }); check(`${id} carte repliée`, !fold.open && fold.h < 190, `hauteur ${fold.h}`); await shot('6b-caches');
    await p.locator('.cr-hd-fold > summary').click(); check(`${id} carte dépliée : ${CARDS} œufs`, await p.locator('.cr-hd-fold .cr-fossil-chip:visible').count() === CARDS); await flat('carte dépliée'); await p.locator('.cr-hd-fold > summary').click();
    const word = { fr: 'EPIQUE', en: 'epic', nl: 'episch', es: 'epica' }[lang]; await p.locator('.cr-bf-q').pressSequentially(word); check(`${id} « ${word} » + provenance : 9`, await vis() === 9, String(await vis())); await shot('6c-recherche');
    await p.fill('.cr-bf-q', 'Varkesh'); check(`${id} nom secret : aucun indice`, await vis() === 0 && await p.locator('.cr-bf-reset').isVisible());
    await p.locator('.cr-bf-x').click(); check(`${id} effacer : tout revient, champ actif`, await vis() === CARDS && await p.evaluate(() => document.activeElement.classList.contains('cr-bf-q')));
    await p.fill('.cr-bf-q', 'zz'); await p.locator('.cr-bf-reset').click(); await pause(250); check(`${id} tout afficher : provenance aussi`, await vis() === total);
    await p.locator('.cr-bf-more').click(); await pause(200);
    await p.locator('.cr-bf-row select').nth(1).selectOption('peu-commun'); check(`${id} filtre rareté : ${UNCOMMON} peu communs`, await vis() === UNCOMMON, `${await vis()} / ${total}`);
    await p.locator('.cr-bf-row select').nth(0).selectOption('air'); check(`${id} filtre type : 1`, await vis() === 1); await p.locator('.cr-bfilter').scrollIntoViewIfNeeded(); await shot('7-filtres'); await flat('filtres');
    const low = await p.evaluate(() => [...document.querySelectorAll('.cr-bfilter select, .cr-bfilter input, .cr-bfilter button')].filter(x => x.offsetHeight && x.offsetHeight < 44).length); check(`${id} filtres : cibles de 44 px`, !low);
    await p.fill('.cr-bf-q', 'zzz'); check(`${id} recherche : rien, champ toujours actif`, await vis() === 0 && await p.evaluate(() => document.activeElement.classList.contains('cr-bf-q')));
    await p.locator('.cr-bf-reset').click(); check(`${id} tout afficher`, await vis() === total && total >= 24, String(total));
    await ctx.close();
  };
  const admin = async (w, h) => {
    const { ctx, p } = await page(w, h, 'fr'), id = `admin-${w}`;
    await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#a/bestiary-coverage`); await p.waitForSelector('.cre-cov-type:visible', { timeout: 20000 }); await pause(600);
    const s = await p.evaluate(() => ({ t: document.querySelectorAll('.cre-cov-type').length, c: document.querySelectorAll('.cre-cov-cell').length, st: document.getElementById('cre-cov-state').textContent, wide: document.getElementById('cre-cov-grid').scrollWidth > document.getElementById('cre-cov-grid').clientWidth + 1 }));
    check(`${id} couverture : 9 types, 45 cases`, s.t === 9 && s.c === 45 && !s.wide, s.st); await p.locator('#cre-cov-state').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/225-${id}.png` });
    await p.selectOption('#cre-cov-filter', 'missing'); check(`${id} filtre cases à remplir`, await p.locator('.cre-cov-cell').count() === await p.locator('.cre-cov-cell.is-missing').count());
    check(`${id} barème lu`, await p.inputValue('#cre-hd-c-rare') === '3000' && await p.inputValue('#cre-hd-g-peu-commun') === '200');
    await ctx.close();
  };
  const jobs = (process.env.DIG_E2E_ONLY === 'admin' ? [] : [[320, 568, 'fr'], [390, 844, 'nl'], [320, 568, 'es'], [1280, 900, 'en']]).map(a => run(...a).catch(e => check(`parcours ${a.join('-')}`, false, e.message.split('\n').slice(0, 3).join(' '))));
  if (process.env.DIG_E2E_ADMIN) jobs.push(admin(390, 844).then(() => admin(1280, 900)).catch(e => check('admin', false, e.message.split('\n').slice(0, 3).join(' '))));
  await Promise.all(jobs);
  await browser.close(); db.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(out.join('\n')); process.exitCode = out.some(x => x.startsWith('FAIL')) ? 1 : 0;
})();
