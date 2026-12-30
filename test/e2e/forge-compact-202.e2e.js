/**
 * Parcours Chromium réel #202 — Forge compacte et écran Fonte, serveur de TEST seulement (base neuve, ouvertures publiques au démarrage).
 *   RATE_LIMIT=off DB_FILE=test-202.sqlite PORT=3102 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3102 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/forge-compact-202.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3102';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE });
  try {
    db.prepare("UPDATE village_catalog SET status = 'active', levels_mode = 'on' WHERE id = 'forge'").run();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE + '/');
    const name = `fg${Date.now() % 1e7}`;
    await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, w] of [['maison', 12, 4], ['forge', 16, 3]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, w, w);
    const put = (i, q) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, i, q);
    const own = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
    for (const [i, q] of [['pierre', 60], ['charbon', 60], ['minerai_fer', 60], ['affinite_pierre', 1]]) put(i, q);
    const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(400); };
    const show = async () => { await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(250); await page.evaluate(() => DigVillage.goTo('forge')); await page.waitForSelector('.vil-bscreen'); await pause(300); };
    const text = () => page.locator('.vil-bscreen').innerText();
    const depth = () => page.evaluate(() => DigVillage.backDepth());
    const tile = id => page.locator(`.vil-fg-tile[data-track="${id}"]`);
    const shots = async (n, sel) => {
      for (const [w, h, tag] of SIZES) {
        await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => { document.querySelector('.vil-bscreen').scrollTop = 0; }); await pause(250);
        const bad = await page.evaluate(() => [...document.querySelectorAll('.vil-bscreen, .vil-bscreen *')].filter(e => e.getClientRects().length && ((/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1) || e.getBoundingClientRect().right > innerWidth + 1)).map(e => e.className).join());
        check(`${n} ${tag} : aucun débordement`, !bad, bad);
        const small = await page.evaluate(() => [...document.querySelectorAll('.vil-bscreen button:not(.matshop-shortcut)')].filter(b => { const r = b.getBoundingClientRect(); return r.width < 43.5 || r.height < 39.5; }).map(b => b.className).join());
        check(`${n} ${tag} : boutons assez grands`, !small, small);
        if (sel) { const r = await page.evaluate(s => { const x = document.querySelector(s).getBoundingClientRect(), v = document.querySelector('.vil-bscreen').getBoundingClientRect(); return [x.top >= v.top, x.bottom <= Math.min(v.bottom, innerHeight) + 1, Math.round(x.bottom), Math.round(v.bottom)]; }, sel); check(`${n} ${tag} : action visible sans défiler`, r[0] && r[1], r.join()); }
        await page.screenshot({ path: `${SHOTS}/202-${n}-${tag}.png` });
      }
      await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
    };
    await home();
    await page.evaluate(async () => { GameState.coinsCents = 100_000_000; GameState.relicFragments = 5; renderStats(); Save.save(); await _syncToCloud(); });

    await show();
    check('une seule fiche, 17 tuiles, niveau écrit une fois', await page.locator('.vil-fg-card').count() === 1 && await page.locator('.vil-fg-tile').count() === 17 && (await text()).match(/1 \/ 5/g)?.length === 1);
    check('accessibles d\'abord, puis verrouillées par niveau', (await page.locator('.vil-fg-tile').evaluateAll(a => a.map(e => (e.classList.contains('is-locked') ? Number(e.textContent.replace(/\D/g, '')) : 0)).join())).match(/^0,0,0(,2)+(,3)+(,4)+(,5)+$/) !== null);
    check('aucune amélioration réalisable → aucun point trompeur ; Pierre réalisable', await tile('pierre').evaluate(e => e.classList.contains('is-can')) && !await tile('charbon').evaluate(e => e.classList.contains('is-can')));
    check('plus de « branches »', !/branche/i.test(await text()));
    await shots('forge', '.vil-fg-go');
    // Verrouillé
    await page.locator('.vil-fg-tile.is-locked').last().click(); await pause(150);
    check('verrouillé : niveau requis, ni coût ni bouton de forge', /Forge niveau 5/.test(await page.locator('.vil-fg-card').innerText()) && await page.locator('.vil-fg-card .vil-line, .vil-fg-go').count() === 0);
    await shots('verrouille', '.vil-fg-unlock');
    await page.locator('.vil-fg-unlock').click(); await pause(450);
    check('fenêtre du bâtiment : coût, durée, déblocage, manque ; validation inactive', /niveau 2[\s\S]*peu communs[\s\S]*250\s?000[\s\S]*6\s?h/.test(await page.locator('.vil-modal').innerText()) && await page.locator('.vil-modal-yes').isDisabled(), (await page.locator('.vil-modal').innerText()).slice(0, 250));
    await page.screenshot({ path: `${SHOTS}/202-fenetre-batiment-390.png` });
    await page.keyboard.press('Escape'); await pause(200);
    check('Échap ferme la fenêtre, matériau toujours choisi', await page.locator('.vil-modal').count() === 0 && await page.locator('.vil-fg-tile.is-locked.is-on').count() === 1);
    // Sans pierre d'affinité → Sanctuaire
    await tile('charbon').click(); await pause(150);
    check('pierre manquante : lien Sanctuaire, forge inactive', await page.locator('.vil-to-sanct').count() === 1 && await page.locator('.vil-fg-go').isDisabled());
    await shots('manque', '.vil-fg-go');
    // Travail réel : une fenêtre, un seul débit
    await tile('pierre').click(); await page.locator('.vil-fg-go').click(); await pause(450);
    await page.screenshot({ path: `${SHOTS}/202-fenetre-pierre-390.png` });
    await page.goBack().catch(() => null); await pause(300);
    check('Retour du téléphone : ferme la fenêtre, reste dans la Forge, rien débité', await page.locator('.vil-modal').count() === 0 && await page.locator('.vil-fg-card').count() === 1 && own('affinite_pierre') === 1);
    await page.locator('.vil-fg-go').click(); await pause(450); await page.locator('.vil-modal-yes').dblclick(); await pause(900);
    check('forge lancée, payée une fois', own('affinite_pierre') === 0 && db.prepare("SELECT work_target t FROM village_tracks WHERE user_id = ? AND track = 'pierre'").get(uid)?.t === 1 && /Forge en cours/.test(await page.locator('.vil-fg-card').innerText()));
    await shots('travaux', '.vil-fg-card .vil-works');
    await tile('gres').click(); await pause(150);
    check('autre matériau : forge occupée, nommée', /travaille déjà : Pierre/i.test(await page.locator('.vil-fg-card').innerText()) && await page.locator('.vil-fg-go').isDisabled());
    // Fonte
    const d0 = await depth(); await page.locator('.vil-fg-smelt').click(); await pause(300);
    check('Fonte : écran à part, aucune amélioration de pioche', await page.locator('.vil-title').innerText() === 'Fonte' && await page.locator('.vil-fg-tile, .vil-fg-card, .vil-up-go').count() === 0 && await depth() === d0 + 1);
    await shots('fonte', '.vil-smelt-act');
    const coal = own('charbon'); await page.locator('.vil-smelt-act').click(); await pause(450); await page.screenshot({ path: `${SHOTS}/202-fenetre-fonte-390.png` });
    await page.locator('.vil-modal-yes').dblclick(); await page.waitForSelector('.vil-smelt.is-melting');
    check('fonte lancée : un seul débit', own('charbon') === coal - 1 && db.prepare('SELECT COUNT(*) n FROM village_smelts WHERE user_id = ?').get(uid).n === 1);
    await page.goBack().catch(() => null); await pause(400);
    check('Retour : Fonte → Forge, compte à rebours visible sur l\'entrée', await page.locator('.vil-fg-tiles').count() === 1 && /Prochain lingot/.test(await page.locator('.vil-fg-smelt').innerText()));
    await page.goBack().catch(() => null); await pause(400);
    check('Retour : Forge → carte du village', await page.locator('.vil-bscreen').count() === 0 && await page.locator('.vil-canvas').isVisible());
    db.prepare('UPDATE village_smelts SET started_ms = started_ms - 3600000, ready_ms = ready_ms - 3600000, unit_start_ms = unit_start_ms - 3600000, paused_ms = paused_ms - 3600000, stop_ms = stop_ms - 3600000 WHERE user_id = ?').run(uid);
    db.prepare('UPDATE village_tracks SET work_started_ms = work_started_ms - 86400000, work_ends_ms = work_ends_ms - 86400000 WHERE user_id = ? AND work_ends_ms IS NOT NULL').run(uid);
    await show(); await page.locator('.vil-smelt-take').dblclick(); await pause(900);
    check('lingots récupérés une fois', own('lingot_fer') === 1);
    await page.locator('.vil-top .vil-scr-back').click(); await pause(300); await tile('pierre').click(); await pause(150);
    check('niveau 1 acquis : +1 actuel, +2 suivant', (await page.locator('.vil-fg-stat b').allInnerTexts()).slice(0, 2).join() === '+1,+2');
    const bonus = await page.evaluate(async () => { await _loadSouvenirBonuses(); return GameState.eventBonuses.filter(b => b.source && b.source.forge).map(b => [b.value, b.target.id]).join(); });
    check('bonus réel inchangé : +1 sur Pierre seulement', bonus === '1,pierre', bonus);
    // Bâtiment payé depuis la fenêtre
    for (const [i, q] of [['granite', 400], ['charbon', 400], ['minerai_fer', 400], ['pierre', 400], ['gres', 400]]) put(i, q);
    await show(); await page.locator('.vil-up-go').click(); await pause(450); await page.locator('.vil-modal-yes').click(); await pause(900);
    check('amélioration du bâtiment : travaux en tête', await page.locator('.vil-fg-head .vil-works').count() === 1 && await page.locator('.vil-up-go').count() === 0);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const [l, re] of [['en', /Smelting[\s\S]*Duration/], ['nl', /Smelten[\s\S]*Duur/], ['es', /Fundición[\s\S]*Duración/]]) {
      await page.evaluate(x => I18n.setLang(x), l); await pause(350);
      check(`langue ${l}, 320 px`, re.test(await text()) && !/undefined|\bf[gt]?_/.test(await text()) && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `${SHOTS}/202-${l}-320.png` });
    }
  } catch (e) { check('parcours complet', false, e.stack); }
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close(); db.close();
  console.log(results.join('\n'));
  process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
