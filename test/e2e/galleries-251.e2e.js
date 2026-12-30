/**
 * Parcours Chromium réel #251 — Les Galeries oubliées : essai isolé (Paramètres → Bêta), page Épreuves, premier niveau appris en jouant, refus expliqués, sortie
 * atteinte trop tôt, indice, annuler, récompense, niveau suivant, chemin repris après rechargement et sur un autre appareil, coupure réseau, 4 × 4 et 5 × 5,
 * galerie du jour, salle enfouie, retour, panel. Serveur de TEST seulement. 320 FR · 390 NL (tactile) · PC EN (clavier). Mise en route : filons-159.e2e.js.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const Logic = require('../../server/galleryLogic'), { LEVELS } = require('../../server/galleryData');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], last = {};
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms)), way = g => Logic.count(g).solution;

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare("INSERT INTO challenge_play_settings (id, data, version) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1").run(JSON.stringify(Object.fromEntries(['filons', 'galleries', 'survival', 'tower'].map(k => [k, { enabled: false }]))));   // #260 : parties libres ici, la règle a son parcours (plays-260)
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang, state) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block', storageState: state });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.setDefaultNavigationTimeout(20000); p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /galleries|challenges|rooms/.test(r.url()) && r.status() !== 409) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const home = async p => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForSelector('#btn-challenges:visible'); };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `g251_${lang}${RUN}`, { ctx, p, touch } = await page(w, h, lang), M = '#galleries-modal', T = '#galleries-trial-modal';
    last[lang] = p; const shot = n => p.screenshot({ path: `${SHOTS}/251-${id}-${n}.png` });
    /** Rien ne déborde, n'est coupé, trop petit ou sous l'écran ; `one` : la partie entière tient sans défiler. */
    const fits = async (n, one = false) => { const r = await p.evaluate(o => {
      const x = [...document.querySelectorAll('.wc-box')].pop(), bad = [...x.querySelectorAll('button, .gal-stat, .fil-row-t b, .fil-note')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('fil-cell')).map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 43.5).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src), end = x.querySelector('.fil-acts, .fil-win');
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/.test(x.innerText) ? x.innerText : o && end && end.getBoundingClientRect().bottom > innerHeight ? `sous l'écran ${Math.round(end.getBoundingClientRect().bottom)}` : ''; }, one); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.tap(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const cell = (i, m = M) => `${m} .gal-cell >> nth=${i}`, note = (m = M) => p.locator(`${m} .fil-note`).innerText();
    /** Avance case par case : doigt sur téléphone, flèches sur PC. */
    const walk = async (g, cells, from, m = M) => { let at = from; for (const x of cells) { if (touch) await p.locator(cell(x, m)).tap(); else { await p.locator(cell(at, m)).focus(); await p.keyboard.press({ 1: 'ArrowRight', [-1]: 'ArrowLeft', [g.size]: 'ArrowDown', [-g.size]: 'ArrowUp' }[x - at]); } at = x; } };
    const seen = (q = p) => q.evaluate(m => [...document.querySelectorAll(`${m} .gal-cell`)].flatMap((e, i) => (e.classList.contains('is-path') ? [i] : [])).join(), M);
    const top = () => p.evaluate(() => Math.round(document.querySelector('.gal-board').getBoundingClientRect().top));
    const solve = async (g, m = M) => { const s = way(g); await walk(g, s.slice(1), s[0], m); await p.waitForSelector(`${m} .fil-win`); };
    const stock = () => Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid).map(r => [r.item, r.qty]));
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id; await home(p); await pause(900);
    const mine = () => p.evaluate(() => JSON.stringify([GameState.depth, GameState.coinsCents, document.getElementById('block-name').textContent])), depth = await mine();

    // Essai isolé, chronométré : deux grilles, un indice, rien de réel
    await p.evaluate(() => { DigGalleries.openTrial(); }); const t0 = Date.now(); await p.waitForSelector(`${T} .fil-levels`); await pause(400); await fits('essai, liste'); await shot('0-essai'); check(`${id} essai : phrase « gratuit » affichée`, /gratuit|free|gratis/i.test(await p.innerText(T)));
    await press(`${T} .fil-row.is-open`); await p.waitForSelector(`${T} .gal-board`); await press(`${T} [data-k="hint"]`); await p.waitForSelector(`${T} .gal-cell.is-no`); await solve(LEVELS[0].grid, T); await pause(700); await fits('essai, réussite', true); await shot('0b-essai-reussi');
    await press(`${T} [data-k="win"]`); await p.waitForSelector(`${T} .gal-board:not(.is-won)`); await solve(LEVELS[1].grid, T); check(`${id} essai : rien de réel`, JSON.stringify(stock()) === '{}' && !db.prepare('SELECT 1 FROM gallery_solves WHERE user_id = ? UNION SELECT 1 FROM gallery_drafts WHERE user_id = ?').get(uid, uid), `${Math.round((Date.now() - t0) / 1000)} s`);
    await press(`${T} [data-k="win"]`); await press(`${T} [data-k="reset"]`); await p.waitForFunction(m => document.querySelectorAll(`${m} .fil-row.is-done`).length === 0, T); await press(`${T} .wc-close`); await pause(500);

    // Page Épreuves, premier niveau
    await press('#btn-challenges'); await p.waitForSelector('#challenges-modal .ch-card'); await pause(400); await fits('page Épreuves'); check(`${id} point « nouveau » possible`, await p.locator('[data-disc-node="ch:galleries"]').count() === 1); await p.locator('.ch-card >> nth=1').scrollIntoViewIfNeeded(); await shot('1-epreuves');
    await press('.ch-card >> nth=1'); await p.waitForSelector(`${M} .fil-levels`); await pause(400); await fits('niveaux'); await shot('2-niveaux'); check(`${id} un seul niveau ouvert, galerie du jour`, await p.locator(`${M} .fil-row:not(:disabled)`).count() === 1 && await p.locator(`${M} .fil-day`).count() === 1);
    await press(`${M} .fil-row.is-open`); await p.waitForSelector(`${M} .gal-board`); await pause(400); await fits('niveau 1', true); await shot('3-niveau1');
    const g1 = LEVELS[0].grid, c1 = await note(), y = await top(); await walk(g1, [4], 5); const c2 = await note(); check(`${id} l'aide suit le jeu`, c1 && c2 && c1 !== c2, c2);
    await walk(g1, [3], 4); await pause(300); const early = await note(); check(`${id} sortie trop tôt : motif affiché, pas de victoire`, /2/.test(early) && await p.locator(`${M} .is-warn`).count() === 1 && await p.locator(`${M} .fil-win`).count() === 0, early); await fits('sortie trop tôt', true); await shot('4-trop-tot');
    await press(`${M} [data-k="undo"]`); await press(`${M} [data-k="undo"]`); check(`${id} annuler, pas à pas`, await seen() === '5'); await p.locator(cell(1)).click({ force: true }); const rock = await note(); await p.locator(cell(3)).click({ force: true }); const far = await note(); check(`${id} refus expliqués, rien ne bouge`, rock !== far && await seen() === '5', `${rock} / ${far}`);
    await press(`${M} [data-k="hint"]`); await p.waitForSelector(`${M} .gal-cell.is-no`); await fits('indice', true); await shot('5-indice'); await walk(g1, [2], 5); await press(`${M} [data-k="hint"]`); await p.waitForSelector(`${M} .gal-cell.is-hint`); await press(`${M} .gal-cell.is-hint`); check(`${id} indice : retour à la dernière bonne case`, await seen() === '5'); check(`${id} grille immobile`, y === await top(), `${y} → ${await top()}`);
    await solve(g1); await pause(900); await fits('réussite', true); await shot('6-reussite'); check(`${id} récompense versée une fois`, JSON.stringify(stock()) === '{"bois":2,"pierre":5}', JSON.stringify(stock()));

    // Niveau 2 : commencé, rechargé, repris sur un autre appareil
    await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .gal-board:not(.is-won)`); const g2 = LEVELS[1].grid, s2 = way(g2); await walk(g2, s2.slice(1, 3), s2[0]); await pause(1200); const was = await seen();
    const enter = async q => { await q.evaluate(() => DigChallenges.play('galleries')); await q.waitForSelector(`${M} .fil-row.is-open`); await q.locator(`${M} .fil-row.is-open`).first().click(); await q.waitForSelector(`${M} .gal-board`); };
    await home(p); await enter(p); check(`${id} chemin repris après rechargement`, await seen() === was, was);
    const two = await page(390, 844, lang, await ctx.storageState()); await home(two.p); await enter(two.p);
    await Promise.all([two.p.waitForResponse(r => /galleries\/save/.test(r.url()) && r.ok()), two.p.tap(cell(s2[3]))]); await press(`${M} [data-k="undo"]`); await pause(1300);
    check(`${id} autre appareil : le chemin le plus récent est repris et annoncé`, await seen() === await seen(two.p) && (await note()).length > 20, await note()); await two.ctx.close();
    await home(p); await enter(p); await press(`${M} [data-k="restart"]`); check(`${id} recommencer`, await seen() === String(s2[0])); await solve(g2);

    // Niveaux 3 à 6 ; réseau coupé au dernier pas du quatrième
    for (let i = 2; i < 6; i++) {
      const g = LEVELS[i].grid, s = way(g); await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .gal-board.is-${g.size}:not(.is-won)`); await pause(300); await fits(`niveau ${i + 1}`, true); await shot(`7-niveau${i + 1}`);
      if (i === 5) { await walk(g, s.slice(1, 11), s[0]); await pause(300); await fits('niveau 6 en cours', true); await shot('8-en-cours'); await press(`${M} [data-k="restart"]`); }
      if (i === 3) { const n = s.length; await walk(g, s.slice(1, -1), s[0]); await pause(1000); await ctx.setOffline(true); await walk(g, s.slice(-1), s[n - 2]); await pause(900); check(`${id} hors ligne : aucune fausse réussite`, await p.locator(`${M} .fil-win`).count() === 0 && (await note()).length > 10, await note()); await ctx.setOffline(false); await press(`${M} [data-k="undo"]`); await walk(g, s.slice(-1), s[n - 2]); await p.waitForSelector(`${M} .fil-win`); }
      else await solve(g);
    }
    await pause(900); await fits('fin du parcours', true); await shot('9-fin'); const s6 = stock(); check(`${id} parcours : barème exact`, JSON.stringify(s6) === '{"bois":33,"charbon":8,"herbes":5,"pierre":15,"roseau":3}', JSON.stringify(s6));

    // Galerie du jour, rejeu sans gain
    await press(`${M} [data-k="win"]`); const daily = JSON.parse(db.prepare('SELECT grid g FROM gallery_daily ORDER BY day DESC LIMIT 1').get().g);
    await press(`${M} .fil-day button`); await p.waitForSelector(`${M} .gal-board`); await fits('galerie du jour', true); await solve(daily); await pause(600); await shot('10-jour'); const s7 = stock(); check(`${id} galerie du jour payée`, s7.bois === 35 && s7.herbes === 6, JSON.stringify(s7));
    await press(`${M} [data-k="win"]`); await p.waitForSelector(`${M} .fil-levels`); await pause(300); await fits('niveaux résolus'); await shot('11-resolus'); await press(`${M} .fil-row`); await p.waitForSelector(`${M} .gal-board`); await solve(g1); check(`${id} rejouer ne rapporte rien`, JSON.stringify(stock()) === JSON.stringify(s7)); await press(`${M} .wc-close`); await pause(500);

    // Salle enfouie déjà dégagée : même épreuve, même progression ; puis retour à la mine
    db.prepare("INSERT INTO buried_doors (id, user_id, room, source, depth, block, waited, need, hits, found_ms, opened_ms) VALUES (?, ?, 'beacons', 'intro', 12, 12, 12, 6, 6, ?, ?)").run(`e2e-${user}`, uid, Date.now(), Date.now());
    await press('#btn-challenges'); await p.waitForSelector('.rm-tile'); await pause(400); await fits('salle découverte'); await shot('12-salle'); await press('.rm-tile'); await p.waitForSelector(`${M} .fil-row.is-done`); check(`${id} salle : même progression`, await p.locator(`${M} .fil-row.is-done`).count() === 6);
    await press(`${M} .fil-row`); await p.waitForSelector(`${M} .gal-board`); await p.goBack(); await p.waitForSelector(`${M} .fil-levels`); await p.goBack(); await p.waitForSelector('#challenges-modal .ch-card'); const st = await p.innerText('.ch-card >> nth=1'); check(`${id} résumé à jour`, /6 \/ 6/.test(st), st.replace(/\s+/g, ' ')); await p.goBack(); await pause(500);
    check(`${id} retour à Dig, mine inchangée`, await p.locator('.wc-modal').count() === 0 && depth === await mine());
    // L'entrée de l'essai est dans Paramètres → Bêta, nulle part ailleurs
    await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<div id="beta-trials"></div>'; d.id = 'e2e-beta'; document.body.appendChild(d); DigBeta.bindSettings(d, true); }).catch(e => check(`${id} entrée de l'essai`, false, e.message)); check(`${id} bouton d'essai dans l'espace Bêta`, await p.locator('#e2e-beta #btn-trial-galleries').count() === 1);
    await ctx.close();
  };
  const admin = async w => {
    const { ctx, p } = await page(w, 900, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#gal-rows tr', { state: 'visible' });
    check('panel : six niveaux et la galerie du jour, filons intacts', await p.locator('#gal-rows tr').count() === 7 && await p.locator('#fil-rows tr').count() === 7); await p.click('#gal-card summary:has-text("Solutions")'); await p.locator('#gal-card').screenshot({ path: `${SHOTS}/251-admin.png` });
    for (const [k, api] of [['gal', 'galleries'], ['fil', 'filons']]) { const put = async v => { await p.fill(`#${k}-rows tr:last-child [data-k="pierre"]`, v); await Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes(api)), p.click(`#${k}-save`)]); await pause(200); return p.innerText(`#${k}-msg`); }; const m = await put('1'); await put('0'); check(`panel : enregistrement ${api}`, /enregistré/.test(m), m); }
    await ctx.close();
  };
  await Promise.all([[320, 640, 'fr'], [390, 844, 'nl'], [1280, 800, 'en']].map(a => run(...a).catch(async e => { check(`${a[0]}-${a[2]} parcours`, false, e.message.replace(/\s+/g, ' ').slice(0, 700)); if (last[a[2]]) await last[a[2]].screenshot({ path: `${SHOTS}/251-echec-${a[2]}.png` }).catch(() => {}); })));
  await admin(1280).catch(e => check('panel', false, e.message.split('\n')[0]));
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
