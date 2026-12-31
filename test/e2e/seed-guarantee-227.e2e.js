/**
 * Parcours Chromium réel #227 — graine garantie : série dans la fiche du lieu, dixième retour, compte rendu, stock, conseil des cultures, essai rapide, panel.
 *   DB_FILE=<base> PORT=3127 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3127 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> ADMIN_SECRET=<24 car. au moins> NODE_PATH=<playwright-core> node test/e2e/seed-guarantee-227.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3127', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de TEST.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse().flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const db = new Database(DBF), results = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms)), M = '#adventures-modal';
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${!ok && extra !== '' ? ` — ${extra}` : ''}`);
db.pragma('busy_timeout = 8000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();

(async () => {
  const name = `g227${Date.now().toString(36)}`; await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id, ids = [], now = Date.now();
  db.transaction(() => {
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    for (let i = 0; i < 9; i++) { const id = crypto.randomUUID(), s = i % 2 ? ['fossile_glace', 'sleeto'] : ['parrains', 'mousselin']; ids.push(id);
      db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp, public_no)
        VALUES (?, 'real', 0, ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0, 1, 0, ?)`).run(id, crypto.randomUUID(), s[0], s[1], uid * 1000 + i, uid, uid, uid * 1000 + i); }
    // Quatre anciens retours sans graine : la série se lit dans l'historique
    for (let i = 0; i < 4; i++) db.prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, status, started_ms, ends_ms, claimed_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, 'expedition', 'lisiere', 'claimed', ?, ?, ?, 10, '{\"bois\":2}', ?)")
      .run(crypto.randomUUID(), uid, ids[i], now - 9e6, now - 8e6, now - 7e6 + i, JSON.stringify({ mode: 'normal', forage: { seedChancePct: 6.25, seeds: [{ item: 'graine_ble' }] } }));
  })();
  const seeds = () => db.prepare("SELECT COALESCE(SUM(qty), 0) q FROM inventory_stock WHERE user_id = ? AND item LIKE 'graine_%'").get(uid).q;
  const browser = await chromium.launch({ executablePath: EXE }), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.request.post(`${BASE}/api/login`, { data: { username: name, password: 'secret123' } });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); p.on('response', r => { if (r.status() >= 400 && /assets|\/api\//.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  const load = async () => { await p.goto(`${BASE}/`).catch(async () => { await pause(800); await p.goto(`${BASE}/`); }); await p.waitForSelector('#block-name:not(:empty)'); await pause(700); await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap, #news-modal { display: none !important; }' }); };
  const sizes = async (n, sel) => { for (const [w, h] of [[320, 640], [390, 844], [1280, 900]]) { await p.setViewportSize({ width: w, height: h }); await pause(250); await p.locator(sel).first().scrollIntoViewIfNeeded();
    const bad = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('#adventures-modal .wc-box, .fyd-box, .vil-sheet')].some(b => b.scrollWidth > b.clientWidth + 1)); check(`${n} ${w} : rien ne dépasse`, !bad); await p.screenshot({ path: `${SHOTS}/227g-${n}-${w}.png` }); } await p.setViewportSize({ width: 390, height: 844 }); await pause(200); };
  const place = async () => { await p.evaluate(() => DigAdventures.open(null, null, {})); await p.waitForSelector(`${M} .dst-card`); await p.locator(`${M} .dst-card`).first().click(); await p.waitForSelector('.dst-sure'); };
  /** Fait rentrer les sorties en cours (base de test : verrou remis aussitôt) ; `bad` : aucune graine tirée. */
  const back = () => { const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'trg_creature_expl_frozen'").get().sql; db.transaction(() => { db.exec('DROP TRIGGER trg_creature_expl_frozen'); for (const e of db.prepare("SELECT * FROM creature_explorations WHERE user_id = ? AND status = 'away'").all(uid)) { const l = Object.fromEntries(Object.entries(JSON.parse(e.loot)).filter(([k]) => !k.startsWith('graine_'))); db.prepare('UPDATE creature_explorations SET ends_ms = started_ms + 1000, loot = ? WHERE id = ?').run(JSON.stringify(l), e.id); } db.exec(t); })(); };
  const send = ids2 => p.evaluate(a => fetch('/api/adventures/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zoneId: 'lisiere', creatureUuids: a, requestId: crypto.randomUUID() }) }).then(r => r.status), ids2);

  await load(); await place(); check('historique repris : 4 / 10', /4\s\/\s10/.test(await p.innerText('.dst-sure')), await p.innerText('.dst-sure')); check('chance totale du lieu affichée', /12,5 % · une au plus/.test((await p.innerText('.dst-loot.is-seed')).replace(/\u00a0/g, ' '))); await sizes('serie', '.dst-sure');
  check('départ de cinq Diglings', await send(ids.slice(0, 5)) === 200); await pause(1100); back(); await load(); await place(); await p.locator(`${M} button`, { hasText: 'récupérer' }).first().click().catch(() => {}); await pause(700);
  if (db.prepare("SELECT COUNT(*) n FROM creature_explorations WHERE user_id = ? AND status = 'away'").get(uid).n) { await p.evaluate(() => fetch('/api/adventures/claim-all', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: crypto.randomUUID() }) })); }
  check('neuf retours sans graine', seeds() === 0 && db.prepare('SELECT streak FROM creature_seed_streaks WHERE user_id = ?').get(uid).streak === 9);
  await load(); await place(); check('dixième annoncé', /garantie au retour de ta prochaine expédition/.test(await p.innerText('.dst-sure')), await p.innerText('.dst-sure'));
  // Conseil des cultures, stock vide
  await p.evaluate(() => DigAdventures.close && DigAdventures.close()); await load(); await p.waitForFunction(() => DigVillage.isAllowed()); await p.evaluate(() => switchView('village')); await p.click('.vil-crops-open'); await pause(300); await p.click('.vil-sheet .vil-btn-wide:has-text("Planter")'); await pause(300);
  check('cultures sans graine : prochaine garantie dite', /graine ordinaire garantie au retour/.test(await p.innerText('.vil-sheet'))); await sizes('cultures', '.vil-crop-tip');
  // Dixième retour, récupéré à l'écran puis sur un second appareil
  await send([ids[6]]); await pause(1100); back(); await load();
  await place(); await p.locator('.dst-run, .dst-row').first().click().catch(() => {}); await pause(300);
  await p.locator(`${M} button:visible`, { hasText: /Récupérer/i }).first().click(); await p.waitForSelector('#trips-recap .trp-one'); check('fiche de retour : graine garantie', /garanti/i.test(await p.innerText('#trips-recap')) && /Graine de/.test(await p.innerText('#trips-recap')), await p.innerText('#trips-recap')); await sizes('retour', '#trips-recap .trp-one'); await p.click('#trips-recap [data-k="main"]'); await p.waitForSelector('#trips-recap', { state: 'detached' });
  const st2 = (await ctx.request.post(`${BASE}/api/adventures/claim`, { data: { creatureUuid: ids[6], requestId: crypto.randomUUID() } })).status();
  check('second appareil refusé, une seule graine', st2 === 409 && seeds() === 1, `${st2} ${seeds()}`);
  await load(); await place(); check('série remise à zéro', /0\s\/\s10/.test(await p.innerText('.dst-sure')));
  // Essai rapide depuis Paramètres → Bêta
  const real = JSON.stringify([db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM creature_seed_streaks').all(), db.prepare('SELECT COUNT(*) n FROM creature_explorations').get()]);
  await load(); await p.evaluate(() => DigActivityTrials.open('seeds')); const T0 = Date.now(), W = '#trial-seeds-modal'; await p.waitForSelector(`${W} [data-k="main"]`); await sizes('essai-debut', `${W} [data-k="main"]`);
  for (let i = 0; i < 2; i++) { await p.locator(`${W} [data-k="main"]`, { hasText: 'Envoyer' }).click(); await p.locator(`${W} [data-k="main"]`, { hasText: 'Récupérer' }).click(); await pause(400); }
  const t = await p.innerText(W); check('essai : garantie au dixième retour, cinq régimes', /garantie au 10e retour/.test(t) && ['Herbivore', 'Carnivore', 'Omnivore', 'Insectivore', 'Piscivore'].every(x => t.includes(x)), t.slice(0, 200)); results.push(`     essai joué en ${Math.round((Date.now() - T0) / 1000)} s`); await sizes('essai-fin', `${W} .fyd-done`);
  check('essai : rien de réel', real === JSON.stringify([db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM creature_seed_streaks').all(), db.prepare('SELECT COUNT(*) n FROM creature_explorations').get()]));
  for (const l of ['en', 'nl', 'es', 'it']) { await p.setViewportSize({ width: 320, height: 640 }); await p.evaluate(x => localStorage.setItem('dig_lang', x), l); await load(); await place(); const s = await p.innerText('.dst-sure'); check(`${l} 320`, /0\s\/\s10/.test(s) && !/seed_|graine/i.test(s), s); }
  // Panel
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); a.on('pageerror', e => errors.push(`panel ${e.message}`)); await a.goto(`${BASE}/admin/#creatures`); await a.fill('#secret-input', process.env.ADMIN_SECRET || ''); await a.click('#secret-btn'); await a.waitForSelector('#cre-seed-rows tr', { state: 'attached', timeout: 15000 }); a.on('dialog', x => x.accept());
  check('panel : seuil 10 et retours par lieu', await a.locator('#cre-fo-psure').inputValue() === '10' && /Lisière/.test(await a.locator('#cre-seed-rows').textContent()) && !(await a.locator('#cre-seed-sum').textContent()).includes(name));
  await a.locator('#cre-fo-psure').evaluate(i => { i.value = '8'; }); await a.evaluate(() => creaturesAdminForageSave()); await pause(900); check('panel : enregistré', JSON.parse(db.prepare('SELECT data FROM creature_explore_settings').get().data).forage.public.seedGuarantee === 8);
  await browser.close();
  check('aucune erreur de page ni réseau', !errors.filter(e => !/^409/.test(e)).length, errors.join(' | ')); console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e.message.slice(0, 600)); process.exit(2); });
