/**
 * Parcours Chromium réel #159 — bouton Épreuves, page, premier niveau appris en jouant, indice, annuler, récompense, niveau suivant, grille reprise après
 * rechargement puis sur un autre appareil, filon du jour, coupure réseau, 5 × 5, panel. Serveur de TEST seulement. 320 FR · 390 NL · PC EN (clavier).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/filons-159.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const Logic = require('../../server/filonLogic'), { LEVELS } = require('../../server/filonData'), UI = require('../../public/js/filons');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], last = {};
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF, { readonly: true }); db.pragma('busy_timeout = 5000');
  { const w = new Database(DBF); w.pragma('busy_timeout = 5000'); w.prepare("INSERT INTO challenge_play_settings (id, data, version) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1").run(JSON.stringify(Object.fromEntries(['filons', 'galleries', 'survival', 'tower'].map(k => [k, { enabled: false }])))); w.close(); }   // #260 : parties libres ici, la règle a son parcours (plays-260)
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang, state) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block', storageState: state });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.setDefaultNavigationTimeout(20000); p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /challenges/.test(r.url()) && r.status() !== 409) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const home = async p => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForSelector('#btn-challenges:visible'); };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `f159_${lang}${RUN}`, { ctx, p, touch } = await page(w, h, lang), M = '#filons-modal';
    last[lang] = p; const shot = n => p.screenshot({ path: `${SHOTS}/159-${id}-${n}.png` });
    const fits = async (n, box = '.wc-box', oneScreen = false) => { const r = await p.evaluate(([b, one]) => {
      const x = [...document.querySelectorAll(b)].pop(), bad = [...x.querySelectorAll('button, .fil-sum, .fil-row-t b')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.classList.contains('fil-cell')).map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 43.5).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src), last = x.querySelector('.fil-acts, .fil-win');
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/.test(x.innerText) ? x.innerText : one && last && last.getBoundingClientRect().bottom > innerHeight ? `sous l'écran ${Math.round(last.getBoundingClientRect().bottom)}` : ''; }, [box, oneScreen]); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async (s, times = 1) => { const l = p.locator(s).first(); await l.waitFor(); if (touch) for (let i = 0; i < times; i++) await l.tap(); else { await l.focus(); for (let i = 0; i < times; i++) await p.keyboard.press('Enter'); } };
    const cell = i => `${M} .fil-cell >> nth=${i}`;
    /** Pose la solution en touchant les cristaux ; `keep` : dernières cases laissées. */
    const fill = async (grid, keep = 0) => { const sol = Logic.count(grid).solution, given = new Set(grid.givens.map(x => x[0])), todo = sol.map((v, i) => [i, v]).filter(([i, v]) => v && !given.has(i)); for (const [i, v] of keep ? todo.slice(0, -keep) : todo) await press(cell(i), v); return todo; };
    /** Tous les totaux bons, un lien ou plus manqué : le conseil apparaît sous la grille, qui ne bouge pas ; puis tout est remis à zéro. */
    const nearly = async (grid, n) => {
      const real = Logic.count(grid).solution.join(''), given = new Set(grid.givens.map(x => x[0])), all = [], cost = l => l.length * 2 - (w === 320 && grid.links[l[0]][2] === 'same' ? 1 : 0); let best = null;   // 320 : le lien « = » du retour du propriétaire
      if (grid.size === 3) for (let k = 0; k < 3 ** 9; k++) all.push([...k.toString(3).padStart(9, '0')].map(Number)); else all.push(Logic.count({ ...grid, links: [] }, 1).solution);
      for (const x of all) { const st = UI.check(grid, x.map(String)), l = UI.linksLeft(grid, st); if (l.length && x.join('') !== real && grid.givens.every(([i, v]) => x[i] === v) && (!best || cost(l) < cost(best.l))) best = { x, l }; }
      const todo = best.x.map((v, i) => [i, v]).filter(([i, v]) => v && !given.has(i)), top = () => p.evaluate(m => Math.round(document.querySelector(`${m} .fil-board`).getBoundingClientRect().top), M);
      for (const [i, v] of todo.slice(0, -1)) await press(cell(i), v); await pause(100); const before = await top(), quiet = await p.locator(`${M} .fil-left`).innerText(); const [li, lv] = todo[todo.length - 1]; await press(cell(li), lv); await pause(700);
      const text = await p.locator(`${M} .fil-left`).innerText(), marks = await p.locator(`${M} .fil-board .fil-link.is-left`).allInnerTexts(), greens = await p.locator(`${M} .fil-sum.is-ok`).count();
      check(`${id} conseil lien niveau ${n}`, !quiet && greens === grid.size * 2 && text.length > 30 && marks.length === best.l.length && marks.every(t => t.endsWith('!')) && await p.locator(`${M} .fil-win`).count() === 0, `${marks} ${text}`);
      const mid = await p.evaluate(m => { const c = s => { const b = document.querySelector(`${m} ${s}`).getBoundingClientRect(); return Math.round(b.left + b.width / 2); }; return Math.abs(c('.fil-left') - c('.fil-acts')); }, M); check(`${id} conseil centré niveau ${n}`, mid <= 1, mid);
      check(`${id} grille immobile niveau ${n}`, before === await top(), `${before} → ${await top()}`); await fits(`conseil niveau ${n}`, '.wc-box', true); await shot(`5b-conseil${n}`);
      await press(`${M} [data-k="restart"]`); check(`${id} conseil retiré niveau ${n}`, !(await p.locator(`${M} .fil-left`).innerText()) && await p.locator(`${M} .is-left`).count() === 0);
    };
    const stock = () => Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid).map(r => [r.item, r.qty]));
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id; await home(p); await pause(900); await shot('1-dig');
    const lay = await p.evaluate(() => { const b = document.getElementById('btn-challenges').getBoundingClientRect(), nav = document.querySelector('.nav-btn').getBoundingClientRect(), hit = [...document.querySelectorAll('#block, .mine-sum, #btn-minelog, #btn-pvp, #egg-goal, #pick-charges')].filter(e => e.offsetHeight && (r => r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1)(e.getBoundingClientRect())).map(e => e.id || e.className); return { h: b.height, bottom: Math.round(b.bottom), nav: Math.round(nav.top), hit, wide: document.documentElement.scrollWidth > innerWidth }; });
    check(`${id} bouton Épreuves visible, sans rien masquer`, lay.h >= 44 && (w > 800 || lay.bottom <= lay.nav) && !lay.hit.length && !lay.wide, JSON.stringify(lay));
    const depth = await p.evaluate(() => JSON.stringify([GameState.depth, GameState.coinsCents, document.getElementById('block-name').textContent]));
    await press('#btn-challenges'); await p.waitForSelector('#challenges-modal .ch-card'); await pause(400); await fits('page Épreuves'); await shot('2-epreuves');
    await press('.ch-card'); await p.waitForSelector(`${M} .fil-levels`); await pause(400); await fits('niveaux'); await shot('3-niveaux'); check(`${id} un seul niveau ouvert, filon du jour`, await p.locator(`${M} .fil-row:not(:disabled)`).count() === 1 && await p.locator(`${M} .fil-day`).count() === 1);
    // Niveau 1 : aide par l'exemple, indice, annuler, réussite
    await press(`${M} .fil-row.is-open`); await p.waitForSelector(`${M} .fil-board`); await pause(400); await fits('niveau 1', '.wc-box', true); await shot('4-niveau1'); const c1 = await p.innerText(`${M} .fil-note`);
    await press(cell(0)); const c2 = await p.innerText(`${M} .fil-note`); check(`${id} l'aide suit le jeu`, c1 && c2 && c1 !== c2, c2); await press(`${M} [data-k="undo"]`); check(`${id} annuler`, await p.locator(`${M} .fil-cell.is-off`).count() === 9);
    await press(`${M} [data-k="hint"]`); await p.waitForSelector(`${M} .fil-cell.is-hint`); await fits('indice', '.wc-box', true); await shot('5-indice'); await nearly(LEVELS[0].grid, 1);
    await fill(LEVELS[0].grid); await p.waitForSelector(`${M} .fil-win`); await pause(900); await fits('réussite', '.wc-box', true); await shot('6-reussite'); check(`${id} récompense versée une fois`, JSON.stringify(stock()) === '{"bois":2,"pierre":5}', JSON.stringify(stock()));
    // Niveau 2 : commencé, rechargé, repris sur un autre appareil
    await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .fil-cell.is-given`); const todo = await fill(LEVELS[1].grid, 1); await pause(1200); const seen = () => p.evaluate(m => [...document.querySelectorAll(`${m} .fil-cell > b`)].map(e => e.textContent || '.').join(''), M), was = await seen(); await shot('7-niveau2');
    await home(p); await press('#btn-challenges'); await press('.ch-card'); await press(`${M} .fil-row.is-open`); await p.waitForSelector(`${M} .fil-board`); check(`${id} grille reprise après rechargement`, await seen() === was, was);
    const two = await page(390, 844, lang, await ctx.storageState()); await home(two.p); await two.p.evaluate(() => DigChallenges.play('filons')); await two.p.tap(`${M} .fil-row.is-open`); await two.p.waitForSelector(`${M} .fil-board`);
    await Promise.all([two.p.waitForResponse(r => /filons\/save/.test(r.url()) && r.ok()), two.p.tap(cell(todo[0][0]))]); await press(cell(todo[1][0])); await pause(1300); const b = await two.p.evaluate(m => [...document.querySelectorAll(`${m} .fil-cell > b`)].map(e => e.textContent || '.').join(''), M);
    check(`${id} autre appareil : la grille la plus récente est reprise et annoncée`, await seen() === b && (await p.innerText(`${M} .fil-note`)).length > 20, await p.innerText(`${M} .fil-note`)); await two.ctx.close();
    // La première page a perdu la main (une seule partie active) : rechargée, comme le fait le joueur
    await home(p); await press('#btn-challenges'); await press('.ch-card'); await press(`${M} .fil-row.is-open`); await p.waitForSelector(`${M} .fil-board`);
    await press(`${M} [data-k="restart"]`); await fill(LEVELS[1].grid); await p.waitForSelector(`${M} .fil-win`);
    // Niveaux 3 à 6 ; coupure réseau à la fin du quatrième
    for (let i = 2; i < 6; i++) {
      await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .fil-board.is-${LEVELS[i].grid.size}:not(.is-won)`); await pause(300); if (i !== 3) { await fits(`niveau ${i + 1}`, '.wc-box', true); await shot(`8-niveau${i + 1}`); }
      if (i === 2 || i === 5) await nearly(LEVELS[i].grid, i + 1);
      if (i === 3) { await fill(LEVELS[i].grid, 1); await pause(1000); await ctx.setOffline(true); const last = Logic.count(LEVELS[i].grid).solution.map((v, k) => [k, v]).filter(([k, v]) => v && !LEVELS[i].grid.givens.some(g => g[0] === k)).pop(); await press(cell(last[0]), last[1]); await pause(900); check(`${id} hors ligne : aucune fausse réussite`, await p.locator(`${M} .fil-win`).count() === 0 && (await p.innerText(`${M} .fil-note`)).length > 10, await p.innerText(`${M} .fil-note`)); await ctx.setOffline(false); await press(`${M} [data-k="undo"]`); await press(cell(last[0])); }
      else await fill(LEVELS[i].grid);
      await p.waitForSelector(`${M} .fil-win`);
    }
    await pause(900); await fits('fin du parcours', '.wc-box', true); await shot('9-fin'); const s6 = stock(); check(`${id} parcours : barème exact`, s6.herbes === 14 && s6.pierre === 15 && s6.baies === 2 && s6.bois === 33, JSON.stringify(s6));
    // Retour, filon du jour, rejouer sans gain
    await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .fil-day`); const daily = JSON.parse(db.prepare('SELECT grid g FROM filon_daily ORDER BY day DESC LIMIT 1').get().g);
    await press(`${M} .fil-day button`); await p.waitForSelector(`${M} .fil-board`); await fits('filon du jour', '.wc-box', true); await fill(daily); await p.waitForSelector(`${M} .fil-win`); await pause(700); await shot('10-jour'); const s7 = stock(); check(`${id} filon du jour payé`, s7.bois === s6.bois + 2 && s7.herbes === 15, JSON.stringify(s7));
    await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .fil-levels`); await pause(300); await fits('niveaux résolus'); await shot('11-resolus'); await press(`${M} .fil-row`); await p.waitForSelector(`${M} .fil-board`); await fill(LEVELS[0].grid); await p.waitForSelector(`${M} .fil-win`); check(`${id} rejouer ne rapporte rien`, JSON.stringify(stock()) === JSON.stringify(s7));
    // Retour du téléphone : grille → niveaux → Épreuves → Dig, mine intacte
    await p.goBack(); await p.waitForSelector(`${M} .fil-levels`); await p.goBack(); await p.waitForSelector('#challenges-modal .ch-card'); const st = await p.innerText('.ch-card small'); check(`${id} résumé à jour`, /6 \/ 6/.test(st), st); await p.goBack(); await pause(500);
    check(`${id} retour à Dig, mine inchangée`, await p.locator('.wc-modal').count() === 0 && depth === await p.evaluate(() => JSON.stringify([GameState.depth, GameState.coinsCents, document.getElementById('block-name').textContent])));
    await ctx.close();
  };
  const admin = async w => {
    const { ctx, p } = await page(w, 900, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#fil-rows tr', { state: 'visible' });
    check(`admin-${w} six niveaux et le filon du jour`, await p.locator('#fil-rows tr').count() === 7); await p.click('#fil-card summary:has-text("Solutions")'); await p.screenshot({ path: `${SHOTS}/159-admin-${w}.png`, fullPage: true });
    const put = async v => { await p.fill('#fil-rows tr:last-child [data-k="pierre"]', v); await Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /filons/.test(r.url())), p.click('#fil-save')]); await pause(200); return p.innerText('#fil-msg'); };
    const m = await put('1'); await put('0'); check(`admin-${w} enregistrement`, /enregistré/.test(m), m); await ctx.close();
  };
  // Comptes indépendants : les trois écrans en même temps, puis le panel (il change brièvement le barème du jour)
  await Promise.all([[320, 640, 'fr'], [390, 844, 'nl'], [1280, 800, 'en']].map(a => run(...a).catch(async e => { check(`${a[0]}-${a[2]} parcours`, false, e.message.replace(/\s+/g, ' ').slice(0, 900)); if (last[a[2]]) await last[a[2]].screenshot({ path: `${SHOTS}/159-echec-${a[2]}.png` }).catch(() => {}); })));
  await admin(1280).catch(e => check('admin', false, e.message.split('\n')[0]));
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
