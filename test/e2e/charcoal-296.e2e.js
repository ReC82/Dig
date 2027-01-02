/**
 * Parcours Chromium réel #296 — Four à charbon : page de la Scierie, quantité d'un tap, lot allumé pendant des planches, sortie une par une, récupération partielle, autel, double tap,
 * bois manquant, carte (four et fumée), panel. Serveur de TEST seulement ; 320 FR · 390 ES · PC EN · 320 NL en parallèle. Les attentes sont avancées dans la base de test.
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/charcoal-296.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang) => {
    const touch = w < 800, id = `${w}-${lang}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (location.protocol === 'about:') return; localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /altar|sawmill|charcoal|assets|village/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const V = '.vil-bscreen', shot = n => p.screenshot({ path: `${SHOTS}/296-${id}-${n}.png` });
    const fits = async n => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(); if (!x) return `absent ${b}`; const seen = [...x.querySelectorAll('button, li, p, b, span')].filter(e => e.offsetHeight), bad = seen.filter(e => e.offsetWidth > 1 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 30)}`);
      const low = [...x.querySelectorAll('.vil-saw-tabs button, .vil-oven-picks button, .vil-alch-row button, .vil-oven-take, .vil-altar-go')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\b(charcoal|sawmill|altar)_/.test(x.innerText) ? x.innerText : ''; }, V); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const above = async (n, s) => { const b = await p.locator(`${V} ${s}`).first().boundingBox(); check(`${id} ${n} visible sans défiler`, !!b && b.y + b.height <= h, JSON.stringify(b)); };
    const press = async s => { const l = p.locator(`${V} ${s}`).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const user = `c296_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, have = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, a, b] of [['maison', 12, 12, 4, 4], ['scierie', 16, 13, 2, 1], ['autel_bois', 17, 15, 1, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, a, b);
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'bois', 52)").run(uid);
    const ready = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(700); };
    const go = async t => { await ready(); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(x => DigVillage.goTo(x), t); await pause(500); };
    const batch = () => db.prepare('SELECT * FROM charcoal_batches WHERE user_id = ? ORDER BY id DESC').get(uid), skip = ms => db.prepare('UPDATE charcoal_batches SET started_ms = started_ms - ?, ready_ms = ready_ms - ? WHERE user_id = ? AND collected_ms IS NULL').run(ms, ms, uid);
    const coins = () => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coins;
    await ready(); await pause(1500); await p.goto('about:blank'); await pause(400); db.prepare("INSERT INTO user_saves (user_id, data) SELECT ?, '{}' WHERE NOT EXISTS (SELECT 1 FROM user_saves WHERE user_id = ?)").run(uid, uid); db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', 900000, '$.coinsCents', 90000000) WHERE user_id = ?").run(uid);
    // Planches d'abord, puis le four, sans attendre
    await go('scierie'); await p.waitForSelector(`${V} .vil-saw-tabs`); await fits('atelier'); await shot('01-atelier'); await press('.vil-saw-act'); await p.locator('.vil-confirm .vil-btn-primary').click(); await p.waitForSelector(`${V} .vil-altar-go`); await pause(600);
    await press('.vil-saw-tabs [data-tab="oven"]'); await p.waitForSelector(`${V} .vil-oven-go`); await pause(400); check(`${id} planches en cours signalées`, /⏳/.test(await p.innerText(`${V} .vil-saw-tabs [data-tab="saw"]`))); await fits('four au repos'); await above('bouton Allumer', '.vil-oven-go'); await shot('02-four');
    check(`${id} produit nommé`, /5 × \S*(charbon|carbón|coal|steenkool)/i.test(await p.innerText(`${V} .vil-smelt-gives`)), await p.innerText(`${V} .vil-smelt-gives`)); check(`${id} pages côte à côte`, await p.locator(`${V} .vil-saw-tabs button`).evaluateAll(([a, b]) => a.offsetTop === b.offsetTop)); check(`${id} quantités d'un tap`, (await p.locator(`${V} .vil-oven-picks button`).evaluateAll(l => l.map(b => b.dataset.pick).join())) === '1,5,10,16'); await press('.vil-oven-picks [data-pick="10"]'); await press('.vil-oven-go'); await p.waitForSelector('.vil-confirm'); await shot('03-confirmer');
    check(`${id} coût et durée confirmés`, /30/.test(await p.innerText('.vil-confirm')) && /1 h 20/.test(await p.innerText('.vil-confirm')), await p.innerText('.vil-confirm')); await p.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await p.waitForSelector(`${V} .vil-oven-out`); await pause(900);
    check(`${id} bois débité une fois, aucun charbon encore`, have('bois') === 20 && have('charbon') === 0 && batch().qty === 10, `${have('bois')}`); check(`${id} rien à récupérer`, await p.locator(`${V} .vil-oven-take`).isHidden()); await fits('en cuisson'); await shot('04-cuisson');
    // Trois unités sorties, la quatrième sort à l'écran
    await p.goto('about:blank'); skip(4 * 480_000 - 7_000 - (Date.now() - batch().started_ms)); await go('scierie'); await press('.vil-saw-tabs [data-tab="oven"]'); await p.waitForSelector(`${V} .vil-oven-take:not([hidden])`); await pause(6500); check(`${id} sortie en direct`, /4/.test(await p.innerText(`${V} .vil-oven-take`)), await p.innerText(`${V} .vil-oven-take`)); await fits('à récupérer'); await above('bouton Récupérer', '.vil-oven-take'); await shot('05-partiel');
    await p.locator(`${V} .vil-oven-take`).dblclick().catch(() => {}); await pause(1500); check(`${id} quatre charbons, une fois`, have('charbon') === 4 && batch().taken === 4, `${have('charbon')}`);
    // Autel : finir le four, planches intactes
    const had = coins(), saw = db.prepare('SELECT ready_ms FROM sawmill_crafts WHERE user_id = ?').get(uid).ready_ms; await press('.vil-altar-go[data-mode="finish"]'); await p.waitForSelector('.vil-modal-yes'); await pause(500); await shot('06-autel'); await p.click('.vil-modal-yes'); await p.waitForSelector('#vil-modal', { state: 'detached' }); await p.waitForFunction(v => !document.querySelector(`${v} .vil-altar`), V); await pause(900);
    check(`${id} autel : débit unique, planches intactes`, had - coins() >= 335_000 && had - coins() <= 345_000 && db.prepare('SELECT ready_ms FROM sawmill_crafts WHERE user_id = ?').get(uid).ready_ms === saw, `${had - coins()}`); await fits('tout est prêt'); await shot('07-pret');
    await ready(); await p.evaluate(() => switchView('village')); await pause(1800); await shot('08-carte-prete'); await p.evaluate(() => DigVillage.goTo('scierie')); await pause(600); await press('.vil-saw-tabs [data-tab="oven"]'); await press('.vil-oven-take'); await p.waitForSelector(`${V} .vil-oven-go`); await pause(900);
    check(`${id} lot terminé : dix charbons`, have('charbon') === 10 && batch().collected_ms > 0, `${have('charbon')}`); for (const s of await p.locator(`${V} .vil-alch-help summary`).all()) await s.click(); await fits('historique et règles'); await shot('08b-regles');
    // Petit lot, carte avec fumée, puis bois épuisé
    await press('.vil-oven-go'); await p.locator('.vil-confirm .vil-btn-primary').click(); await p.waitForSelector(`${V} .vil-oven-out`); await go('autel_bois'); await p.waitForSelector(`${V} .vil-altar`); check(`${id} autel : deux fabrications`, await p.locator(`${V} .vil-altar`).count() === 2); await fits('autel'); await shot('09-autel-deux');
    await ready(); await p.evaluate(() => switchView('village')); await pause(2500); await shot('10-carte-fumee'); await p.goto('about:blank'); db.prepare("UPDATE inventory_stock SET qty = 1 WHERE user_id = ? AND item = 'bois'").run(uid); skip(3 * 3_600_000); await go('scierie'); await press('.vil-saw-tabs [data-tab="oven"]'); await press('.vil-oven-take'); await p.waitForSelector(`${V} .vil-oven-go`); await pause(900);
    check(`${id} bois manquant : bouton éteint, chemin vers les Diglings`, await p.locator(`${V} .vil-oven-go`).isDisabled() && await p.locator(`${V} .vil-to-wood`).count() === 1); await fits('bois manquant'); await shot('11-sans-bois'); await ctx.close();
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
    await p.goto(`${BASE}/admin/#village/levels`); await p.waitForSelector('#cha-form [data-cha]', { state: 'attached' }); await pause(800); const F = '[data-cha="minutes"]';
    for (const x of ['9', '8']) { await p.fill(F, x); await Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/charcoal/.test(r.url())), p.click('#cha-save')]); await pause(300); check(`panel ${x}`, JSON.parse(db.prepare('SELECT data FROM charcoal_settings').get().data).minutes === Number(x)); }
    await p.locator('#cha-card').screenshot({ path: `${SHOTS}/296-admin.png` }); await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 640, 'fr')), safe('390', run(390, 844, 'es')), safe('pc', run(1280, 900, 'en')), safe('nl', run(320, 568, 'nl'))]); await safe('admin', admin());
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
