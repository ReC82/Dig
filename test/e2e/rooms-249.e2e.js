/**
 * Parcours Chromium réel #249 — Salles enfouies : essai gratuit depuis Paramètres → Bêta, puis vraie porte trouvée en minant (première porte réglée à 1 bloc
 * par le panel), dégagement interrompu, reprise après rechargement, entrée dans la vraie épreuve, retour au même bloc, Rage simulée, panel.
 * Serveur de TEST seulement. 320 FR · 390 NL (tactile) · PC EN (souris et clavier). Même mise en route que tower-246.e2e.js.
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], pages = {};
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare("INSERT INTO challenge_play_settings (id, data, version) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1").run(JSON.stringify(Object.fromEntries(['filons', 'galleries', 'survival', 'tower'].map(k => [k, { enabled: false }]))));   // #260 : parties libres ici, la règle a son parcours (plays-260)
   db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();   // section Bêta des Paramètres, comme en ligne
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000); pages[`${w}`] = p; p.on('pageerror', e => errors.push(`${w} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && r.status() !== 409 && /rooms|challenges/.test(r.url()) && !/admin/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `e249_${lang}_${RUN}`, { ctx, p, touch } = await page(w, h, lang), t00 = Date.now(), B = '.wc-box';
    const shot = n => p.screenshot({ path: `${SHOTS}/249-${id}-${n}.png` });
    const fits = async (n, box = B) => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(), bad = [...x.querySelectorAll('button, b, small, .rm-left')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/.test(x.innerText) ? x.innerText : ''; }, box); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.tap(); else await l.click(); };
    const seen = s => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return r.top >= 0 && r.bottom <= innerHeight && !!x && !!x.closest(q); }, s);
    const doors = () => db.prepare('SELECT * FROM buried_doors WHERE user_id = ? ORDER BY found_ms').all(uid);
    const hit = async n => { for (let i = 0; i < n; i++) { if (!touch && i % 2) { await p.focus('.rm-door'); await p.keyboard.press('Enter'); } else await press('.rm-door'); await pause(110 + Math.random() * 60); } };
    await p.goto(BASE); await p.waitForFunction(() => typeof DigNews !== 'undefined');
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    const load = async () => { await pause(700); await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForSelector('#btn-challenges:not([hidden])'); await pause(600); await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => m.id === 'discovery-modal' && m.classList.add('hidden'))); };
    await load(); check(`${id} aucune porte au départ`, await p.locator('#room-spot').isHidden());

    // Essai gratuit (Paramètres → Bêta)
    await p.evaluate(() => { switchView('settings'); }); await openTrial(p, 'buried_rooms_trial'); const t0 = Date.now();
    await p.waitForSelector('.rm-mine'); await fits('essai, blocs'); await shot('1-essai'); for (let i = 0; i < 3; i++) { await press('.rm-mine'); await pause(350); }
    await p.waitForSelector('.rm-door'); await fits('essai, porte'); check(`${id} porte et retour visibles sans défiler`, await seen('.rm-door') && await seen('.wc-box [data-k="later"]')); await shot('2-porte'); await hit(6);
    await p.waitForSelector('.rm-open'); await pause(500); await fits('essai, salle'); await shot('3-salle'); check(`${id} « Entrer » visible sans défiler`, await seen('.wc-box .wc-go')); await press('.wc-box .wc-go'); await p.waitForSelector('#tower-trial-modal .tw-pick'); check(`${id} essai : porte → Tour d'essai, rien de réel`, !doors().length && !db.prepare('SELECT 1 FROM tower_attempts WHERE user_id = ?').get(uid), `${Math.round((Date.now() - t0) / 1000)} s`);
    await press('#tower-trial-modal .wc-close'); await pause(400); await press('#rooms-trial-modal [data-k="reset"]'); await p.waitForSelector('.rm-mine'); await press('#rooms-trial-modal .wc-close');

    // Vraie porte : blocs cassés à la main, sauvegarde normale
    await load(); await p.evaluate(() => switchView('dig'));
    const blocks = () => p.evaluate(() => GameState.stats.blocksDestroyed), found = () => p.locator('#room-spot.is-new').count(); const t1 = Date.now();
    while (!(await found()) && Date.now() - t1 < 60_000) { const b = await p.locator('#block').boundingBox(); const x = b.x + b.width * (0.3 + Math.random() * 0.4), y = b.y + b.height * (0.3 + Math.random() * 0.4); if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await pause(130 + Math.random() * 90); if (await blocks() >= 3) { await p.evaluate(() => _syncToCloud()); await pause(500); } }
    check(`${id} porte trouvée en minant à la main`, await found() === 1 && doors().length === 1, `${await blocks()} blocs, ${Math.round((Date.now() - t1) / 1000)} s`);
    await pause(1200); for (let i = 0; i < 4; i++) { const m = p.locator('#btn-collect-chest:visible, .modal:not(.hidden) button:visible, [role="dialog"][aria-modal="true"] button.btn-primary:visible').last(); if (!(await m.count())) break; check(`${id} autre fenêtre (coffre, objet) en même temps : le repère attend dessous`, await found() === 1); await m.click(); await pause(700); }   // hasard du minage ; la caisse a sa propre fenêtre (#chest-modal)
    await fits('repère', '#room-spot'); await shot('4-repere');
    const free = async n => { const over = await p.evaluate(() => { const r = document.getElementById('room-spot').getBoundingClientRect(); return ['block', 'block-reward', 'btn-challenges', 'btn-block-bonus', 'hp-bar-wrap', 'block-rarity'].filter(i => { const q = document.getElementById(i).getBoundingClientRect(); return q.width && r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 1 && r.bottom > q.top + 1; }); }); check(`${id} repère ${n} : rien de recouvert, visible sans défiler`, !over.length && await seen('#room-spot'), over.join()); };
    await free(`${h}`); if (w === 390) for (const y of [664, 740, 790]) { await p.setViewportSize({ width: 390, height: y }); await pause(350); await free(`hauteur ${y}`); if (y === 740) await shot('4b-740'); } await p.setViewportSize({ width: w, height: h }); await pause(300);
    const state = () => p.evaluate(() => JSON.stringify([GameState.stats.blocksDestroyed, GameState.stats.totalClicks ?? 0, GameState.coins, document.getElementById('block-name').textContent, document.getElementById('hp-text')?.textContent ?? ''])), s0 = await state();
    const rank = () => JSON.stringify(db.prepare('SELECT manual_blocks, effective_manual_blocks, max_depth FROM season_rankings WHERE user_id = ?').all(uid)), r0 = rank();
    await press('.rm-spot-go'); await p.waitForSelector('.rm-door'); await fits('porte'); await hit(3); await pause(400); await shot('5-degage'); await press('.wc-box [data-k="later"]'); check(`${id} coups enregistrés, repère réduit`, doors()[0].hits === 3 && !(await found()) && await p.locator('.rm-spot-go').isVisible()); await shot('6-repere-reduit'); check(`${id} repère à jour`, /3/.test(await p.getAttribute('.rm-spot-go', 'aria-label')));
    await load(); await press('#btn-challenges'); await p.waitForSelector('.rm-row'); await fits('épreuves, porte'); await shot('7-epreuves-porte'); await press('.rm-row'); await p.waitForSelector('.rm-door'); check(`${id} reprise après rechargement`, await p.locator('.rm-pips .is-on').count() === 3); await ctx.setOffline(true); await hit(3); check(`${id} hors ligne : rien d'écrit`, doors()[0].hits === 3); await ctx.setOffline(false);
    await p.waitForSelector('#rooms-modal .rm-open'); await pause(500); await fits('salle'); await shot('8-salle'); check(`${id} porte ouverte, sans gain`, doors()[0].opened_ms > 0 && !db.prepare('SELECT 1 FROM inventory_ledger WHERE user_id = ? AND kind <> ?').get(uid, 'mined'));
    await press('#rooms-modal .wc-go'); const mode = { veins: '#filons-modal', beacons: '#galleries-modal' }[doors()[0].room] || '#tower-modal'; await p.waitForSelector(mode); await pause(500); check(`${id} vraie épreuve ouverte`, db.prepare('SELECT COUNT(*) n FROM buried_visits WHERE user_id = ?').get(uid).n === 1, mode); await shot('9-epreuve');
    await press(`${mode} .wc-close`); await pause(700); await p.waitForSelector('.rm-tile'); await fits('salles découvertes'); await shot('10-salles'); await press('.rm-tile'); await p.waitForSelector(mode); check(`${id} salle rejouable directement`, true); await press(`${mode} .wc-close`); await pause(500);
    await p.evaluate(() => DigChallenges.close()); await pause(400); check(`${id} même bloc, mêmes chiffres, classement inchangé`, await state() === s0 && rank() === r0, `${s0} → ${await state()}`); check(`${id} plus de repère`, await p.locator('#room-spot').isHidden());
    // Découverte pendant une Rage : aucun repère avant la fin
    db.prepare("INSERT INTO buried_doors (id, user_id, room, source, depth, block, waited, need, found_ms) VALUES (?, ?, 'veins', 'roll', 40, 40, 20, 6, ?)").run(`e2e-${user}`, uid, Date.now() - 5000);
    const [during, after] = await p.evaluate(async () => { const real = DigRage.isActive; let on = true; DigRage.isActive = () => on; DigRooms.onFind({ id: 'x', depth: 40 }); await new Promise(r => setTimeout(r, 900)); const a = document.getElementById('room-spot').hidden; on = false; await new Promise(r => setTimeout(r, 1400)); DigRage.isActive = real; return [a, document.getElementById('room-spot').hidden]; }); check(`${id} Rage : repère différé`, during === true && after === false, `${during} ${after}`);
    if (h > 780) await press('.rm-spot-x'); else { await press('.rm-spot-go'); await press('.wc-box [data-k="later"]'); } await pause(300); check(`${id} « Continuer à miner » : repère réduit, porte gardée`, !(await found()) && doors()[1].seen_ms > 0 && doors()[1].hits === 0);
    await press('.rm-spot-go'); await p.waitForSelector('.rm-door'); await pause(400); await p.evaluate(() => history.back()); await pause(600); check(`${id} bouton Retour ferme la porte`, await p.locator('#rooms-modal').count() === 0);
    console.log(`--   ${id} : ${Math.round((Date.now() - t00) / 1000)} s`); await ctx.close();
  };
  const admin = async () => {
    const { ctx, p } = await page(1280, 900, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#brm-rooms tr', { state: 'attached' }); await pause(800);
    const put = async (a, b) => { const s = p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/rooms/.test(r.url())); await p.fill('#brm-fields [data-k="introMin"]', a); await p.fill('#brm-fields [data-k="introMax"]', b); await p.click('#brm-save'); return (await s).status(); };
    check('admin enregistrement et refus', await put('9', '2') === 400 && await put('1', '1') === 200, await p.innerText('#brm-msg')); await p.locator('#brm-card').screenshot({ path: `${SHOTS}/249-admin.png` }); await ctx.close();
  };
  await admin().catch(e => check('admin', false, e.message.split('\n')[0]));
  await Promise.all([[320, 640, 'fr'], [390, 844, 'nl'], [1280, 800, 'en']].map(a => run(...a).catch(async e => { await pages[a[0]].screenshot({ path: `${SHOTS}/249-${a[0]}-ECHEC.png` }).catch(() => {}); check(`${a[0]} parcours`, false, e.message.split('\n').slice(0, 3).join(' ')); })));
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
