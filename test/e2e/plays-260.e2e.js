/**
 * Parcours Chromium réel #260 — parties du jour des Épreuves : essai isolé chronométré (gratuit, 1, 2, 4, solde trop court, minuit), puis vraies parties
 * (gratuite, confirmation annulée, double appui, reprise après rechargement, manque de gemmes, grille reprise sans frais, Survie, salle enfouie, limite du jour), panel.
 * Serveur de TEST seulement. 320 FR · 390 NL (tactile) · PC EN (souris). Même mise en route que tower-246.e2e.js.
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3')), Logic = require('../../server/filonLogic');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, PARTS = (process.env.DIG_E2E_PARTS || 'essai,tour,filons,survie,salle').split(','), out = [], errors = [], pages = {};
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang, part = '') => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); pages[w + part] = p; p.on('pageerror', e => errors.push(`${w} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && r.status() !== 409 && /challenges|quick-trial/.test(r.url()) && !/admin/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang, part) => {
    const id = `${w}-${lang}`, user = `e260_${lang}_${part}${RUN}`, { ctx, p, touch } = await page(w, h, lang, part), t00 = Date.now(), shot = n => p.screenshot({ path: `${SHOTS}/260-${id}-${n}.png` });
    const fits = async n => { const r = await p.evaluate(() => {
      const x = [...document.querySelectorAll('.wc-box')].pop(), bad = [...x.querySelectorAll('button, b, small, .pl-chip')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.className);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/i.test(x.innerText) ? x.innerText : ''; }); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const seen = async (n, s) => check(`${id} ${n} visible sans défiler`, await p.locator(s).last().evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
    const press = async s => { const l = p.locator(`${s}:not([disabled])`).first(); await l.waitFor(); if (touch) await l.tap(); else await l.click(); };
    const text = s => p.locator(s).last().innerText();
    await p.goto(BASE); await p.waitForFunction(() => typeof DigNews !== 'undefined');
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, prices = k => db.prepare('SELECT price FROM challenge_plays WHERE user_id = ? AND discipline = ? ORDER BY id').all(uid, k).map(r => r.price).join();
    const real = () => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid)?.data ?? '{}').gems ?? 0;
    const load = async () => { await pause(600); await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForSelector('#btn-challenges:not([hidden])'); await pause(500); await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => m.id === 'discovery-modal' && m.classList.add('hidden'))); };
    const give = async n => { await p.evaluate(async g => { GameState.gems = g; Save.save(); await _syncToCloud(); }, n); await pause(300); check(`${id} solde préparé`, real() === n, real()); };
    const uuid = crypto.randomUUID(), egg = crypto.randomUUID(), serial = 600_000 + uid;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, serial, uid, uid, uuid);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0)").run(uuid, egg, serial, uid, uid, JSON.stringify({ hp: 90, atk: 12, def: 12, shield: 10, speed: 14 }));
    db.prepare("INSERT INTO buried_doors (id, user_id, room, source, depth, block, waited, need, found_ms, seen_ms, hits, opened_ms) VALUES (?, ?, 'veins', 'roll', 40, 40, 20, 6, ?, ?, 6, ?)").run(`e260-${user}`, uid, Date.now() - 9000, Date.now() - 8000, Date.now() - 7000);
    await load(); await give(3);
    const E = async () => { await p.evaluate(() => switchView('dig')); await press('#btn-challenges'); await p.waitForSelector('.ch-card'); await pause(400); }, F = '#filons-modal';
    const back = async () => { if (!(await p.waitForSelector('.ch-card', { timeout: 1500 }).catch(() => null))) await E(); await pause(200); };

    if (part === 'essai') {   // Essai isolé (Paramètres → Bêta), chronométré
    const T = '#plays-trial-modal'; await p.evaluate(() => switchView('settings')); await openTrial(p, 'plays_trial'); const t0 = Date.now(); await p.waitForSelector(`${T} .wc-go`); await pause(300); await fits('essai'); await shot('01-essai');
    await press(`${T} .wc-go`); await press(`${T} [data-k="quit"]`); await p.waitForSelector(`${T} .wc-go`);
    for (let i = 1; i <= 3; i++) { await press(`${T} .wc-go`); await p.waitForSelector(`${T} .pl-ask`); await pause(250); if (i === 1) { await fits('essai, confirmation'); await seen('essai, « Jouer »', `${T} [data-k="main"]`); await shot('02-essai-prix'); await press(`${T} [data-k="no"]`); await press(`${T} .wc-go`); await p.waitForSelector(`${T} .pl-ask`); } await press(`${T} .pl-ask [data-k="main"]`); await p.waitForSelector(`${T} [data-k="quit"]`); if (i === 1) await shot('03-essai-partie'); await press(`${T} [data-k="main"]`); await p.waitForSelector(`${T} .fil-win`); await pause(250); if (i < 3) { await fits(`essai, réussite ${i}`); await shot(`04-essai-reussite${i}`); } }
    await press(`${T} .wc-go`); await p.waitForSelector(`${T} .pl-lack`); await pause(250); await fits('essai, gemmes insuffisantes'); await shot('05-essai-manque'); await press(`${T} .pl-ask button`); await press(`${T} [data-k="mid"]`); check(`${id} essai : gratuit après minuit`, await p.waitForSelector(`${T} .pl-line.is-free`).then(() => true, () => false));
    const secs = Math.round((Date.now() - t0) / 1000); check(`${id} essai complet sous 3 min, rien de réel`, secs < 180 && real() === 3 && !db.prepare('SELECT 1 FROM challenge_plays WHERE user_id = ?').get(uid), `${secs} s`); await press(`${T} .wc-close`);
    }

    if (part === 'tour') {   // Page Épreuves, puis Tour
    const W = '#tower-modal';
    await E(); check(`${id} quatre prix du jour`, await p.locator('.pl-chip.is-free').count() === 4, await p.locator('.pl-chip').allInnerTexts()); await fits('épreuves'); await shot('10-epreuves');
    await press('.ch-card[data-disc-node="ch:tower"]'); await p.waitForSelector(`${W} .wc-go`); await pause(300); await fits('tour'); await seen('Tour, « Commencer »', `${W} .wc-go`); await shot('11-tour-gratuite');
    const leave = async () => { await p.waitForSelector(`${W} .tw-out`); await pause(300); await press(`${W} .tw-out`); await p.waitForSelector(`${W} .wc-go`); await pause(200); };
    await press(`${W} .wc-go`); await leave(); check(`${id} première partie gratuite`, prices('tower') === '0' && real() === 3); await shot('12-tour-apres');
    await press(`${W} .wc-go`); await p.waitForSelector(`${W} .pl-ask`); await pause(600); await fits('tour, confirmation'); await seen('confirmation', `${W} [data-k="main"]`); await shot('13-tour-prix'); await press(`${W} [data-k="no"]`); await p.waitForSelector(`${W} .tw-pick`); check(`${id} confirmation annulée : rien de payé`, prices('tower') === '0' && real() === 3);
    const go = p.locator(`${W} .wc-go`); if (touch) { await go.tap(); const b = await p.locator(`${W} .pl-ask [data-k="main"]`).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await go.dblclick();
    await pause(350); check(`${id} double appui sur « Commencer » : rien d'acheté`, prices('tower') === '0' && real() === 3 && await p.locator(`${W} .pl-ask`).count() === 1);
    await p.locator(`${W} .pl-ask [data-k="main"]:not([disabled])`).waitFor(); await p.evaluate(q => { const b = document.querySelector(q); b.click(); b.click(); }, `${W} .pl-ask [data-k="main"]`); await p.waitForSelector(`${W} .tw-hit`); await pause(300);
    check(`${id} double clic sur « Jouer » : une partie, 1 gemme, solde affiché à jour`, prices('tower') === '0,1' && real() === 2 && await p.evaluate(() => GameState.gems) === 2, `${prices('tower')} / ${real()}`);
    await load(); await p.waitForSelector(`${W} .tw-hit`); check(`${id} rechargement : même partie, sans frais`, prices('tower') === '0,1' && real() === 2 && await p.evaluate(() => GameState.gems) === 2); await leave();
    await press(`${W} .wc-go`); await press(`${W} .pl-ask [data-k="main"]`); await leave(); check(`${id} troisième partie : 2 gemmes`, prices('tower') === '0,1,2' && real() === 0);
    await press(`${W} .wc-go`); await p.waitForSelector(`${W} .pl-lack`); await pause(250); await fits('tour, gemmes insuffisantes'); await shot('14-tour-manque'); await press(`${W} .pl-ask button`); await press(`${W} .wc-close`); await pause(400);
    }

    if (part === 'filons') {   // partie gratuite, reprise, réussite, niveau rejoué
    const grid = async () => (await p.evaluate(() => fetch('/api/challenges/filons').then(r => r.json()))).levels[0].grid;
    await back(); await press('.ch-card:has(img[src*="filons"])'); await p.waitForSelector(`${F} .fil-levels`); await pause(300); await fits('filons'); await shot('20-filons');
    await press(`${F} .fil-levels [data-k="main"]`); await p.waitForSelector(`${F} .pl-ask`); await pause(250); await fits('filons, partie gratuite'); await shot('21-filons-gratuit'); check(`${id} grille non comptée avant « Jouer »`, prices('filons') === ''); await press(`${F} .pl-ask [data-k="main"]`); await p.waitForSelector(`${F} .fil-board`);
    const g = await grid(), sol = Logic.count(g).solution, given = new Set(g.givens.map(x => x[0])), cells = await p.locator(`${F} .fil-board button`).count(), put = async a => { for (const [i, v] of a) if (v && !given.has(i)) for (let k = 0; k < v; k++) { await p.locator(`${F} .fil-board > *`).nth(i).click(); await pause(20); } };
    const list = sol.map((v, i) => [i, v]); await put(list.slice(0, 6)); await pause(900); await p.evaluate(() => history.back()); await p.waitForSelector(`${F} .fil-levels`); await press(`${F} .fil-levels [data-k="main"]`); await p.waitForSelector(`${F} .fil-board`); check(`${id} grille quittée et reprise : une seule partie`, prices('filons') === '0', `${cells} cases`);
    await shot('22-filons-reprise'); await put(list.slice(6)); const won = await p.waitForSelector(`${F} .fil-win`, { timeout: 4000 }).then(() => true, () => false);
    if (!won) { const s = await p.evaluate(async c => { const v = await fetch('/api/challenges/filons').then(r => r.json()); return (await _apiFetch('POST', '/api/challenges/filons/solve', { slot: v.levels[0].slot, cells: c, requestId: crypto.randomUUID().replace(/-/g, '') })).status; }, sol.join('')); check(`${id} grille terminée par la vraie route`, s === 200, s); await p.evaluate(() => DigFilons.close?.()); await load(); await E(); await press('.ch-card:has(img[src*="filons"])'); } else { await pause(500); await shot('23-filons-reussite'); await press(`${F} [data-k="list"], ${F} [data-k="win"]`); }
    await p.waitForSelector(`${F} .fil-levels`); await give(10); await press(`${F} [data-k="l:n1"]`); await p.waitForSelector(`${F} .pl-ask`); await pause(600); await fits('filons, rejouer'); await shot('24-filons-rejouer'); check(`${id} rejouer : 1 gemme, récompense déjà reçue`, await p.locator(`${F} .pl-got`).count() === 1 && / 1\s💎/.test(await text(`${F} .pl-ask`))); await press(`${F} [data-k="no"]`); await press(`${F} .wc-close`); await pause(300);
    }

    if (part === 'survie') { await give(10);   // énergie et gemmes séparées
    const S = '#survival-modal', energy = () => db.prepare('SELECT stamina s FROM creatures WHERE uuid = ?').get(uuid).s, stop = async () => { await press(`${S} [data-k="stop"]`); await press('.sl-ask [data-k="yes"]'); await p.waitForSelector(`${S} .sv-end`); };
    await back(); await press('.ch-card:has(img[src*="profondeurs"])'); await p.waitForSelector(`${S} .wc-go`); await pause(300); await fits('survie'); await shot('30-survie'); await seen('Survie, « Commencer »', `${S} .wc-go`);
    await press(`${S} .wc-go`); await p.waitForSelector(`${S} .wc-acts`); check(`${id} survie gratuite, énergie dépensée`, prices('survival') === '0' && energy() < 100 && real() === 10, energy()); await press(`${S} .wc-close`); await pause(300); await back(); await press('.ch-card:has(img[src*="profondeurs"])'); await p.waitForSelector(`${S} .wc-acts`); check(`${id} survie en pause reprise sans frais`, prices('survival') === '0');
    await stop(); await pause(500); await fits('survie, fin'); await shot('31-survie-fin'); await press(`${S} .sv-end [data-k="main"]`); await p.waitForSelector(`${S} .pl-ask`); await pause(600); await fits('survie, confirmation'); await shot('32-survie-prix'); const e0 = energy(); await press(`${S} .pl-ask [data-k="main"]`); await p.waitForSelector(`${S} .wc-acts`); check(`${id} survie payée : 1 gemme et énergie`, prices('survival') === '0,1' && real() === 9 && energy() < e0, `${real()} 💎, ⚡ ${e0} → ${energy()}`); await stop(); await press(`${S} .wc-close`); await pause(300);
    }

    if (part === 'salle') { await p.evaluate(() => _apiFetch('POST', '/api/challenges/filons/start', { slot: 'n1', requestId: 'e260sallepartie1' }));   // même compteur ; limite du jour
    if (!(await p.locator('.rm-tile:visible').count())) await E(); await press('.rm-tile'); await p.waitForSelector(`${F} .pl-line`); await pause(300); check(`${id} depuis une salle : même compteur, rien de facturé à l'ouverture`, prices('filons') === '0' && await p.locator(`${F} .pl-line.is-free`).count() === 0); await shot('40-salle'); await press(`${F} .wc-close`); await pause(300);
    const d = db.prepare('SELECT day FROM challenge_plays WHERE user_id = ? LIMIT 1').get(uid).day, ins = db.prepare('INSERT INTO challenge_plays (user_id, discipline, day, n, price, slot, request_id, version, started_ms, open, ended_ms) VALUES (?, ?, ?, ?, 0, ?, ?, 1, ?, 0, ?)');
    for (let n = 1; n <= 8; n++) ins.run(uid, 'galleries', d, n, 'n1', `e260x${w}${n}`, Date.now(), Date.now());
    await load(); await E(); await fits('épreuves, après'); await shot('41-epreuves-apres'); const G = '#galleries-modal'; await press('.ch-card[data-disc-node="ch:galleries"]'); await p.waitForSelector(`${G} .pl-line`); await press(`${G} .fil-levels [data-k="main"]`); await p.waitForSelector(`${G} .pl-ask`); await pause(250); await fits('limite du jour'); await shot('42-limite'); check(`${id} limite atteinte : aucun départ possible`, await p.locator(`${G} .pl-ask button`).count() === 1);
    }
    console.log(`--   ${id} ${part} : ${Math.round((Date.now() - t00) / 1000)} s`); await ctx.close();
  };
  const admin = async () => {
    const { ctx, p } = await page(1290, 900, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#pla-rows tr', { state: 'attached' }); await pause(800);
    const put = async v => { const s = p.waitForResponse(r => r.request().method() === 'PUT' && /challenges\/plays/.test(r.url())); await p.locator('#pla-rows tr').nth(3).locator('[data-f="free"]').fill(v); await p.click('#pla-save'); return (await s).status(); };
    check('admin quatre épreuves, refus', await p.locator('#pla-rows tr').count() === 4 && await put('0') === 400, await p.innerText('#pla-msg')); check('admin enregistrement', await put('1') === 200, await p.innerText('#pla-msg')); await p.locator('#pla-card').screenshot({ path: `${SHOTS}/260-admin.png` }); await ctx.close();
  };
  const ws = (process.env.DIG_E2E_WIDTHS || '320,390,1280').split(',');
  const jobs = [...[[320, 640, 'fr'], [390, 844, 'nl'], [1280, 800, 'en']].filter(a => ws.includes(String(a[0]))).flatMap(a => PARTS.map(k => [...a, k])).map(a => () => run(...a).catch(async e => { await pages[a[0] + a[3]].screenshot({ path: `${SHOTS}/260-${a[0]}-${a[3]}-ECHEC.png` }).catch(() => {}); check(`${a[0]}-${a[2]} parcours ${a[3]}`, false, `${e.message.split('\n').slice(0, 3).join(' ')} ${(e.stack.match(/260\.e2e\.js:\d+/) || [''])[0]}`); })), () => admin().catch(e => check('admin', false, e.message.split('\n')[0]))];
  await Promise.all(Array.from({ length: 5 }, async () => { while (jobs.length) await jobs.shift()(); }));   // cinq pages à la fois : la machine est partagée
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.filter(x => process.env.DIG_E2E_ALL || !x.startsWith('OK')).join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
