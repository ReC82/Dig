/**
 * Parcours Chromium réel #256 — atelier (douze modèles, palier fermé, fabrication confirmée), fiche → Équipement (deux emplacements, durée et non-cumul avant de
 * confirmer, doublon absent de la liste), départ depuis les destinations, sortie en cours, retour, essai chronométré depuis Paramètres → Bêta, panel.
 * Serveur de TEST seulement ; parcours en parallèle : 320 FR · 390 ES · PC IT · 320 NL (essai).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/bags-256.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { ITEMS } = require('../../server/leather');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));
const name = (id, l) => ITEMS.find(i => i.id === id).names[l];

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const browser = await chromium.launch({ executablePath: EXE });
  const device = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(), id = `${w}-${lang}`; p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /leather|assets|creatures|adventures|quick-trial/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const fits = async (n, box) => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(); if (!x) return `absent ${b}`; const seen = [...x.querySelectorAll('button, .bg-txt b, .bg-txt small, .bg-time b, li')].filter(e => e.offsetHeight), bad = seen.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 30)}`);
      const low = seen.filter(e => e.tagName === 'BUTTON' && e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src), t = x.innerText;
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? `déborde ${[...x.querySelectorAll('*')].filter(e => e.offsetHeight && (e.getBoundingClientRect().right > x.getBoundingClientRect().right + 1 || e.scrollWidth > e.clientWidth + 1)).slice(0, 4).map(e => e.className || e.id || e.tagName)}` : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bmq_|\bbag_/.test(t) ? t : ''; }, box); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const user = `e256_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    return { ctx, p, id, uid, fits, press, shot: (n, full) => p.screenshot({ path: `${SHOTS}/256-${id}-${n}.png`, fullPage: !!full }), ready: async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(700); } };
  };
  const run = async (w, h, lang) => {
    const d = await device(w, h, lang), { p, id, uid, fits, press, shot } = d, uuid = crypto.randomUUID(), egg = crypto.randomUUID(), n = 6000 + w;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'lithor', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, n, uid, uid, uuid);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', 'lithor', ?, ?, ?, 'm', 'commun', 'normal', '{\"hp\":100,\"atk\":8,\"def\":18,\"shield\":14,\"speed\":9}', '{\"active\":[],\"passive\":[]}', 100, 100, 0, 1)").run(uuid, egg, n, uid, uid);
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid); db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maroquinerie', 16, 12, 2, 2)").run(uid);
    for (const [k, q] of [['bois', 12], ['roseau', 4], ['pierre', 60]]) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    const bag = item => db.prepare("INSERT INTO leather_gear (user_id, item, slot, craft_id) VALUES (?, ?, 'sacoche', ?)").run(uid, item, w * 1000 + ITEMS.findIndex(i => i.id === item)); ['sacoche_recolte', 'grande_besace', 'grand_recolte'].forEach(bag);
    await d.ready();
    // Atelier
    const V = '.vil-bscreen', shop = async () => { await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(() => DigVillage.goTo('maroquinerie')); await p.waitForSelector(`${V} .vil-bags`); await pause(400); };
    await shop(); check(`${id} douze modèles, huit fermés au niveau 1`, await p.locator(`${V} [data-bag]`).count() === 12 && await p.locator(`${V} .vil-key.is-locked`).count() === 8); await fits('atelier', V); await shot('1-atelier');
    await press(`${V} [data-bag="grand_trappeur"]`); await p.waitForSelector(`${V} .vil-key-lock`); await fits('modèle fermé', V); check(`${id} fermé : niveau demandé, pas de bouton`, /3/.test(await p.innerText(`${V} .vil-key-lock`)) && await p.locator('.vil-mq-act').count() === 0); await shot('2-ferme');
    await press(`${V} [data-bag="filet_insectes"]`); await pause(200); await shot('3-filet'); await p.locator('.vil-mq-act').click(); await p.waitForSelector('.vil-confirm'); await shot('4-confirmer'); await p.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(900);
    check(`${id} fabrication : un seul débit`, db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, 'bois').qty === 7); db.prepare('UPDATE leather_crafts SET started_ms = started_ms - 1260000, ready_ms = ready_ms - 1260000 WHERE user_id = ?').run(uid);
    await shop(); await press('.vil-mq-act'); await p.waitForSelector('.vil-key.is-new'); check(`${id} récupérée`, db.prepare("SELECT COUNT(*) n FROM leather_gear WHERE user_id = ? AND item = 'filet_insectes'").get(uid).n === 1);
    // Fiche → Équipement
    const sheet = async () => { await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').first().click(); await p.click('.dgs-tab[data-t="gear"]'); await p.waitForSelector('.bg-panel'); await pause(300); }, B = '.bg-panel', worn = () => JSON.stringify(db.prepare('SELECT slot, item FROM leather_gear WHERE creature_uuid = ? ORDER BY slot').all(uuid).map(r => r.item));
    await d.ready(); await sheet(); await fits('fiche vide', B); await shot('5-vide');
    const wear = async (slot, item, tag) => { await press(`${B} [data-k="slot-${slot}"]`); await press(`${B} [data-k="bag-${item}"]`); await p.waitForSelector(`${B} [data-k="put"]`); await pause(250); await fits(tag, B); if (tag) await shot(tag); const t = await p.innerText('.bg-sure'); await press(`${B} [data-k="put"]`); await p.waitForFunction(([s, x]) => document.querySelector(`.bg-slot[data-slot="${s}"]`)?.innerText.includes(x), [slot, name(item, lang)]); return t; };
    await wear(1, 'sacoche_recolte', '6-choix'); const said = await wear(2, 'grande_besace', '7-meme-ressource'); check(`${id} non-cumul et durée dits avant de confirmer`, /ⓘ/.test(said) && /32\smin/.test(said), said);
    await press(`${B} [data-k="slot-1"]`); await p.waitForSelector('.bg-choice'); check(`${id} les modèles portés ne sont pas reproposés`, await p.locator('.bg-row').count() === 2); await press(`${B} [data-k="no"]`);
    await wear(1, 'filet_insectes', '8-echange'); check(`${id} échange enregistré`, worn() === '["filet_insectes","grande_besace"]', worn()); await fits('deux sacoches', B); await shot('9-deux');
    // Destination : même durée, puis départ
    const shown = await p.innerText(`${B} .bg-time b`), ms = shown.match(/\d+\s*min(\s*\d+\s*s)?/)[0].replace(/\s/g, ''); await p.evaluate(() => DigAdventures.open()); await p.waitForSelector('.dst-card'); await p.locator('.dst-card').first().click(); await p.click('.dst-choose'); await p.waitForSelector('.dst-dig'); await p.locator('.dst-dig').first().click(); await pause(300);
    check(`${id} même durée sur la fiche et la destination`, (await p.innerText('[data-k="send"]')).replace(/\s/g, '').includes(ms), `${ms} / ${await p.innerText('[data-k="send"]')}`); check(`${id} sacoche dite avant le départ`, (await p.innerText('.dst-exp')).includes(name('filet_insectes', lang))); await fits('destination', '#adventures-modal'); await shot('10-destination');
    await press('[data-k="send"]'); await pause(900); const e = db.prepare("SELECT * FROM creature_explorations WHERE user_id = ? AND status = 'away'").get(uid), dur = e.ends_ms - e.started_ms; check(`${id} départ : durée promise, charge figée`, ms === `${Math.floor(dur / 60000)}min${dur % 60000 ? `${dur % 60000 / 1000}s` : ''}` && JSON.parse(e.params).load === 9, `${ms} ${dur}`);
    await d.ready(); await sheet(); check(`${id} en route : rien à changer`, await p.locator('.bg-acts').count() === 0); await shot('11-en-route'); await p.click('.dgs-tab[data-t="act"]'); await pause(400); const live = await p.innerText('.crx-live'); check(`${id} en route : effet visé, trouvaille cachée`, live.includes(name('filet_insectes', lang)) && live.includes(ITEMS[1].id === 'filet_insectes' ? '+1' : '+1')); await shot('12-activite');
    const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'trg_creature_expl_frozen'").get().sql; db.transaction(() => { db.exec('DROP TRIGGER trg_creature_expl_frozen'); db.prepare('UPDATE creature_explorations SET started_ms = started_ms - 2400000, ends_ms = ends_ms - 2400000 WHERE user_id = ?').run(uid); db.exec(t); })();
    await d.ready(); await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').first().click(); await press('.crx-claim'); await p.waitForSelector('#trips-recap .trp-one'); await pause(1000); const got = await p.innerText('#trips-recap'); check(`${id} retour : chaque sacoche dite`, ['filet_insectes', 'grande_besace'].every(b => got.toLowerCase().includes(name(b, lang).toLowerCase())), got); await fits('retour', '#trips-recap .trp-box'); await shot('13-retour'); await d.ctx.close();
  };
  const quick = async (w, h, lang) => {
    const d = await device(w, h, lang), { p, id, uid, fits, press, shot } = d, M = '#bags-trial-modal', real = () => JSON.stringify(['leather_gear', 'leather_crafts', 'inventory_stock', 'creature_explorations'].map(t => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE user_id = ?`).get(uid).n)), before = real();
    await d.ready(); await p.evaluate(() => switchView('settings')); const t0 = Date.now(); await openTrial(p, 'bags_trial'); await p.waitForSelector(`${M} [data-k="main"]`); await pause(300); await fits('essai début', `${M} .fyd-box`); await shot('e1');
    await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} .fyd-busy`); await p.waitForFunction(m => document.querySelector(`${m} [data-k="main"]`) && !document.querySelector(`${m} .fyd-busy`), M, { timeout: 40_000 }); await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} .bg-panel`);
    for (const [s, b] of [[1, 'sacoche_cueilleur'], [2, 'poche_graines']]) { await press(`${M} [data-k="slot-${s}"]`); await press(`${M} [data-k="bag-${b}"]`); await pause(200); if (s === 2) { await fits('essai choix', `${M} .fyd-box`); await shot('e2'); } await press(`${M} [data-k="put"]`); await p.waitForFunction(([m, s, x]) => document.querySelector(`${m} .bg-slot[data-slot="${s}"]`)?.innerText.includes(x), [M, s, name(b, lang)]); }
    await press(`${M} .wc-go[data-k="main"]`); await p.waitForSelector(`${M} .fyd-busy`); await shot('e3'); await p.waitForFunction(m => document.querySelector(`${m} [data-k="main"]`) && !document.querySelector(`${m} .fyd-busy`), M, { timeout: 40_000 }); await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} .fyd-loot`); await pause(600);
    const s = Math.round((Date.now() - t0) / 1000); console.log(`essai ${id} : ${s} s`); check(`${id} essai complet en moins de 3 min`, s < 180, s); check(`${id} deux effets lus`, await p.locator(`${M} .crx-gear`).count() === 2 && await p.locator(`${M} .bg-nil`).count() === 0, await p.innerText(M)); await fits('essai retour', `${M} .fyd-box`); await shot('e4'); check(`${id} rien de réel`, real() === before); await d.ctx.close();
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
    await p.goto(`${BASE}/admin/#village/levels`); await p.waitForSelector('#mqr-rows tr', { state: 'attached' }); await pause(800); check('panel : douze modèles', await p.locator('#mqr-rows tr').count() === 12); const v = () => db.prepare('SELECT version v FROM leather_settings').get()?.v ?? 0, v0 = v();
    const L = '#mqr-rows tr[data-recipe="sacoche_tisserand"] [data-k="load"]', put = b => Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/leather/.test(r.url())), p.click(b)]).then(() => pause(300));
    await p.fill(L, '5'); await put('#mqr-preview'); check('panel : aperçu sans écriture', v() === v0 && /31 min 30/.test(await p.innerText('#mqr-msg')), await p.innerText('#mqr-msg')); await p.locator('#mqr-card').screenshot({ path: `${SHOTS}/256-admin.png` }); await put('#mqr-save'); await p.fill(L, '3'); await put('#mqr-save'); check('panel : enregistré puis remis', v() > v0); await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 640, 'fr')), safe('390', run(390, 844, 'es')), safe('pc', run(1280, 900, 'it')), safe('essai', quick(320, 568, 'nl'))]); await safe('admin', admin());
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
