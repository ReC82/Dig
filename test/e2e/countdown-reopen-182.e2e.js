/**
 * Parcours Chromium #182 — compteur de fabrication à la réouverture (clé puis planches) : Atelier → Village → Atelier plusieurs fois, F5, second appareil,
 * retour après l'échéance, double récupération, texte français du coffre. Serveur de TEST, base neuve, durées réelles (l'heure du lot est avancée en base).
 * DIG_E2E_OLD=<ancien village.js> : rejoue d'abord le défaut avec l'ancien fichier.
 *
 *   RATE_PROFILE_MAX=600 DB_FILE=test-182.sqlite PORT=3182 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3182 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/countdown-reopen-182.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3182', DBF = process.env.DIG_E2E_DB, OLD = process.env.DIG_E2E_OLD;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };

(async () => {
  const db = new Database(DBF), errors = [];
  db.prepare("UPDATE preview_features SET mode = 'public', private_ids = '[]' WHERE feature_key IN ('smelting', 'chest_keys')").run();
  const browser = await chromium.launch({ executablePath: EXE });
  const device = async (state, w = 390, h = 844) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', storageState: state });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
    const page = await ctx.newPage(); page.setDefaultTimeout(10_000);
    page.on('pageerror', e => errors.push(e.message));
    return { ctx, page };
  };
  const { ctx, page } = await device();
  await page.goto(BASE + '/');
  const name = `cpt${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  for (const [t, x, s] of [['maison', 12, 4], ['artisanat', 16, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, s, s);
  for (const [i, q] of [['lingot_fer', 5], ['pierre', 40], ['bois', 20]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, i, q);
  const own = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
  const keys = () => db.prepare("SELECT qty FROM chest_key_stock WHERE scope = 'real' AND user_id = ? AND item = 'cle_commun'").get(uid)?.qty ?? 0;
  const job = () => db.prepare('SELECT * FROM chest_key_crafts WHERE user_id = ? ORDER BY id DESC').get(uid);
  const age = ms => db.prepare('UPDATE chest_key_crafts SET started_ms = started_ms - ?, ready_ms = ready_ms - ? WHERE user_id = ? AND collected_ms IS NULL').run(ms, ms, uid);
  const map = async p => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.waitForFunction(() => DigVillage.isAllowed()); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(300); };
  const enter = async p => { await p.evaluate(() => DigVillage.goTo(DigKeys.workshop())); await p.waitForSelector('.vil-bscreen'); };
  const leave = async p => { await p.evaluate(() => DigVillage.goUp()); await p.waitForSelector('.vil-bscreen', { state: 'detached' }); };
  const read = async p => {
    const s = await p.locator('.vil-works-txt').first().innerText(), m = s.match(/(?:(\d+)\s*min)?\s*(?:(\d+)\s*s)?\s*$/);
    return { s, shown: (+m[1] || 0) * 60 + (+m[2] || 0), real: (job().ready_ms - Date.now()) / 1000 };
  };
  const near = r => Math.abs(r.shown - r.real) <= 1.6;
  const start = async (p, i) => { await enter(p); await p.locator('.vil-key').nth(i).click(); await p.locator('.vil-key-act').click(); await p.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await p.waitForSelector('.vil-works-txt'); };
  /** Trois allers-retours sans rechargement ; renvoie les lectures. */
  const trips = async p => {
    const out = [await read(p)];
    for (let i = 0; i < 3; i++) { await leave(p); await pause(3500); await enter(p); out.push(await read(p)); }
    return out;
  };
  const log = rs => rs.map(r => `${r.shown}s/serveur ${r.real.toFixed(1)}s`).join(' ; ');

  if (OLD) {
    await page.route(/\/js\/village\.js/, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(OLD, 'utf8') }));
    await map(page); await start(page, 0);
    const end = job().ready_ms, rs = await trips(page);
    check('AVANT : défaut reproduit, le compteur remonte', !near(rs[3]), log(rs));
    check('AVANT : échéance du serveur inchangée', job().ready_ms === end);
    await page.unroute(/\/js\/village\.js/);
    age(400_000); await map(page); await enter(page); await page.locator('.vil-key-act').click(); await pause(700);
    db.prepare("UPDATE inventory_stock SET qty = 5 WHERE user_id = ? AND item = 'lingot_fer'").run(uid);
    db.prepare("UPDATE inventory_stock SET qty = 40 WHERE user_id = ? AND item = 'pierre'").run(uid);
  }
  await map(page);
  for (const [label, idx, min] of [['clé', 0, 5], ['planches', 3, 10]]) {
    const before = [own('lingot_fer'), own('pierre'), own('bois')];
    await start(page, idx);
    const j = job(), end = j.ready_ms;
    check(`${label} : durée nominale ${min} min, un seul débit malgré le double clic`, end - j.started_ms === min * 60_000 && (idx ? own('bois') === before[2] - 2 : own('lingot_fer') === before[0] - 1 && own('pierre') === before[1] - 5));
    const rs = await trips(page);
    check(`${label} : trois allers-retours, le compteur suit le serveur`, rs.every(near) && rs.every((r, i) => !i || r.shown < rs[i - 1].shown), log(rs));
    for (const [w, h, t] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) { await page.setViewportSize({ width: w, height: h }); await pause(250); await page.screenshot({ path: `${SHOTS}/compteur182-${idx}-${t}.png` }); check(`${label} ${t} : aucun débordement`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))); }
    await page.setViewportSize({ width: 390, height: 844 });
    await map(page); await enter(page); const f5 = await read(page);
    check(`${label} : après F5`, near(f5) && f5.shown < rs[3].shown, log([f5]));
    const two = await device(await ctx.storageState(), 1280, 900);
    await map(two.page); await enter(two.page); const o = await read(two.page);
    check(`${label} : second appareil`, near(o), log([o]));
    check(`${label} : échéance du serveur jamais modifiée`, job().ready_ms === end && job().id === j.id, new Date(end).toISOString());
    // Échéance atteinte pendant que le joueur est sur la carte : l'horloge de la page avance, sans rechargement
    await leave(page); const jump = end - Date.now() + 1500; age(jump);
    await page.evaluate(ms => { const n = Date.now.bind(Date); Date.now = () => n() + ms; }, jump);
    await enter(page);
    check(`${label} : retour après la fin, prêt tout de suite`, await page.locator('.vil-smelt-ready').isVisible() && await page.locator('.vil-works-txt').count() === 0);
    const had = idx ? own('planche_bois') : keys();
    await map(two.page); await enter(two.page);
    await Promise.all([page, two.page].map(p => p.locator('.vil-key-act').dblclick({ timeout: 4000 }).catch(() => {}))); await pause(900);
    check(`${label} : deux appareils et doubles clics, une seule récupération`, (idx ? own('planche_bois') : keys()) === had + j.qty && !!job().collected_ms);
    await two.ctx.close(); await map(page);
  }
  const titles = await page.evaluate(() => { const out = {}; for (const l of ['fr', 'en', 'nl', 'es']) { I18n.setLang(l); showChestPopup(Blocks.byId('vieille_caisse'), { type: 'coins', amount: 1 }, { late: true }); out[l] = document.querySelector('#chest-modal h2, #chest-modal [id*=title]').textContent; } I18n.setLang('fr'); return out; });
  check('titre du coffre accordé en français', titles.fr === 'Vieille caisse ouverte !', JSON.stringify(titles));
  check('aucune erreur de page', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(results.join('\n')); const ko = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`${results.length - ko}/${results.length}`); process.exit(ko ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
