/**
 * Parcours Chromium réel #281 — ancien Atelier (renvoi vers la Scierie), Scierie offerte puis posée, planche et carriole, fiche → Équipement, récolte longue depuis une
 * destination (sans puis avec carriole), sortie en cours, retour et historique, essai chronométré depuis Paramètres → Bêta, panel.
 * Serveur de TEST seulement ; parcours en parallèle : 320 FR · 390 ES · PC EN · 320 NL (essai).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/sawmill-281.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));
const LONG = { fr: 'Récolte longue', en: 'Long gathering', nl: 'Lange tocht', es: 'Recolección larga' };

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const browser = await chromium.launch({ executablePath: EXE });
  const device = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (location.protocol === 'about:') return; localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(), id = `${w}-${lang}`; p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /sawmill|assets|creatures|adventures|quick-trial/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const fits = async (n, box) => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(); if (!x) return `absent ${b}`; const seen = [...x.querySelectorAll('button, .ct-txt *, .bg-txt *, li, p')].filter(e => e.offsetHeight), bad = seen.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 30)}`);
      const low = seen.filter(e => e.tagName === 'BUTTON' && e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src), t = x.innerText;
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bsaw_|\bcart_/.test(t) ? t : ''; }, box); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const user = `e281_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    return { ctx, p, id, uid, fits, press, shot: (n, full) => p.screenshot({ path: `${SHOTS}/281-${id}-${n}.png`, fullPage: !!full }), ready: async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(700); } };
  };
  const past = (uid, ms) => { const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'trg_creature_expl_frozen'").get().sql; db.transaction(() => { db.exec('DROP TRIGGER trg_creature_expl_frozen'); db.prepare('UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE user_id = ?').run(ms, ms, uid); db.exec(t); })(); };
  const run = async (w, h, lang) => {
    const d = await device(w, h, lang), { p, id, uid, fits, press, shot } = d, uuids = [];
    for (let i = 0; i < 2; i++) { const uuid = crypto.randomUUID(), egg = crypto.randomUUID(), n = 100_000 + RUN * 10 + [320, 390, 1280].indexOf(w) * 2 + i; uuids.push(uuid);
      db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'lithor', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, n, uid, uid, uuid);
      db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', 'lithor', ?, ?, ?, 'm', 'commun', 'normal', '{\"hp\":100,\"atk\":8,\"def\":18,\"shield\":14,\"speed\":9}', '{\"active\":[],\"passive\":[]}', 100, 100, 0, 1)").run(uuid, egg, n, uid, uid); }
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, bw, bh] of [['maison', 12, 4, 4], ['artisanat', 16, 2, 2]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, '2026-12-01 00:00:00')").run(uid, t, x, bw, bh);
    for (const [k, q] of [['bois', 20], ['planche_bois', 4], ['lingot_fer', 2]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    await d.ready();
    // Sans carriole : la récolte longue est montrée et dit où en fabriquer une
    const A = '#adventures-modal', spot = async () => { await p.evaluate(() => DigAdventures.open()); await p.waitForSelector('.dst-card'); await p.locator('.dst-card').first().click(); await p.waitForSelector('.ct-kind'); };
    await spot(); await fits('lieu, récolte normale', A); await shot('01-lieu'); await press('[data-k="kind-long"]'); await p.waitForSelector('.ct-need'); await fits('sans carriole', A); await shot('02-sans-carriole');
    await press('[data-k="saw"]'); await p.waitForSelector('.vil-canvas'); await pause(1200); await shot('03-catalogue');
    // Ancien atelier : renvoi
    const V = '.vil-bscreen', go = async t => { await d.ready(); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(x => DigVillage.goTo(x), t); };
    await go('artisanat'); await p.waitForSelector('.vil-moved'); await pause(300); await fits('ancien atelier', V); await shot('04-atelier'); check(`${id} plus de planches à l'Atelier`, await p.locator(`${V} .vil-key`).count() === 3);
    // Pose offerte, par la même route que l'écran
    const offer = await p.evaluate(async () => { const v = (await _apiFetch('GET', '/api/village')).data, c = v.catalog.find(x => x.id === 'scierie'); const r = await _apiFetch('POST', '/api/village/build', { type: 'scierie', x: 16, y: 14, requestId: crypto.randomUUID(), expectRev: v.rev, free: true }); return [c.free, r.status, JSON.stringify(r.data).slice(0, 200)]; }); check(`${id} Scierie offerte et posée`, !!offer[0] && offer[1] === 200, String(offer));
    await p.goto('about:blank'); await pause(400);
    db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', 5000, '$.coinsCents', 500000) WHERE user_id = ?").run(uid);
    await go('scierie'); await p.waitForSelector('.vil-saw'); await pause(400); await fits('scierie', V); await shot('05-scierie', true); await shot('05b-scierie');
    await press('[data-saw="carriole"]'); await pause(250); await fits('carriole', V); await shot('06-carriole'); await p.locator('.vil-saw-act').click(); await p.waitForSelector('.vil-confirm'); await shot('07-confirmer');
    await p.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(900); check(`${id} fabrication : un seul débit`, db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'planche_bois'").get(uid).qty === 0, await p.innerText(V));
    await shot('08-en-cours'); db.prepare('UPDATE sawmill_crafts SET started_ms = started_ms - 960000, ready_ms = ready_ms - 960000 WHERE user_id = ?').run(uid);
    await go('scierie'); await press('.vil-saw-act'); await p.waitForSelector('.vil-key.is-new'); await pause(600); await fits('récupérée', V); await shot('09-recuperee'); check(`${id} une carriole`, db.prepare('SELECT COUNT(*) n FROM sawmill_gear WHERE user_id = ?').get(uid).n === 1);
    // Fiche → Équipement
    const sheet = async (i = 0, tab = 'gear') => { await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').nth(i).click(); await p.click(`.dgs-tab[data-t="${tab}"]`); await pause(400); }, worn = () => db.prepare('SELECT creature_uuid u FROM sawmill_gear WHERE user_id = ?').get(uid).u;
    await d.ready(); await sheet(); await press('[data-k="cart-put"]'); await p.waitForSelector('[data-k="cart-off"]'); check(`${id} attelée`, !!worn()); await p.locator('.ct-panel').scrollIntoViewIfNeeded(); await fits('fiche', '.ct-panel'); await shot('10-equipement'); await press('[data-k="cart-off"]'); await p.waitForSelector('[data-k="cart-put"]'); check(`${id} retirée`, !worn());
    await p.click('.dgs-tab[data-t="act"]'); await p.waitForSelector('.crx-long'); await p.locator('.crx-long').first().scrollIntoViewIfNeeded(); await fits('activité', '.dgs-pane'); await shot('11-activite'); await p.locator('.crx-long').first().click(); await p.waitForSelector('[data-k="send"]'); await pause(300);
    // Départ
    const said = await p.innerText(`${A} .dst-foot-bar`); check(`${id} durée, énergie et butin dits avant`, /⚡36/.test(said) && /8–16/.test(said), said); await fits('choix', A); await shot('12-choix'); check(`${id} une carriole : l'autre Digling attend`, await p.locator('.dst-dig.is-off').count() === 1);
    await press('[data-k="send"]'); await p.waitForSelector('.dst-sent'); await pause(400); await shot('13-parti'); const e = db.prepare("SELECT * FROM creature_explorations WHERE user_id = ? AND status = 'away'").get(uid), dur = (e.ends_ms - e.started_ms) / 60000; check(`${id} deux heures environ, 36 d'énergie`, dur > 110 && dur <= 120 && e.stamina_cost === 36, String(dur));
    await p.click('[data-k="back"]'); await press('[data-k="tab-runs"]'); await p.waitForSelector('.dst-runs'); check(`${id} statut distinct`, (await p.innerText('.dst-runs')).includes(LONG[lang])); await fits('en cours', A); await shot('14-en-cours');
    await d.ready(); await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await pause(500); check(`${id} statut dans la galerie`, (await p.innerText('body')).includes(LONG[lang])); await shot('15-galerie');
    past(uid, 7_300_000); await d.ready(); await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').first().click(); await press('.crx-claim'); await p.waitForSelector('#trips-recap .trp-one'); await pause(900); check(`${id} retour : part de la carriole`, /🛒 \+\d/.test(await p.innerText('#trips-recap')), await p.innerText('#trips-recap')); await fits('retour', '#trips-recap .trp-box'); await shot('16-retour');
    await d.ready(); await p.evaluate(() => DigTrips.history()); await p.waitForSelector('.trp-row'); await p.locator('.trp-row summary').first().click(); await pause(400); check(`${id} historique`, (await p.innerText('#trips-history')).includes(LONG[lang])); await fits('historique', '#trips-history .trp-box'); await shot('17-historique'); await d.ctx.close();
  };
  const quick = async (w, h, lang) => {
    const d = await device(w, h, lang), { p, id, uid, fits, press, shot } = d, M = '#cart-trial-modal', real = () => JSON.stringify(['sawmill_gear', 'sawmill_crafts', 'inventory_stock', 'creature_explorations'].map(t => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE user_id = ?`).get(uid).n)), before = real();
    await d.ready(); await p.evaluate(() => switchView('settings')); const t0 = Date.now(); await openTrial(p, 'cart_trial'); await p.waitForSelector(`${M} [data-k="main"]`); await pause(300); await fits('essai début', `${M} .fyd-box`); await shot('e1');
    const step = async () => { await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} .fyd-busy`); await p.waitForFunction(m => document.querySelector(`${m} [data-k="main"]`) && !document.querySelector(`${m} .fyd-busy`), M, { timeout: 40_000 }); await press(`${M} [data-k="main"]`); };
    await step(); await p.waitForSelector(`${M} .ct-kind`); await fits('essai choix', `${M} .fyd-box`); await shot('e2'); await press(`${M} [data-k="kind-normal"]`); await step(); await p.waitForSelector(`${M} .fyd-loot`); await press(`${M} [data-k="kind-long"]`); await step(); await p.waitForFunction(m => document.querySelectorAll(`${m} .fyd-loot`).length === 2, M); await pause(500);
    const s = Math.round((Date.now() - t0) / 1000); console.log(`essai ${id} : ${s} s`); check(`${id} essai complet en moins de 90 s`, s < 90, s); await fits('essai retour', `${M} .fyd-box`); await shot('e3'); check(`${id} rien de réel`, real() === before); await d.ctx.close();
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
    await p.goto(`${BASE}/admin/#village/levels`); await p.waitForSelector('#saw-form [data-saw]', { state: 'attached' }); await pause(800); const C = '[data-saw="carts.carriole.coins"]', save = () => Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/sawmill/.test(r.url())), p.click('#saw-save')]).then(() => pause(300)), v = () => JSON.parse(db.prepare('SELECT data FROM sawmill_settings').get()?.data ?? '{}').carts?.carriole?.coins;
    await p.fill(C, '1200'); await save(); check('panel : enregistré', v() === 1200, await p.innerText('#saw-msg')); await p.locator('#saw-card').screenshot({ path: `${SHOTS}/281-admin.png` }); await p.fill(C, '1000'); await save(); check('panel : remis', v() === 1000); await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 640, 'fr')), safe('390', run(390, 844, 'es')), safe('pc', run(1280, 900, 'en')), safe('essai', quick(320, 568, 'nl'))]); await safe('admin', admin());
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
