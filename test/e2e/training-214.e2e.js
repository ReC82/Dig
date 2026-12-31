/**
 * Parcours Chromium réel #214 — niveaux des Diglings et camp d'entraînement (serveur de TEST, base neuve, décisions appliquées au démarrage) :
 * catalogue → construction → chantier → séance → récupération → niveau, fiche d'un Digling, expédition avec XP et bonus, arrêt, 4 langues,
 * 320 / 390 / PC, double toucher, second appareil, hors ligne ; Niviko comme les autres (#229) ; carte du panel.
 *
 *   DB_FILE=<base> PORT=3214 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 ADMIN_SECRET=<≥ 32 car.> node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3214 DIG_E2E_DB=<base> DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> DIG_E2E_CHROME=<binaire> NODE_PATH=<…> node test/e2e/training-214.e2e.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { DIG_E2E_BASE: BASE = 'http://127.0.0.1:3214', DIG_E2E_DB: DBF, DIG_E2E_SHOTS: SHOTS = '/tmp', DIG_E2E_CHROME: exe, DIG_E2E_ADMIN: ADMIN } = process.env;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
let fails = 0;
const check = (name, ok, extra) => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(extra)}`}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/');
  const name = `camp214${Date.now() % 100000}`;
  await page.evaluate(n => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, email: `${n}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const ins = (species, edition, serial) => { const cu = crypto.randomUUID(), egg = crypto.randomUUID();
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid) VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?)`).run(egg, edition, species, serial, uid, uid, cu);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
      VALUES (?, 'real', 1, ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, egg, edition, species, serial, uid, uid); return cu; };
  const moss = ins('mousselin', 'parrains', 90001), lith = ins('lithor', 'parrains', 90003); ins('givrelutin', 'noel_2026', 90002);
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const give = (it, q) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = qty + excluded.qty').run(uid, it, q);
  const own = it => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
  const xp = cu => { const r = db.prepare('SELECT level, xp FROM creatures WHERE uuid = ?').get(cu); return `${r.level}/${r.xp}`; };
  const setXp = (cu, l, x) => db.prepare('UPDATE creatures SET level = ?, xp = ? WHERE uuid = ?').run(l, x, cu);
  give('pierre', 30); give('bois', 10);
  const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(500); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); };
  const over = sel => page.evaluate(s => [...document.querySelectorAll(`${s}, ${s} *`)].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth > 0 && !e.closest('.crx-scene, .vil-hero, canvas, .vil-scr-title, .vil-top')).map(e => e.className).slice(0, 4).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []), sel);
  const SIZES = [[320, 568, '320x568'], [320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
  const shots = async (n, sel, act, sizes = SIZES) => { for (const [w, h, tag] of sizes) {
    await page.setViewportSize({ width: w, height: h }); await pause(250);
    const o = await over(sel); check(`${n} ${tag} : aucun débordement horizontal`, o.length === 0, o);
    if (sel === '.vil-bscreen') check(`${n} ${tag} : titre entier`, await page.evaluate(() => { const e = document.querySelector('.vil-title'); return e.scrollWidth <= e.clientWidth + 1; }));
    if (act) { const r = await page.locator(act).first().evaluate(e => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: b.height, vh: innerHeight }; }); check(`${n} ${tag} : action visible sans défiler, ≥ 44 px`, r.top >= 0 && r.bottom <= r.vh && r.h >= 43, r); }
    else if (sel.startsWith('.cr')) { await page.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center' })); await pause(150); }
    await page.screenshot({ path: `${SHOTS}/camp214-${n}-${tag}.png` });
  } await page.setViewportSize({ width: 390, height: 844 }); await pause(150); };
  const village = async () => { await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(500); };
  const camp = async () => { await village(); await page.evaluate(() => DigVillage.goTo('camp_entrainement')); await page.waitForSelector('.vil-bscreen'); await pause(300); };
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText.replace(/\u00a0/g, ' '));
  const api = (p, b) => page.evaluate(async ([p, b]) => { const v = p.includes('/village') ? (await (await fetch('/api/village')).json()) : null;
    const r = await fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, ...(v ? { expectRev: v.rev } : {}), requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId }) }); const d = await r.json(); return { s: r.status, code: d.code }; }, [p, b]);
  const coins = v => page.evaluate(async v => { GameState.coins = v; Save.save(); await _syncToCloud(); }, v);
  const pocket = () => page.evaluate(() => Math.round(GameState.coins));
  const later = ms => { db.exec('DROP TRIGGER IF EXISTS trg_training_frozen'); db.prepare("UPDATE training_sessions SET started_ms = started_ms - ?, ready_ms = ready_ms - ? WHERE user_id = ? AND status = 'active'").run(ms, ms, uid); };

  // ── Construction et chantier ──
  await village(); await page.evaluate(() => DigVillage.goTo('camp_entrainement')); await pause(500); await coins(12_000);
  await village(); await page.evaluate(() => DigVillage.goTo('camp_entrainement')); await pause(500);
  const cat = await page.evaluate(() => document.getElementById('view-village').innerText);
  check('catalogue : camp présenté, durée du chantier annoncée', /Camp d'entraînement/.test(cat) && /⏱ 10 min(?! 00)/.test(cat), cat.slice(0, 500));
  await shots('catalogue', '#view-village', '.vil-cat-go');
  let r = await api('/api/village/build', { type: 'camp_entrainement', x: 16, y: 12 });
  check('construit : 8 bois, 25 pierres', r.s === 200 && own('bois') === 2 && own('pierre') === 5, [r, own('bois'), own('pierre')]);
  await camp(); check('chantier affiché, aucune séance possible', /Chantier/.test(await text()) && await page.locator('.vil-tn-act').count() === 0, await text()); await shots('chantier', '.vil-bscreen', null, SIZES.slice(0, 1));
  db.prepare("UPDATE village_buildings SET built_at = datetime(built_at, '-11 minutes') WHERE user_id = ? AND type = 'camp_entrainement'").run(uid);

  // ── Séance ──
  await camp(); await page.locator('.vil-tn-pic[aria-label^=Mousselin]').click(); await pause(200); let t = await text();
  check('trois Diglings, Niviko compris (#229), XP, gain et suite annoncés', await page.locator('.vil-tn-pic').count() === 3 && /0 \/ 20 XP/.test(t) && /\+10 XP/.test(t) && /Après : niveau 1, 10 \/ 20 XP/.test(t) && /Niveau 4 : \+1 bois par expédition/.test(t), t);
  await shots('choix', '.vil-bscreen', '.vil-tn-act');
  await page.locator('.vil-tn-prog').nth(1).click(); await pause(200); t = await text();
  check('longue séance : niveau atteint annoncé', /Après : niveau 2, 20 \/ 30 XP/.test(t), t);
  await page.locator('.vil-tn-prog').nth(0).click(); await pause(150);
  const before = await pocket(); await page.locator('.vil-tn-act').click(); await pause(200);
  check('confirmation : durée, prix, XP, conséquence', /Entraîner Mousselin : 1 h.*500.*\+10 XP.*Pas d'expédition/.test((await text()).replace(/\n/g, ' ')), await text());
  await shots('confirmation', '.vil-bscreen', null, SIZES.slice(0, 2));
  await page.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(800);
  check('double toucher : une séance, 500 pièces', db.prepare('SELECT COUNT(*) n FROM training_sessions WHERE user_id = ?').get(uid).n === 1 && before - await pocket() === 500, [before, await pocket()]);
  await shots('seance', '.vil-bscreen');
  r = await api('/api/village/training/start', { creatureUuid: lith, program: 'court' }); check('second appareil : camp occupé', r.code === 'train_busy', r);
  r = await api('/api/creatures/explore', { creatureUuid: moss, zoneId: 'lisiere' }); check('expédition refusée pendant la séance', r.code === 'in_training', r);

  // ── Fiche pendant la séance ──
  const card = async () => { await home(); await page.evaluate(() => switchView('collection')); await pause(400);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Diglings/.test(x.textContent) && x.offsetParent); b && b.click(); }); await page.waitForSelector('.cr-level'); await pause(500); };
  const cards = () => page.evaluate(() => [...document.querySelectorAll('.cr-creature')].filter(e => e.offsetParent).map(e => ({ n: e.querySelector('strong').textContent, lv: e.querySelector('.cr-level')?.innerText.replace(/\s+/g, ' ') ?? null, line: e.querySelector('.crx-level')?.textContent.replace(/\u00a0/g, ' ') ?? null, camp: e.querySelector('.crx-camp')?.textContent ?? null, go: e.querySelectorAll('.crx-go').length, sub: e.querySelector('.cr-sub').textContent })));
  await card(); let cs = await cards(); const by = n => cs.find(x => x.n === n);
  check('fiche : à l\'entraînement, départ remplacé ; l\'autre peut partir ; Niviko au niveau 1 (#229)', /S'entraîne au camp/.test(by('Mousselin').camp) && by('Mousselin').go === 0 && by('Lithor').go > 0 && /Niveau 1/.test(by('Niviko').lv), cs);
  await shots('fiche-seance', '.cr-level');
  later(3_660_000); await village(); await page.screenshot({ path: `${SHOTS}/camp214-carte-390.png` });
  await camp(); check('terminée hors ligne', /Séance terminée/.test(await text())); await shots('terminee', '.vil-bscreen', '.vil-tn-act');
  await page.locator('.vil-tn-act').dblclick().catch(() => {}); await page.waitForSelector('.vil-tn-gain'); await pause(500);
  check('double toucher : 10 XP une seule fois', xp(moss) === '1/10', xp(moss)); await shots('recue', '.vil-bscreen', null, SIZES.slice(1, 2));

  // ── Expédition : XP, niveau, bonus ──
  setXp(moss, 3, 85); await card(); cs = await cards();
  check('prévision : +5 XP au retour, pas de bonus de bois avant le niveau 4', by('Mousselin').line === '+5 XP au retour' && /Niveau 3 35 \/ 40 XP/.test(by('Mousselin').lv), cs);
  await shots('fiche', '.cr-level');
  const act = async (sel, twice) => { await page.evaluate(([s, tw]) => { const b = [...document.querySelectorAll('.cr-creature')].find(e => e.querySelector('strong').textContent === 'Mousselin').querySelector(s); b.click(); if (tw) b.click(); }, [sel, twice]); await pause(1000); };
  const back = () => { db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen'); db.prepare("UPDATE creature_explorations SET started_ms = started_ms - 1860000, ends_ms = ends_ms - 1860000 WHERE user_id = ? AND status = 'away'").run(uid); };
  await act('.crx-go', true); back(); await card(); await act('.crx-claim', true);
  check('retour : +5 XP une fois, niveau 4 annoncé', xp(moss) === '4/90' && /\+5 XP.*[Nn]iveau 4/.test(await page.evaluate(() => document.querySelector('#trips-recap .trp-xp')?.textContent)), [xp(moss), await page.evaluate(() => document.querySelector('#trips-recap .trp-xp')?.textContent)]);
  await shots('niveau', '#trips-recap .trp-xp'); await page.click('#trips-recap [data-k="main"]'); await page.waitForSelector('#trips-recap', { state: 'detached' });
  await card(); cs = await cards(); check('prévision : niveau 4 · +1 bois · +5 XP', by('Mousselin').line === 'Niveau 4 · +1 bois · +5 XP au retour', cs);
  db.prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(moss);
  await act('.crx-go'); const e = db.prepare("SELECT loot, params FROM creature_explorations WHERE user_id = ? AND status = 'away'").get(uid), w = own('bois');
  check('départ : bonus figé', JSON.parse(e.params).yield[0]?.flat.bois === 1 && JSON.parse(e.loot).bois >= 3, e); await shots('trajet', '.crx-live', null, SIZES.slice(0, 2));
  back(); await card(); await act('.crx-claim', true); await page.click('#trips-recap [data-k="main"]'); await page.waitForSelector('#trips-recap', { state: 'detached' }); check('bois crédité une fois, bonus compris', own('bois') - w === JSON.parse(e.loot).bois, [own('bois') - w, e.loot]);

  // ── Arrêt, langues ──
  await camp(); await page.locator('.vil-tn-pic[aria-label^=Lithor]').click(); await pause(150); await page.locator('.vil-tn-act').click(); await pause(150); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(700);
  await page.locator('.vil-tn-stop').click(); await pause(200); check('arrêt : perte annoncée', /XP est perdue.*pas rendues/.test(await text())); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(700);
  check('arrêté : aucune XP, camp libre', xp(lith) === '1/0' && await page.locator('.vil-tn-act').count() === 1, xp(lith));
  for (const lang of ['en', 'nl', 'es']) {
    await page.evaluate(l => localStorage.setItem('dig_lang', l), lang); await camp(); t = await text();
    check(`langue ${lang}`, { en: /After: level 1/, nl: /Daarna: niveau 1|Daarna: niveau 4/, es: /Después: nivel/ }[lang].test(t) || /After: level/.test(t) && lang === 'en', t);
    await shots(`choix-${lang}`, '.vil-bscreen', '.vil-tn-act', SIZES.slice(0, 1));
    await card(); await shots(`fiche-${lang}`, '.cr-level', null, SIZES.slice(0, 1));
  }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr'));
  setXp(moss, 10, 540); await card(); check('niveau maximum : dit, sans bouton', /Niveau maximum/.test((await cards()).find(x => x.n === 'Mousselin').lv) && !/S'entraîner/.test((await cards()).find(x => x.n === 'Mousselin').lv), await cards());

  // ── Panel ──
  if (ADMIN) {
    const ad = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); ad.on('pageerror', x => errors.push(`admin ${x.message}`));
    await ad.goto(BASE + '/admin/'); await ad.fill('#secret-input', ADMIN); await ad.click('#secret-btn'); await ad.waitForSelector('#admin-app:not(.hidden)');
    check('panel : refusé sans jeton admin', await ad.evaluate(async () => (await fetch('/api/admin/training')).status) === 401);
    await ad.evaluate(() => trainingAdminLoad()); await pause(500);
    check('panel : carte remplie', await ad.evaluate(() => document.querySelectorAll('#trn-fields input').length === 12 && document.querySelectorAll('#trn-rows input').length === 8 && /PUBLIC/.test(document.getElementById('trn-status').textContent)));
    // champ rempli après le chargement de l'onglet (sinon la carte est redessinée au même instant), réponse d'enregistrement attendue
    await Promise.all([ad.waitForResponse(x => x.url().endsWith('/api/admin/training')), ad.evaluate(() => { location.hash = '#village/levels'; })]); await pause(500);
    await ad.locator('#trn-rows input[data-k=minutes]').first().fill('45');
    await Promise.all([ad.waitForResponse(x => x.url().endsWith('/api/admin/training') && x.request().method() === 'PUT'), ad.click('#trn-save')]); await pause(300);
    check('panel : durée enregistrée', JSON.parse(db.prepare('SELECT data FROM training_settings').get()?.data ?? '{}').programs?.court.minutes === 45);
    await ad.locator('#trn-card').screenshot({ path: `${SHOTS}/camp214-panel.png` });
  }
  check('aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close(); console.log(fails ? `${fails} ÉCHEC(S)` : 'TOUT OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
