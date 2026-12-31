/**
 * Parcours Chromium #279 — climats, maladie et Pharmacie (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : climat dans Mes Diglings, Exploration et
 * Quotidien, risque avant l'envoi, retour malade, soin depuis la fiche de retour et la fiche du Digling, Pharmacie complète, essai rapide, 320 / 390 / tablette / PC, 5 langues, panel.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-279.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/climate-279.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const openTrial = require('./_trial-hub');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + String(extra).slice(0, 700) : ''}`); };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [820, 1180, 'tab'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push('pageerror ' + e.message); }); page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  await page.goto(BASE + '/'); const name = `clm${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty), own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const api = (m, u, b) => page.evaluate(async ([m, u, b]) => { const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, ...(b ? { body: JSON.stringify(b) } : {}) }); return { status: r.status, data: await r.json() }; }, [m, u, b]);
  const clm = (await api('GET', '/api/climate')).data.climate; check('climat du jour ouvert à un nouveau compte', !!clm?.today, JSON.stringify(clm)); results.push(`INFO climat : ${clm.today.names.fr} (${clm.today.type.id}), demain ${clm.tomorrow.names.fr}`);
  const sp = t => db.prepare("SELECT id FROM creature_species WHERE type_id = ? AND status = 'active' LIMIT 1").get(t)?.id, frag = sp(clm.today.type.id), solid = sp(clm.today.type.id === 'nature' ? 'glace' : 'nature'); check('espèce fragile trouvée', !!frag);
  let serial = 500; const pet = species => { const id = crypto.randomUUID(); db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(id, crypto.randomUUID(), species, serial++, uid, uid); return id; };
  const A = pet(frag), B = pet(solid), C = pet(frag);
  const boot = async (view = 'dig') => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(400); await page.evaluate(v => switchView(v), view); await pause(700); };
  const shots = async (n, box, seen = null) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(250);
      const bad = await page.evaluate(b => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(`${b} *`)].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => r.right - innerWidth)].some(x => x > 1), box); check(`${n} ${tag} : aucun débordement`, !bad);
      if (seen && await page.locator(seen).count()) check(`${n} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, seen));
      await page.screenshot({ path: `${SHOTS}/p279-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  /** Fait rentrer la sortie en cours, avec une maladie certaine ou non. */
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');   // base de TEST : l'attente est simulée en avançant l'échéance
  const land = (id, bp) => { const e = db.prepare("SELECT id, params FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(id), p = JSON.parse(e.params), frozen = JSON.parse(e.params); if (p.climate && bp != null) p.climate = { ...p.climate, bp, heal: 120 }; const t = Date.now(); db.prepare('UPDATE creature_explorations SET params = ?, started_ms = ?, ends_ms = ? WHERE id = ?').run(JSON.stringify(p), t - 1_801_000, t - 1000, e.id); return frozen; };
  const explore = async () => { await page.evaluate(() => DigAdventures.open()); await page.waitForSelector('.dst-tabs'); await pause(400); }, X = () => page.innerText('#adventures-modal');

  // Exploration : climat, protection, puis vrai risque avant l'envoi
  await boot(); await explore(); check('Exploration : climat et type fragile', (await X()).includes(clm.today.names.fr) && /Type fragile/.test(await page.locator('#adventures-modal .clm-now').getAttribute('aria-label')), await X());
  await page.locator('#adventures-modal .clm-now').click(); await pause(300); check('détail : protection, guérison, demain', /3 prochaines sorties/.test(await X()) && /2 h/.test(await X()) && (await X()).includes(clm.tomorrow.names.fr) && /Change dans/.test(await X()), await X()); await shots('climat-ouvert', '#adventures-modal'); await page.locator('#adventures-modal .clm-now').click();
  await page.evaluate(() => DigAdventures.close()); const t0 = Date.now();
  for (let i = 0; i < 3; i++) db.prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params, status, claimed_ms) SELECT ?, ?, ?, 0, 'lisiere', ?, ?, 10, '{}', '{\"mode\":\"normal\"}', 'claimed', ?").run(crypto.randomUUID(), uid, B, t0 - 9e6, t0 - 7e6, t0 - 7e6);
  await explore(); await page.locator('#adventures-modal .dst-card').first().click(); await pause(300); await page.locator('.dst-choose').click(); await pause(400);
  check('choix : risque affiché sur le seul type fragile', await page.locator('.clm-risk').count() === 2, await X()); await page.locator(`[data-k="dig-${A}"]`).click(); await pause(300); check('avant l\'envoi : risque réel', /\d(,\d)?\s%\s+de risque de rentrer malade/.test(await X()), await X()); await shots('envoi', '#adventures-modal', '[data-k="send"]');
  await page.locator(`[data-k="dig-${B}"]`).click(); await pause(200); await page.locator('[data-k="send"]').click(); await pause(900); check('les deux sont partis', db.prepare("SELECT COUNT(*) n FROM creature_explorations WHERE user_id = ? AND status = 'away'").get(uid).n === 2);
  const froze = land(A, 10_000); land(B, null); check('risque figé au départ', froze.climate?.id === clm.today.id && froze.climate.bp > 300 && froze.climate.bp < 600, JSON.stringify(froze.climate));

  // Retour : malade, butin complet, remède manquant puis soin
  await boot(); await page.evaluate(() => DigTrips.refresh().then(() => DigTrips.open())); await page.waitForSelector('#trips-recap'); await page.locator('#trips-recap [data-k="main"]').click(); await pause(1200);
  const R = () => page.innerText('#trips-recap'); check('retour : malade, butin gardé, remède nommé', /Rentré malade/.test(await R()) && /Butin|XP/.test(await R()) && /Préparer un remède/.test(await R()), await R()); await shots('retour-malade', '#trips-recap');
  const ill = db.prepare('SELECT * FROM climate_rolls WHERE creature_uuid = ? AND sick = 1').get(A); check('une maladie enregistrée', ill?.climate === clm.today.id);
  const health = (await api('GET', '/api/creatures')).data.creatures?.find(c => c.uuid === A)?.health, rem = health?.sick?.remedy?.id; check('remède connu', !!rem, JSON.stringify(health));
  await page.evaluate(() => document.querySelector('#trips-recap .wc-close').click()); await pause(400);

  // Mes Diglings : filtre, fiche, soin
  await page.evaluate(() => { switchView('collection'); }); await pause(400); const tab = page.locator('[data-tab="creatures"], #inv-tab-creatures, [data-inv="creatures"]').first(); if (await tab.count()) await tab.click(); await pause(900);
  if (!await page.locator('.dgg').count()) { await boot('village'); await page.evaluate(() => DigVillage.goTo('maison')); await pause(500); await page.locator('.vil-bscreen button', { hasText: /Diglings/ }).first().click(); await pause(800); }
  check('galerie : climat et état malade', await page.locator('.clm').count() >= 1 && await page.locator('.dgg-chip.is-sick').count() === 1 && await page.locator('.dgc-state.is-sick').count() === 1); await shots('galerie', '.dgg'); await page.screenshot({ path: `${SHOTS}/p279-galerie-390.png` });
  await page.locator(`.dgc[data-uuid="${A}"]`).click(); await pause(600); const S = () => page.innerText('.dgs'); check('fiche : maladie, guérison seule, résistance', /guérit seul dans (1 h|2 h|1\s?h)/.test(await S()) && /Résistance aux maladies/.test(await S()) && /Préparer un remède/.test(await S()), await S()); await shots('fiche-malade', '.dgs');
  put(rem, 2); await page.evaluate(() => DigCreatures.reload()); await pause(900); await page.screenshot({ path: `${SHOTS}/p279-soigner-390.png` }); check('fiche : soigner', await page.locator('.dgs .clm-go', { hasText: 'Soigner' }).count() === 1, await S());
  await page.evaluate(() => { const b = document.querySelector('.dgs .clm-go'); b.click(); b.click(); }); await pause(500); await page.screenshot({ path: `${SHOTS}/p279-gueri-390.png` }); await pause(1600); check('soigné : un seul remède, plus de blocage', own(rem) === 1 && !/guérit seul/.test(await S()) && await page.locator('.clm-care').count() === 0, `${own(rem)} ${await S()}`); check('fiche : plus de risque aujourd\'hui', /Déjà malade aujourd'hui/.test(await S()), await S());

  // Quotidien
  await boot('daily'); await pause(1200); check('Quotidien : climat', await page.locator('#daily-climate .clm').count() === 1 && (await page.innerText('#daily-climate')).includes(clm.today.names.fr)); await shots('quotidien', '#daily-climate');

  // Pharmacie
  await boot('village'); await page.evaluate(() => DigVillage.goTo('pharmacie')); await pause(900); await page.screenshot({ path: `${SHOTS}/p279-catalogue-390.png` }); check('catalogue : Pharmacie proposée', /Pharmacie/.test(await page.innerText('body')));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'pharmacie', 16, 12, 2, 2)").run(uid); for (const [k, q] of [['herbes', 2], ['argile', 5], ['roseau', 2], ['charbon', 2], ['baies', 2]]) put(k, q);
  const open = async () => { await boot('village'); await page.evaluate(() => DigVillage.goTo('pharmacie')); await page.waitForSelector('.vil-bscreen'); await pause(600); }, text = () => page.innerText('.vil-bscreen');
  await open(); check('trois remèdes, stocks', await page.locator('.vil-ph').count() === 3 && /En stock : 0 \/ 5/.test(await text()), await text()); check('aucun mot bêta', !/bêta|\bTEST\b/i.test(await text())); await shots('pharmacie', '.vil-bscreen', '.vil-ph-act');
  const which = await page.evaluate(() => [...document.querySelectorAll('.vil-ph')].findIndex(b => b.getAttribute('aria-pressed') === 'true')), id = ['baume_tempere', 'sirop_rosee', 'onguent_pierre'][which], had = own(id);
  await page.locator('.vil-ph-act').click(); await pause(300); check('confirmation avant débit', /Préparer .*10 min/s.test(await page.innerText('.vil-confirm'))); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(1000); check('préparation en cours', /Préparation/.test(await text()), await text()); await shots('preparation', '.vil-bscreen');
  db.prepare('UPDATE pharmacy_batches SET started_ms = started_ms - 600000, ready_ms = ready_ms - 600000 WHERE user_id = ?').run(uid); await boot('village'); await page.screenshot({ path: `${SHOTS}/p279-carte-390.png` }); await open(); check('remède prêt', /Remède prêt/.test(await text()), await text()); await shots('pret', '.vil-bscreen', '.vil-ph-act');
  await page.evaluate(() => { const b = document.querySelector('.vil-ph-act'); b.click(); b.click(); }); await pause(1100); check('double appui : un seul remède', own(id) === had + 1, own(id));
  for (const [l, re] of [['en', /In stock/], ['nl', /In voorraad/], ['es', /En reserva/], ['it', /In riserva/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await page.setViewportSize({ width: 320, height: 640 }); await open(); check(`langue ${l}`, re.test(await text()) && !/p_[a-z]+|\{/.test(await text()), await text()); await page.screenshot({ path: `${SHOTS}/p279-${l}-320.png` }); }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await page.setViewportSize({ width: 390, height: 844 }); await boot();

  // Essai rapide : rien de réel
  const real = () => JSON.stringify(['inventory_stock', 'climate_rolls', 'pharmacy_batches', 'creatures', 'creature_explorations'].map(t => db.prepare(`SELECT * FROM ${t}`).all())), before = real(), t1 = Date.now(), box = () => page.innerText('.fyd-box');
  await openTrial(page, 'climate_trial'); await page.waitForSelector('.fyd-pic'); await shots('essai', '.fyd-box', '.fyd-box [data-k="main"]'); let sick = false;
  for (let i = 0; i < 160 && !/Nouveau jour/.test(await box()); i++) { if (!sick && /Malade :/.test(await box())) { sick = true; await page.screenshot({ path: `${SHOTS}/p279-essai-malade-390.png` }); } const b = page.locator('.fyd-box [data-k="main"]:not([disabled])'); if (await b.count()) await b.first().click({ timeout: 1000 }).catch(() => {}); await pause(250); }
  check('essai : malade, soigné, nouveau jour', sick && /Nouveau jour/.test(await box()), await box()); check('essai : rien de réel', real() === before); results.push(`INFO essai : ${Math.round((Date.now() - t1) / 1000)} s`); await shots('essai-fin', '.fyd-box');

  // Panel
  if (process.env.DIG_E2E_ADMIN) {
    const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); adm.on('pageerror', e => errors.push('admin ' + e.message));
    await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn'); await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#creatures/climate'; }); await adm.waitForSelector('#clm-rows tr'); const msg = () => adm.innerText('#clm-msg');
    await adm.locator('#clm-card').scrollIntoViewIfNeeded(); const pct = await adm.inputValue('#clm-basePct') === '5' ? 4 : 5; await adm.fill('#clm-basePct', String(pct)); await adm.click('#clm-save'); await pause(700); check('panel : réglage enregistré', /enregistrés/.test(await msg()) && JSON.parse(db.prepare('SELECT data FROM climate_settings').get().data).basePct === pct, await msg());
    await adm.locator('.clm-recipe').first().fill('graine_ble=1'); await adm.click('#clm-save'); await pause(700); check('panel : graine refusée', /refusé/.test(await msg()), await msg()); await adm.evaluate(() => document.querySelectorAll('#clm-card details').forEach(d => { d.open = true; })); await adm.locator('#clm-card').screenshot({ path: `${SHOTS}/p279-panel.png` });
  }
  void C; check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 600)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
