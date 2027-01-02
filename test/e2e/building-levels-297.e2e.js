/**
 * Parcours Chromium réel #297 — Scierie niveau 3 (cases, lancement dans deux postes, prêt, tout récupérer, autel sur un seul poste), Fonderie niveau 3 (deux métaux, un seul récupéré),
 * Camp niveau 3 (groupe de deux, tout récupérer), niveau bloqué par la maison, niveau 10 en grille. Serveur de TEST seulement ; 320 FR · 390 ES · PC EN · 320 NL.
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/building-levels-297.e2e.js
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
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.exec('DROP TRIGGER IF EXISTS trg_training_frozen');   // base de TEST : avance de l'heure
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang) => {
    const touch = w < 800, id = `${w}-${lang}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (location.protocol === 'about:') return; localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /smelt|sawmill|training|altar|assets|village/.test(r.url())) errors.push(`${id} ${r.status()} ${r.url()}`); });
    const V = '.vil-bscreen', shot = (n, top) => (top ? p.evaluate(() => { document.querySelector('.vil-bscreen').scrollTop = 0; }) : Promise.resolve()).then(() => p.screenshot({ path: `${SHOTS}/297-${id}-${n}.png` }));
    const fits = async n => { const r = await p.evaluate(b => {
      const x = document.querySelector(b); if (!x) return `absent ${b}`;
      const seen = [...x.querySelectorAll('button, li, p, b, span, dt, dd')].filter(e => e.offsetHeight), bad = seen.filter(e => e.offsetWidth > 1 && !e.matches('.vil-key') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className} ${e.innerText}`).slice(0, 3);
      const low = [...x.querySelectorAll('.vil-slot, .vil-take-all, .vil-tn-many, .vil-smelt-one, .vil-to-house')].filter(e => e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{\w|\b(t|u|e|many)_\w+/.test(x.innerText) ? `texte ${x.innerText.match(/.{0,20}(undefined|\bNaN\b|\{\w|\b(t|u|e|many)_\w+).{0,20}/)[0]}` : '';
    }, V); check(`${id} ${n} : tient, lisible`, !r, r); };
    const above = async (n, s) => { const b = await p.locator(`${V} ${s}`).first().boundingBox(); check(`${id} ${n} visible sans défiler`, !!b && b.y + b.height <= h, JSON.stringify(b)); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    const yes = async () => { await pause(350); await p.locator('.vil-modal-yes:visible, .vil-confirm .vil-btn-primary:visible').last().click(); await pause(450); };
    const user = `e297_${lang}${w}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, have = i => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, bw, bh, l] of [['maison', 12, 12, 4, 4, 3], ['fonderie', 16, 12, 2, 2, 3], ['scierie', 18, 12, 2, 1, 3], ['camp_entrainement', 16, 14, 2, 2, 3], ['autel_bois', 18, 14, 1, 1, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, ?, '2026-01-01 00:00:00')").run(uid, t, x, y, bw, bh, l);
    for (const [k, q] of Object.entries({ bois: 400, gres: 90, granite: 60, minerai_or: 60, minerai_fer: 90, charbon: 90, quartz: 20, lingot_fer: 9, planche_bois: 9 })) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    for (let i = 0; i < 4; i++) db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
      VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100)`).run(crypto.randomUUID(), crypto.randomUUID(), uid * 10 + i, uid, uid);
    const ready = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(700); };
    const go = async t => { await ready(); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(500); await p.evaluate(x => DigVillage.goTo(x), t); await p.waitForSelector(V); await pause(400); };
    await ready(); await pause(1500); await p.goto('about:blank'); await pause(400);
    db.prepare("INSERT INTO user_saves (user_id, data) SELECT ?, '{}' WHERE NOT EXISTS (SELECT 1 FROM user_saves WHERE user_id = ?)").run(uid, uid);
    db.prepare("UPDATE user_saves SET data = json_set(data, '$.coins', 3000000, '$.coinsCents', 300000000) WHERE user_id = ?").run(uid);
    const txt = s => p.locator(`${V} ${s}`).allInnerTexts(), past = (t, a, b, n) => db.prepare(`UPDATE ${t} SET ${a} = ${a} - ${n}, ${b} = ${b} - ${n} WHERE user_id = ?`).run(uid);
    // Scierie
    await go('scierie'); check(`${id} trois postes libres`, await p.locator(`${V} .vil-slot.is-free`).count() === 3); await fits('scierie libre'); await shot('01-scierie'); await above('bouton Fabriquer', '.vil-saw-act');
    await press(`${V} .vil-saw-act`); await yes(); check(`${id} poste 2 proposé ensuite`, await p.waitForSelector(`${V} [data-slot="2"].is-on`).then(() => true, () => false)); await press(`${V} .vil-alch-row button >> nth=1`); await press(`${V} .vil-saw-act`); await yes(); await p.waitForSelector(`${V} [data-slot="3"].is-on`);
    check(`${id} deux lots`, db.prepare('SELECT GROUP_CONCAT(slot) s FROM sawmill_crafts WHERE user_id = ?').get(uid).s === '1,2' && have('bois') === 394, have('bois')); await press(`${V} [data-slot="2"]`); await pause(300); await fits('scierie en cours'); await shot('02-scierie-en-cours', true);
    const e1 = db.prepare('SELECT ready_ms r FROM sawmill_crafts WHERE user_id = ? AND slot = 1').get(uid).r; await press(`${V} .vil-altar-go[data-mode="finish"]`); await pause(300); await shot('03-autel'); await yes(); await pause(700);
    check(`${id} autel : poste 2 seul`, db.prepare('SELECT ready_ms r FROM sawmill_crafts WHERE user_id = ? AND slot = 1').get(uid).r === e1 && db.prepare('SELECT boosts b FROM sawmill_crafts WHERE user_id = ? AND slot = 2').get(uid).b === 1);
    past('sawmill_crafts', 'started_ms', 'ready_ms', 3_600_000); await go('scierie'); await fits('scierie prête'); await shot('04-scierie-prete'); await press(`${V} .vil-take-all`); await pause(600); check(`${id} tout récupéré une fois`, have('planche_bois') === 12, have('planche_bois'));
    // Niveau bloqué par la maison
    check(`${id} maison 4 demandée`, /4/.test((await txt('.vil-need-house')).join()) && await p.locator(`${V} .vil-up-go`).count() === 0); await p.locator(`${V} .vil-up-sec`).scrollIntoViewIfNeeded(); await p.locator(`${V} .vil-to-house`).scrollIntoViewIfNeeded(); await fits('niveau'); await shot('05-maison-requise');
    await press(`${V} .vil-to-house`); await pause(500); check(`${id} maison ouverte`, await p.locator(`${V} .vil-pw-slots-up`).count() === 1);
    // Fonderie
    await go('fonderie'); await fits('fonderie libre'); await shot('06-fonderie'); await press(`${V} .vil-smelt-act`); await yes(); await press(`${V} [data-metal="lingot_or"]`); await press(`${V} .vil-smelt-act`); await yes();
    check(`${id} deux lignes`, db.prepare('SELECT GROUP_CONCAT(recipe) s FROM village_smelts WHERE user_id = ?').get(uid).s === 'lingot_fer,lingot_or'); await press(`${V} [data-slot="2"]`); await pause(900); await fits('fonderie en cours'); await shot('07-fonderie-en-cours', true);
    db.prepare('UPDATE village_smelts SET started_ms = started_ms - 960000, ready_ms = ready_ms - 960000, unit_start_ms = unit_start_ms - 960000 WHERE user_id = ?').run(uid); await go('fonderie'); await fits('fonderie prête'); await shot('08-fonderie-prete');
    await press(`${V} .vil-smelt-one[data-metal="lingot_or"]`); await pause(900); check(`${id} or seul récupéré`, have('lingot_or') === 1 && have('lingot_fer') === 9); await p.locator(`${V} .vil-gains`).scrollIntoViewIfNeeded(); await shot('09-fonderie-niveau');
    // Camp
    await go('camp_entrainement'); await fits('camp libre'); await shot('10-camp'); await press(`${V} .vil-tn-many`); await press(`${V} .vil-tn-pic:not(.is-on)`); await pause(200); await fits('camp groupe'); await shot('11-camp-groupe'); await above('bouton Entraîner', '.vil-tn-act'); await press(`${V} .vil-tn-act`); await pause(300); await fits('camp confirmer'); await yes();
    check(`${id} deux séances`, db.prepare("SELECT COUNT(*) n, COUNT(DISTINCT creature_uuid) d FROM training_sessions WHERE user_id = ? AND status = 'active'").get(uid).d === 2); await press(`${V} [data-slot="1"]`); await pause(300); await fits('camp en cours'); await shot('12-camp-en-cours', true);
    past('training_sessions', 'started_ms', 'ready_ms', 9 * 3_600_000); await ready(); await p.evaluate(() => switchView('village')); await pause(1200); await shot('13-carte'); await p.evaluate(() => DigVillage.goTo('camp_entrainement')); await press(`${V} .vil-take-all`); await p.waitForSelector(`${V} .vil-tn-gain`); await fits('camp récupéré'); await shot('14-camp-recupere', true);
    check(`${id} XP créditée une fois chacun`, db.prepare("SELECT COUNT(*) n, COUNT(DISTINCT creature_uuid) d FROM creature_xp_log WHERE user_id = ? AND source = 'training'").get(uid).n === 2);
    // Niveau 10
    db.prepare("UPDATE village_buildings SET level = 10 WHERE user_id = ? AND type IN ('maison', 'scierie', 'fonderie', 'camp_entrainement')").run(uid); const now = Date.now();
    for (let i = 1; i < 8; i++) db.prepare("INSERT INTO sawmill_crafts (user_id, item, qty, cost, version, started_ms, ready_ms, slot) VALUES (?, 'planche_bois', 5, '{}', 1, ?, ?, ?)").run(uid, now - 9e5, now + i * 420_000 - 600_000, i);
    await go('scierie'); check(`${id} dix postes`, await p.locator(`${V} .vil-slot`).count() === 10); await fits('niveau 10'); await shot('15-niveau-10'); await ctx.close();
  };
  const admin = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`admin ${e.message}`)); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.keyboard.press('Enter'); await pause(1200);
    await p.goto(`${BASE}/admin/#village/settings`); await p.waitForSelector('#vil-housecap', { state: 'attached' }); await pause(1000); const val = () => db.prepare('SELECT house_cap v FROM village_settings').get()?.v;
    for (const on of [false, true]) { await p.evaluate(x => { const c = document.getElementById('vil-housecap'); c.checked = x; c.dispatchEvent(new Event('change', { bubbles: true })); }, on); await Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/village$/.test(r.url())), p.evaluate(() => document.getElementById('vil-save').click())]); await pause(300); check(`panel règle ${on}`, val() === Number(on), val()); }
    await p.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  const ALL = { 320: () => run(320, 640, 'fr'), pc: () => run(1280, 900, 'en'), 390: () => run(390, 844, 'es'), nl: () => run(320, 568, 'nl'), admin };   // DIG_E2E_ONLY=320,pc : une partie seulement
  for (const k of (process.env.DIG_E2E_ONLY || '320,pc,390,nl,admin').split(',')) await safe(k, ALL[k]());
  await browser.close(); console.log(out.filter(x => process.env.VERBOSE || x.startsWith('FAIL')).join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
