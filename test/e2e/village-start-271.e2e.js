/**
 * Parcours réel #271 — compte neuf : terrain trop cher (raison, retour à la mine), terrain acheté, maison trop chère, maison construite. 320, 390,
 * tablette et PC en parallèle ; le français est joué en entier, les cinq langues sont mesurées à 320. Serveur de TEST seulement, base neuve,
 * décisions appliquées (sans NODE_ENV=test). Pièces et matériaux posés dans la base de test : le temps de minage est mesuré par la simulation.
 *   RATE_LIMIT=off DB_FILE=test-271.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-start-271.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`, EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000, results = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (tag, w, h, touch) => {
    const user = `t271${tag}${RUN}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (location.protocol === 'about:') return; if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(`${tag} ${e.message}`));
    const home = async () => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }' }); };
    const village = async () => { await home(); await p.waitForFunction(() => DigVillage.isAllowed()); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-acq, .vil-sheet'); await p.waitForLoadState('networkidle').catch(() => {}); await pause(400); };
    const shot = n => p.screenshot({ path: `${SHOTS}/${n}-${tag}.png` });
    await home(); await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'motdepasse271' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id; await village();
    /** Pièces et stock de la base de test, page fermée pour qu'aucune sauvegarde ne passe par-dessus. */
    const set = async (coins, mats) => {
      await p.goto('about:blank'); await pause(500); const row = db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid), d = row ? JSON.parse(row.data) : null; if (!d) throw new Error('aucune sauvegarde');
      db.prepare('UPDATE user_saves SET data = ?, version = version + 1 WHERE user_id = ?').run(JSON.stringify({ ...d, coins, coinsCents: coins * 100, coinSub: 0, walletV: 2 }), uid); db.prepare('DELETE FROM inventory_stock WHERE user_id = ?').run(uid);
      for (const [k, q] of Object.entries(mats)) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
      await village();
    };
    const have = () => [JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents / 100, Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]))];
    const lines = root => p.evaluate(s => [...document.querySelectorAll(`${s} .vil-line-qty`)].map(x => x.textContent.replace(/\s/g, '')).join(), root);
    /** Bouton principal entièrement à l'écran, rien de coupé, aucun débordement. */
    const fits = async (name, root) => { const r = await p.evaluate(s => {
      const box = document.querySelector(s), b = box.querySelector('.vil-btn-primary').getBoundingClientRect(), low = Math.min(innerHeight, ...[...document.querySelectorAll('.vil-dock-acq, .bottom-nav, #bottom-nav')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().top));
      if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) return 'déborde'; if (b.bottom > low + 1) return `achat caché ${Math.round(b.bottom)}/${Math.round(low)}`;
      const cut = [...box.querySelectorAll('button, p, .vil-line-name')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent); return cut.length ? `coupé : ${cut.join()}` : /undefined|NaN|\{\w+\}/.test(box.innerText) ? 'texte brut' : true;
    }, root); check(`${tag} ${name} : tient à l'écran`, r === true, r === true ? '' : r); };
    const off = root => p.evaluate(s => { const b = document.querySelector(`${s} .vil-btn-primary`); return b.disabled && /continue à miner/.test(document.getElementById(b.getAttribute('aria-describedby'))?.textContent || ''); }, root);
    const mine = async root => { await p.click(`${root} .vil-start-mine`); await pause(200); return p.evaluate(() => !document.getElementById('view-dig').classList.contains('hidden')); };

    await set(900, { pierre: 7, gres: 5, charbon: 1 });
    check(`${tag} terrain : coûts exacts`, await lines('.vil-acq') === '900/1200,7/10,5/6,1/2', await lines('.vil-acq')); check(`${tag} terrain : bouton éteint et raison`, await off('.vil-acq')); await fits('terrain insuffisant', '.vil-acq'); await shot('1-terrain-manque');
    if (tag === '320') for (const l of ['en', 'nl', 'es', 'it', 'fr']) { await p.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(); await fits(`terrain ${l}`, '.vil-acq'); await shot(`1-terrain-${l}`); }
    check(`${tag} terrain : retour à la mine`, await mine('.vil-acq'));
    await set(1200, { pierre: 10, gres: 6, charbon: 2 }); await shot('2-terrain-pret'); await p.click('.vil-acq .vil-btn-primary'); await p.click('.vil-confirm .vil-btn-primary'); await p.waitForSelector('.vil-sheet .vil-start-row'); await pause(500);
    check(`${tag} terrain payé : débit exact`, JSON.stringify(have()) === '[0,{}]', JSON.stringify(have())); check(`${tag} maison : coûts exacts`, await lines('.vil-sheet') === '0/2000,0/15,0/8,0/4', await lines('.vil-sheet')); check(`${tag} maison : bouton éteint et raison`, await off('.vil-sheet')); await fits('maison insuffisante', '.vil-sheet'); await shot('3-maison-manque');
    if (tag === '320') for (const l of ['en', 'nl', 'es', 'it', 'fr']) { await p.evaluate(x => localStorage.setItem('dig_lang', x), l); await village(); await fits(`maison ${l}`, '.vil-sheet'); }
    check(`${tag} maison : retour à la mine`, await mine('.vil-sheet'));
    await set(2000, { pierre: 15, gres: 8, granite: 4 }); await shot('4-maison-prete'); await p.click('.vil-sheet .vil-btn-primary'); await pause(400); await shot('5-placement'); await p.click('.vil-place-go .vil-btn-primary'); await p.waitForSelector('.vil-dock'); await pause(700); await shot('6-village');
    check(`${tag} maison bâtie : débit exact`, JSON.stringify(have()) === '[0,{}]' && db.prepare("SELECT COUNT(*) n FROM village_buildings WHERE user_id = ? AND type = 'maison' AND level = 1").get(uid).n === 1, JSON.stringify(have()));
    await village(); check(`${tag} rechargement : village conservé`, await p.locator('.vil-dock').count() === 1); await ctx.close();
  };
  const sizes = [['320', 320, 640, true], ['390', 390, 844, true], ['tablette', 820, 1180, true], ['pc', 1280, 900, false]];
  await Promise.all(sizes.map(s => run(...s).catch(e => check(`parcours ${s[0]}`, false, e.message.split('\n').slice(0, 3).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
