/**
 * Parcours Chromium réel #295 — Autel du bois : catalogue (Scierie demandée d'abord), pose, lot de planches, moitié du temps, fin immédiate avec double tap, récupération, écran de l'autel,
 * solde insuffisant, panel. Serveur de TEST seulement ; 320 FR · 390 ES · PC EN · 320 NL en parallèle.
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/altar-295.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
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
    const p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /altar|sawmill|assets|village/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const V = '.vil-bscreen', shot = (n, full) => p.screenshot({ path: `${SHOTS}/295-${id}-${n}.png`, fullPage: !!full });
    const fits = async n => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(); if (!x) return `absent ${b}`; const seen = [...x.querySelectorAll('button, li, p, b, span')].filter(e => e.offsetHeight), bad = seen.filter(e => e.offsetWidth > 1 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 30)}`);
      const low = [...x.querySelectorAll('.vil-altar-go, .vil-altar-shop, .vil-saw button')].filter(e => e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\b(altar|sawmill|planche)_/.test(x.innerText) ? x.innerText : ''; }, V); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const above = async (n, s) => { const b = await p.locator(`${V} ${s}`).first().boundingBox(); check(`${id} ${n} visible sans défiler`, !!b && b.y + b.height <= h, JSON.stringify(b)); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const user = `e295_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, have = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
    for (const [k, q] of [['bois', 50], ['minerai_or', 5]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    const ready = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(700); };
    const go = async t => { await ready(); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(x => DigVillage.goTo(x), t); await pause(500); };
    const coins = () => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coins, money = async n => { await p.goto('about:blank'); await pause(500); db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', ?, '$.coinsCents', ?) WHERE user_id = ?").run(n, n * 100, uid); };
    const ops = () => db.prepare("SELECT COUNT(*) n FROM village_ops WHERE user_id = ? AND kind = 'altar_boost'").get(uid).n;
    await ready(); await pause(1500); await p.goto('about:blank'); await pause(400); db.prepare("INSERT INTO user_saves (user_id, data) SELECT ?, '{}' WHERE NOT EXISTS (SELECT 1 FROM user_saves WHERE user_id = ?)").run(uid, uid); await money(1_600_000);
    // Catalogue : la Scierie d'abord
    await go('autel_bois'); check(`${id} Scierie demandée`, await p.locator('.vil-cat-detail .is-need').count() === 1 && await p.locator('.vil-cat-go').isDisabled()); await shot('01-scierie-demandee');
    db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'scierie', 16, 12, 2, 1)").run(uid); await go('autel_bois'); check(`${id} constructible`, await p.locator('.vil-cat-go').isEnabled()); await shot('02-catalogue');
    const b = await p.evaluate(async () => { const v = (await _apiFetch('GET', '/api/village')).data, r = await _apiFetch('POST', '/api/village/build', { type: 'autel_bois', x: 17, y: 14, requestId: crypto.randomUUID(), expectRev: v.rev }); return [r.status, JSON.stringify(r.data).slice(0, 200)]; }); check(`${id} autel posé, coût exact`, b[0] === 200 && have('minerai_or') === 0 && have('bois') === 30, String(b));
    await go('autel_bois'); await p.waitForSelector(`${V} .vil-altar-rule`); await fits('autel au repos'); await shot('03-autel');
    // Lot de 5 planches puis moitié du temps
    await press(`${V} .vil-altar-shop`); await p.waitForSelector(`${V} .vil-saw`); check(`${id} rien à accélérer sans lot`, await p.locator(`${V} .vil-altar`).count() === 0);
    for (let i = 0; i < 4; i++) await p.locator(`${V} .vil-alch-step`).last().click(); await press(`${V} .vil-saw-act`); await p.waitForSelector('.vil-confirm'); await p.locator('.vil-confirm .vil-btn-primary').click(); await p.waitForSelector(`${V} .vil-altar-go`); await pause(900);
    await fits('en cours'); await shot('04-en-cours'); await above('boutons Accélérer', '.vil-altar-go[data-mode="finish"]'); let had = coins(), job = () => db.prepare('SELECT * FROM sawmill_crafts WHERE user_id = ? ORDER BY id DESC').get(uid), e0 = job().ready_ms;
    await press(`${V} .vil-altar-go[data-mode="half"]`); await p.waitForSelector('.vil-modal-yes'); await pause(500); const title = await p.innerText('#vil-modal'); check(`${id} prix et durée dans la fenêtre`, /225/.test(title) && /2[45]/.test(title), title); await shot('05-confirmer-moitie');
    await p.click('.vil-modal-no'); await p.waitForSelector('#vil-modal', { state: 'detached' }); await pause(500); check(`${id} annuler : rien débité`, coins() === had && job().ready_ms === e0);
    await press(`${V} .vil-altar-go[data-mode="half"]`); await p.waitForSelector('.vil-modal-yes'); await pause(500); await p.click('.vil-modal-yes'); await p.waitForSelector('#vil-modal', { state: 'detached' }); await p.waitForSelector(`${V} .vil-altar`); await pause(900);
    check(`${id} moitié : 225 000 pièces, échéance avancée`, had - coins() === 225_000 && Math.abs(e0 - job().ready_ms - 25 * 60_000) < 30_000 && ops() === 1, `${had - coins()}`); await fits('après moitié'); await shot('06-moitie');
    // Solde trop bas pour finir
    await money(100); await go('scierie'); await p.waitForSelector(`${V} .vil-altar-go`); check(`${id} pas assez de pièces : boutons éteints`, await p.locator(`${V} .vil-altar-go:disabled`).count() === 2); await fits('solde bas'); await shot('07-solde-bas');
    // Fin immédiate, double tap
    await money(900_000); await go('scierie'); await p.waitForSelector(`${V} .vil-altar-go`); had = coins(); await press(`${V} .vil-altar-go[data-mode="finish"]`); await p.waitForSelector('.vil-modal-yes'); await pause(500); await shot('08-confirmer-fin'); await p.locator('.vil-modal-yes').dblclick().catch(() => {}); await p.waitForSelector(`${V} .vil-smelt-ready`); await p.waitForLoadState('networkidle'); await pause(900);
    check(`${id} fin : un seul débit`, had - coins() === 225_000 && ops() === 2, `${had - coins()} / ${ops()}`); check(`${id} plus rien à accélérer`, await p.locator(`${V} .vil-altar`).count() === 0); await fits('prêt'); await shot('09-pret');
    await press(`${V} .vil-saw-act`); await p.waitForSelector(`${V} .vil-key.is-new`); await pause(900); check(`${id} cinq planches, une fois`, have('planche_bois') === 5 && have('bois') === 20);
    await go('autel_bois'); await p.locator(`${V} .vil-alch-help summary`).first().click(); await p.locator(`${V} .vil-alch-help summary`).last().click(); check(`${id} historique`, await p.locator(`${V} .vil-altar-past li`).count() === 2); await fits('historique et règles'); await shot('10-historique');
    await ready(); await p.evaluate(() => switchView('village')); await pause(1500); await shot('11-carte'); await ctx.close();
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
    await p.goto(`${BASE}/admin/#village/levels`); await p.waitForSelector('#alt-form [data-alt]', { state: 'attached' }); await pause(800); const F = '[data-alt="autel_bois.flat"]';
    for (const x of ['120000', '100000']) { await p.fill(F, x); await Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/altars/.test(r.url())), p.click('#alt-save')]); await pause(300); check(`panel ${x}`, JSON.parse(db.prepare('SELECT data FROM altar_settings').get().data).autel_bois.flat === Number(x)); }
    check('panel : historique', await p.locator('#alt-recent tr').count() >= 2); await p.locator('#alt-card').screenshot({ path: `${SHOTS}/295-admin.png` }); await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 640, 'fr')), safe('390', run(390, 844, 'es')), safe('pc', run(1280, 900, 'en')), safe('nl', run(320, 568, 'nl'))]); await safe('admin', admin());
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
