/**
 * Parcours Chromium réel #287 — catalogue et pose de l'Atelier de mécanique, choix du métal à la Fonderie (platine verrouillé), lot d'or, stock prêt mélangé, lingot manquant →
 * Fonderie, fabrication d'un engrenage, récupération, inventaire, panel. Serveur de TEST seulement ; 320 FR · 390 ES · PC EN · 320 NL en parallèle.
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/mechanics-287.e2e.js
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
    const p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /mechanics|smelt|assets|village/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const V = '.vil-bscreen', shot = (n, full) => p.screenshot({ path: `${SHOTS}/287-${id}-${n}.png`, fullPage: !!full });
    const fits = async n => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(); if (!x) return `absent ${b}`; const seen = [...x.querySelectorAll('button, li, p, b, span')].filter(e => e.offsetHeight), bad = seen.filter(e => e.offsetWidth > 1 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 30)}`);
      const low = [...x.querySelectorAll('.vil-keys button, .vil-alch-row button, .vil-to-smelt')].filter(e => e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\b(mechanics|smelt|lingot)_/.test(x.innerText) ? x.innerText : ''; }, V); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const above = async (n, s) => { const b = await p.locator(`${V} ${s}`).first().boundingBox(); check(`${id} ${n} visible sans défiler`, !!b && b.y + b.height <= h, JSON.stringify(b)); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const user = `e287_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, have = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, bw, bh] of [['maison', 12, 4, 4], ['fonderie', 16, 2, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(uid, t, x, bw, bh);
    for (const [k, q] of [['bois', 9], ['gres', 30], ['minerai_or', 20], ['minerai_argent', 9], ['minerai_platine', 9], ['minerai_fer', 9], ['charbon', 9], ['lingot_fer', 3]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    const ready = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(700); };
    const go = async t => { await ready(); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(x => DigVillage.goTo(x), t); await pause(400); };
    await ready(); await pause(1500); await p.goto('about:blank'); await pause(400);
    db.prepare("INSERT INTO user_saves (user_id, data) SELECT ?, '{}' WHERE NOT EXISTS (SELECT 1 FROM user_saves WHERE user_id = ?)").run(uid, uid);
    db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', 9000, '$.coinsCents', 900000) WHERE user_id = ?").run(uid);
    // Catalogue et pose
    await go('mecanique'); await pause(500); await shot('01-catalogue');
    const b = await p.evaluate(async () => { const v = (await _apiFetch('GET', '/api/village')).data, r = await _apiFetch('POST', '/api/village/build', { type: 'mecanique', x: 16, y: 14, requestId: crypto.randomUUID(), expectRev: v.rev }); return [r.status, JSON.stringify(r.data).slice(0, 200)]; }); check(`${id} atelier posé, coût exact`, b[0] === 200 && have('gres') === 15 && have('minerai_or') === 17, String(b));
    // Lingot manquant : la Fonderie s'ouvre sur ce métal
    await go('mecanique'); await p.waitForSelector(`${V} [data-part="engrenage"]`); await fits('atelier'); await shot('02-atelier'); await above('bouton Fabriquer', '.vil-mech-act');
    check(`${id} usage futur dit clairement`, await p.locator(`${V} .vil-smelt-info .vil-muted`).innerText().then(t => t.length > 10)); await press(`${V} .vil-to-smelt[data-metal="lingot_or"]`); await p.waitForSelector(`${V} .vil-metals`); await pause(400);
    check(`${id} métal déjà choisi`, await p.getAttribute(`${V} [data-metal="lingot_or"]`, 'aria-pressed') === 'true'); await fits('fonte'); await shot('03-fonte'); await above('bouton Fondre', '.vil-smelt-act');
    await press(`${V} [data-metal="lingot_platine"]`); await p.waitForSelector(`${V} .vil-key-lock`); await fits('platine'); await shot('04-platine'); check(`${id} platine : niveau 2 demandé`, /2/.test(await p.innerText(`${V} .vil-key-lock`)) && await p.locator(`${V} .vil-smelt-act`).count() === 0);
    await press(`${V} [data-metal="lingot_or"]`); await press(`${V} .vil-smelt-act`); await pause(400); await shot('05-confirmer'); await p.locator('.vil-btn-primary:visible').last().click(); await p.waitForSelector(`${V} .vil-smelt.is-melting`); await pause(400); check(`${id} or : débit exact`, have('minerai_or') === 13 && have('charbon') === 8); await fits('en fonte'); await shot('06-en-fonte');
    db.prepare('UPDATE village_smelts SET started_ms = started_ms - 960000, ready_ms = ready_ms - 960000, unit_start_ms = unit_start_ms - 960000 WHERE user_id = ?').run(uid); db.prepare("INSERT INTO village_smelt_output (scope, user_id, item, qty) VALUES ('real', ?, 'lingot_fer', 2)").run(uid);
    await go('fonderie'); await p.waitForSelector(`${V} .vil-smelt-take`); check(`${id} deux métaux prêts`, await p.locator(`${V} .vil-smelt-out img`).count() === 2); await fits('stock mélangé'); await shot('07-melange'); await press(`${V} .vil-smelt-take`); await p.waitForSelector(`${V} .fx-gain`); await pause(300); await shot('08-recupere'); check(`${id} deux métaux rangés`, have('lingot_or') === 1 && have('lingot_fer') === 5);
    // Engrenage
    await go('mecanique'); await press(`${V} .vil-mech-act`); await p.waitForSelector('.vil-confirm'); await fits('confirmer'); await shot('09-confirmer'); await p.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await p.waitForSelector('.vil-confirm', { state: 'detached' }); await p.waitForSelector(`${V} .vil-mech-act`, { state: 'detached' }); await p.waitForLoadState('networkidle'); await pause(900);   // retour d'historique de la fenêtre terminé avant toute navigation
    check(`${id} un seul débit`, have('lingot_or') === 0 && have('lingot_fer') === 4 && db.prepare('SELECT COUNT(*) n FROM mechanics_crafts WHERE user_id = ?').get(uid).n === 1); await fits('en cours'); await shot('10-en-cours');
    db.prepare('UPDATE mechanics_crafts SET started_ms = started_ms - 660000, ready_ms = ready_ms - 660000 WHERE user_id = ?').run(uid); await ready(); await p.evaluate(() => switchView('village')); await pause(1200); await shot('11-carte');
    await p.evaluate(() => DigVillage.goTo('mecanique')); await press(`${V} .vil-mech-act`); await p.waitForSelector(`${V} .vil-key.is-new`); await pause(700); await fits('récupéré'); await shot('12-recupere'); check(`${id} un engrenage`, have('engrenage') === 1);
    await ready(); await p.evaluate(() => { switchView('collection'); _setCollectionTab('inventory', { focus: true }); }); await p.waitForFunction(t => document.body.innerText.includes(t), { fr: 'Engrenage', en: 'Gear', nl: 'Tandwiel', es: 'Engranaje' }[lang]).catch(() => {}); await pause(400); const inv = await p.evaluate(() => document.body.innerText); check(`${id} visible dans l'inventaire`, new RegExp({ fr: 'Engrenage', en: 'Gear', nl: 'Tandwiel', es: 'Engranaje' }[lang]).test(inv)); await shot('13-inventaire'); await ctx.close();
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
    await p.goto(`${BASE}/admin/#village/levels`); await p.waitForSelector('#mec-form [data-mec]', { state: 'attached' }); await pause(800); const C = '[data-mec="parts.ressort.coins"]', L = '#smt-rows tr[data-recipe="lingot_platine"] [data-k="level"]';
    const save = (b, u) => Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && u.test(r.url())), p.click(b)]).then(() => pause(300)), v = (t, f) => f(JSON.parse(db.prepare(`SELECT data FROM ${t}`).get()?.data ?? '{}'));
    for (const [x, y] of [['700', '3'], ['500', '2']]) { await p.fill(C, x); await save('#mec-save', /admin\/mechanics/); await p.fill(L, y); await save('#smt-save', /admin\/smelting/); check(`panel ${x}`, v('mechanics_settings', d => d.parts.ressort.coins) === Number(x) && v('smelting_settings', d => d.recipes.lingot_platine.level) === Number(y)); }
    await p.locator('#mec-card').screenshot({ path: `${SHOTS}/287-admin.png` }); await p.locator('#smt-card').screenshot({ path: `${SHOTS}/287-admin-fonte.png` }); await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 640, 'fr')), safe('390', run(390, 844, 'es')), safe('pc', run(1280, 900, 'en')), safe('nl', run(320, 568, 'nl'))]); await safe('admin', admin());
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
