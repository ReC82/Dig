/**
 * Parcours Chromium #283 — bienfaits du climat (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : climat imposé dans la base, carte du village, Quotidien,
 * récolte, découverte, culture et puits avec la durée réelle « x au lieu de y », jour changé pendant l'affichage, 320 / 390 / PC, cinq langues, panel.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-283.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/climate-283.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + String(extra).slice(0, 600) : ''}`); };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [768, 1024, 'tab'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push('pageerror ' + e.message); }); page.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  /** Climat du jour imposé dans la base de TEST (le panel, lui, ne change jamais le jour en cours). */
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
  const sky = id => { const r = db.prepare('SELECT data FROM climate_settings WHERE id = 1').get(), d = { ...(r ? JSON.parse(r.data) : {}), calendar: { [today]: id } }; db.prepare('INSERT INTO climate_settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(JSON.stringify(d)); };
  sky('gel');
  await page.goto(BASE + '/'); const name = `wx${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const [t, x, w] of [['maison', 12, 4], ['puits', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, w, w);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty), own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  for (const [k, q] of [['graine_ble', 3], ['graine_givretille', 2], ['graine_roseau', 1], ['seau_eau', 3]]) put(k, q);
  const sp = t => db.prepare("SELECT id FROM creature_species WHERE type_id = ? AND status = 'active' LIMIT 1").get(t)?.id;
  let serial = 900; const pet = t => { const id = crypto.randomUUID(); db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(id, crypto.randomUUID(), sp(t), serial++, uid, uid); return id; };
  const ice = pet('glace'), ice2 = pet('glace'), ice3 = pet('glace'), fire = pet('feu');
  const boot = async (view = 'dig') => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(300); await page.evaluate(v => switchView(v), view); await pause(600); };
  const shots = async (n, box, seen = null) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(180);
      const bad = await page.evaluate(b => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(`${b} *`)].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => r.right - innerWidth)].some(x => x > 1), box); check(`${n} ${tag} : aucun débordement`, !bad);
      if (seen) check(`${n} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; }, seen));
      await page.screenshot({ path: `${SHOTS}/p283-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(120);
  };
  const last = id => { const e = db.prepare('SELECT * FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC').get(id); return e && { ms: e.ends_ms - e.started_ms, p: JSON.parse(e.params) }; };
  const plain = t => t.replace(/[\u00a0\u202f]/g, ' '), X = async () => plain(await page.innerText('#adventures-modal')), explore = async () => { await page.evaluate(() => DigAdventures.open()); await page.waitForSelector('.dst-tabs'); await pause(300); };

  // Carte du village, feuille du climat, Quotidien
  await boot('village'); check('carte : bouton du climat', await page.locator('.vil-sky').count() === 1); await shots('carte', '.vil-over'); await page.locator('.vil-sky').click(); await pause(300);
  const V = async () => plain(await page.innerText('body')); check('climat : bienfaits et gêne en mots, demain', /Récoltes · .*Glace : −15\s%/.test(await V()) && /Puits : \+20\s%/.test(await V()) && /Plantes de givre/.test(await V()) && /Demain/.test(await V()), await V()); await shots('climat', '.clm');
  await boot('daily'); await pause(800); check('Quotidien : pastilles', await page.locator('#daily-climate .clm-now .clm-chip').count() === 5, await page.innerText('#daily-climate')); await shots('quotidien', '#daily-climate');

  // Récolte
  await boot(); await explore(); await page.locator('#adventures-modal .dst-card').first().click(); await pause(300); check('lieu : bienfait du jour', /Récoltes · .*Glace : −15/.test(await X()), await X()); await shots('lieu', '#adventures-modal', '.dst-choose'); await page.locator('.dst-choose').click(); await pause(300);
  check('choix : rappel sur les seuls Diglings Glace', await page.locator('.clm-day').count() === 3); await page.locator(`[data-k="dig-${ice}"]`).click(); await pause(200); check('avant l\'envoi : durée réelle et normale', /25 min( \d+ s)? au lieu de 29 min \d+ s/.test(await X()), await X()); await shots('envoi', '#adventures-modal', '[data-k="send"]');
  await page.locator(`[data-k="dig-${fire}"]`).click(); await pause(200); check('sélection mêlée : combien en profitent', /plus rapide pour 1 sur 2/.test(await X()), await X()); const said = await page.innerText('[data-k="send"]'); await page.locator('[data-k="send"]').click(); await pause(800);
  check('récolte : climat figé pour la Glace seule', last(ice)?.p.weather?.pct === -15 && last(ice).ms < last(ice).p.weather.plainMs && !last(fire)?.p.weather, JSON.stringify([last(ice), said]));

  // Le climat change pendant que l'écran est ouvert
  await page.evaluate(() => DigAdventures.close()); await explore(); await page.locator('[data-k="tab-adv"]').click(); await pause(200); await page.locator('#adventures-modal [data-k="main"]').click(); await pause(300); await page.locator(`[data-k="dig-${ice2}"]`).click(); await pause(200); check('découverte : 1 h 42 au lieu de 2 h', /1 h 42 min au lieu de 2 h/.test(await X()), await X()); await shots('decouverte', '#adventures-modal', '[data-k="send"]');
  sky('calme'); await page.locator('[data-k="send"]').click(); await pause(700); check('climat changé : prévenu, rien de parti', /Le climat vient de changer/.test(await X()) && !last(ice2), await X()); await page.screenshot({ path: `${SHOTS}/p283-change-390.png` });
  if (!await page.locator(`[data-k="dig-${ice2}"][aria-pressed="true"]`).count()) await page.locator(`[data-k="dig-${ice2}"]`).click(); await pause(200); check('nouvelle durée affichée', /1 h 48 min au lieu de 2 h/.test(await X()), await X()); await page.locator('[data-k="send"]').click(); await pause(700); check('découverte partie sous le nouveau climat', last(ice2)?.ms === 108 * 60_000, JSON.stringify(last(ice2)));
  await page.evaluate(() => DigAdventures.close()); sky('gel');


  // Fiche du Digling, puis historique des sorties
  await boot('collection'); await page.locator('#coll-tab-creatures').click(); await page.waitForSelector('.dgc'); await page.locator(`.dgc[data-uuid="${ice3}"]`).click(); await page.waitForSelector('.dgs-tab'); let sheet = '';
  for (const t of await page.locator('.dgs-tab').evaluateAll(l => l.map(x => x.dataset.t))) { await page.locator(`.dgs-tab[data-t="${t}"]`).click(); await pause(150); const s = plain(await page.innerText('.dgs')); if (/au lieu de/.test(s)) { sheet = s; await shots('fiche', '.dgs'); break; } } check('fiche : durée du jour face à la normale', /25 min( \d+ s)? au lieu de 29 min/.test(sheet), plain(await page.innerText('.dgs')));

  // Culture et puits
  await boot('village'); await page.locator('.vil-crops-open').click(); await pause(300); check('cultures : climat en tête', await page.locator('.vil-sheet .clm').count() === 1); await shots('cultures', '.vil-sheet');
  await page.locator('.vil-sheet .vil-btn-primary', { hasText: /Planter/ }).first().click(); await pause(300); const txt = async l => plain(await l.innerText()), li = page.locator('.vil-crop-list li', { hasText: 'givretille' }).first(); check('graine : famille et durée du jour', /Plantes de givre/.test(await txt(li)) && /20 h 24 min au lieu de 24 h/.test(await txt(li)), await li.innerText()); check('autre famille : durée normale', !/au lieu de/.test(await page.locator('.vil-crop-list li', { hasText: 'blé' }).first().innerText())); await shots('graines', '.vil-sheet');
  await li.locator('button').click(); await pause(200); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(800); const crop = db.prepare('SELECT * FROM village_crops WHERE user_id = ? ORDER BY id DESC').get(uid); check('culture : durée figée', crop?.duration_ms === 1224 * 60_000, JSON.stringify(crop));
  await boot('village'); await page.evaluate(() => DigVillage.goTo('puits')); await page.waitForSelector('.vil-well-act'); await pause(400); const S = async () => plain(await page.innerText('.vil-bscreen')); check('puits : plus long, dit avant', /36 min au lieu de 30 min/.test(await S()), await S()); await shots('puits', '.vil-bscreen', '.vil-well-act');
  sky('maree'); await page.locator('.vil-well-act').click(); await pause(700); check('puits : climat changé, aucun seau descendu', /Le climat vient de changer/.test(await page.innerText('body')) && !db.prepare('SELECT 1 FROM village_wells WHERE user_id = ?').get(uid)); check('puits : 24 min', /24 min au lieu de 30 min/.test(await S()), await S()); await page.locator('.vil-well-act').click(); await pause(900); const w = db.prepare('SELECT * FROM village_wells WHERE user_id = ?').get(uid); check('puits : échéance figée à 24 min', w && w.ready_ms - w.started_ms === 24 * 60_000);
  void own;

  // Langues
  sky('gel'); await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of [['en', /Gathering · .*Ice: −15/], ['nl', /Verzamelen · .*: −15/], ['es', /Recolección · .*: −15/], ['it', /Raccolta · .*Ghiaccio: −15/]]) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await boot('village'); await page.locator('.vil-sky').click(); await pause(300); const t = await page.innerText('.clm'); check(`langue ${l}`, re.test(t) && !/fx_|\{/.test(t), t); check(`langue ${l} : aucun débordement`, !await page.evaluate(() => [...document.querySelectorAll('.clm *')].some(e => e.getBoundingClientRect().right > innerWidth + 1))); await page.screenshot({ path: `${SHOTS}/p283-${l}-320.png` }); }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr'));

  // Panel
  if (process.env.DIG_E2E_ADMIN) {
    const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); adm.on('pageerror', e => errors.push('admin ' + e.message));
    await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn'); await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#creatures/climate'; }); await adm.waitForSelector('#clm-fx tr', { state: 'attached' }); const msg = () => adm.innerText('#clm-msg'), cfg = () => JSON.parse(db.prepare('SELECT data FROM climate_settings').get().data);
    await adm.evaluate(() => { document.getElementById('clm-fx-fold').open = true; }); check('panel : aperçu des durées', /30 min → 25 min 30 s/.test(await adm.innerText('#clm-fx')), await adm.innerText('#clm-fx')); const first = adm.locator('#clm-fx .clm-pct').first();
    await first.fill('-12'); await adm.uncheck('#clm-banes'); await adm.click('#clm-save'); await pause(600); check('panel : effet et interrupteur enregistrés', /enregistrés/.test(await msg()) && cfg().effects.fournaise[0].pct === -12 && cfg().banes === false && cfg().risk === true, await msg());
    await adm.locator('#clm-fx .clm-pct').first().fill('-40'); await adm.click('#clm-save'); await pause(600); check('panel : hors bornes refusé', /−20 et \+20/.test(await msg()) && cfg().effects.fournaise[0].pct === -12, await msg()); await adm.evaluate(() => { document.getElementById('clm-fx-fold').open = true; }); await adm.locator('#clm-card').screenshot({ path: `${SHOTS}/p283-panel.png` });
  }
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.message.slice(0, 600)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
