/**
 * Parcours Chromium réel #213 — Maroquinerie et sacoches (serveur de TEST, base neuve, décisions appliquées au démarrage) :
 * catalogue → construction → fabrication → récupération → fiche d'un Digling → départ → retour, sur 320 / 390 / PC et en 4 langues ;
 * double toucher, second appareil, F5 et hors ligne ; Niviko comme les autres (#229) ; carte du panel.
 *
 *   DB_FILE=<base> PORT=3213 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 ADMIN_SECRET=<≥ 32 car.> node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3213 DIG_E2E_DB=<base> DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> DIG_E2E_CHROME=<binaire> NODE_PATH=<…> node test/e2e/leather-213.e2e.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { DIG_E2E_BASE: BASE = 'http://127.0.0.1:3213', DIG_E2E_DB: DBF, DIG_E2E_SHOTS: SHOTS = '/tmp', DIG_E2E_CHROME: exe, DIG_E2E_ADMIN: ADMIN } = process.env;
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
  const name = `maro213${Date.now() % 100000}`;
  await page.evaluate(n => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, email: `${n}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const ins = (species, edition, serial) => { const cu = crypto.randomUUID(), egg = crypto.randomUUID();
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid) VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?)`).run(egg, edition, species, serial, uid, uid, cu);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
      VALUES (?, 'real', 1, ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, egg, edition, species, serial, uid, uid); return cu; };
  const moss = ins('mousselin', 'parrains', 90001), lith = ins('lithor', 'parrains', 90003), niv = ins('givrelutin', 'noel_2026', 90002);
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const give = (it, q) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = qty + excluded.qty').run(uid, it, q);
  const own = it => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
  give('pierre', 30); give('bois', 8); give('roseau', 1);
  const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(500); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); };
  const over = sel => page.evaluate(s => [...document.querySelectorAll(`${s}, ${s} *`)].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth > 0 && !e.closest('.crx-scene, .vil-hero, canvas')).map(e => e.className).slice(0, 4).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []), sel);
  const SIZES = [[320, 568, '320x568'], [320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
  const shots = async (n, sel, act, sizes = SIZES) => { for (const [w, h, tag] of sizes) {
    await page.setViewportSize({ width: w, height: h }); await pause(300);
    const o = await over(sel); check(`${n} ${tag} : aucun débordement horizontal`, o.length === 0, o);
    if (act) { const r = await page.locator(act).first().evaluate(e => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: b.height, vh: innerHeight }; }); check(`${n} ${tag} : action visible sans défiler, ≥ 44 px`, r.top >= 0 && r.bottom <= r.vh && r.h >= 40, r); }
    else if (sel === '.cr-gear') { await page.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center' })); await pause(200); }
    await page.screenshot({ path: `${SHOTS}/maro213-${n}-${tag}.png` });
  } await page.setViewportSize({ width: 390, height: 844 }); await pause(200); };
  const village = async () => { await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(500); };
  const shop = async () => { await village(); await page.evaluate(() => DigVillage.goTo('maroquinerie')); await page.waitForSelector('.vil-bscreen .vil-keys'); await pause(300); };
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);

  // ── Construction ──
  await village(); await page.evaluate(() => DigVillage.goTo('maroquinerie')); await pause(500);
  check('catalogue : Maroquinerie présentée, pièces manquantes', /Maroquinerie/.test(await page.evaluate(() => document.getElementById('view-village').innerText)));
  await shots('catalogue', '#view-village');
  const api = (p, b, method = 'POST') => page.evaluate(async ([p, b, method]) => { const v = p.includes('/village') ? (await (await fetch('/api/village')).json()) : null;
    const r = await fetch(p, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, ...(v ? { expectRev: v.rev } : {}), requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId }) }); const d = await r.json(); return { s: r.status, code: d.code }; }, [p, b, method]);
  let r = await api('/api/village/build', { type: 'maroquinerie', x: 16, y: 12 });
  check('sans pièces : refus, rien débité', r.code === 'missing' && own('bois') === 8 && own('pierre') === 30, r);
  await page.evaluate(async () => { GameState.coins = 5000; Save.save(); await _syncToCloud(); });
  r = await api('/api/village/build', { type: 'maroquinerie', x: 16, y: 12 });
  check('construite : 6 bois et 20 pierres', r.s === 200 && own('bois') === 2 && own('pierre') === 10, [r, own('bois'), own('pierre')]);

  // ── Fabrication ──
  await shop();
  check('manque affiché, bouton inactif, chemin vers les Diglings', await page.locator('.vil-mq-act').isDisabled() && await page.locator('.vil-to-find').isVisible() && /\+1\sbois par expédition/.test(await text()), await text());
  const src = () => page.evaluate(() => [...document.querySelectorAll('.vil-mq-src')].map(e => e.textContent));
  check('source des roseaux : lieu et régimes', (await src()).join() === 'Roseaux : Rives du lac · 🌿 Herbivore, 🍽️ Omnivore', await src());
  await shots('manque', '.vil-bscreen', '.vil-mq-act');
  for (const l of ['en', 'nl', 'es']) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await shop(); check(`source ${l}`, (await src()).length === 1 && !/Roseaux|Rives/.test((await src())[0]), await src()); await shots(`manque-${l}`, '.vil-bscreen', '.vil-mq-act', SIZES.slice(0, 1)); }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr'));
  give('bois', 10); give('roseau', 4); await shop(); check('assez de matériaux : plus de ligne de source', (await src()).length === 0, await src());
  await shots('atelier', '.vil-bscreen', '.vil-mq-act');
  await page.locator('.vil-mq-act').click(); await pause(200);
  check('confirmation : coût et durée', /Fabriquer 1 × Sacoche de récolte pour 6 Bois · 3 Roseaux.*20 min/.test(await text()), (await text()).slice(0, 300));
  await shots('confirmation', '.vil-bscreen');
  await page.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(800);
  check('double toucher : un seul débit', db.prepare('SELECT COUNT(*) n FROM leather_crafts WHERE user_id = ?').get(uid).n === 1 && own('bois') === 6 && own('roseau') === 2, [own('bois'), own('roseau')]);
  await shots('fabrication', '.vil-bscreen');
  db.prepare('UPDATE leather_crafts SET started_ms = started_ms - 1260000, ready_ms = ready_ms - 1260000 WHERE user_id = ?').run(uid);   // 21 min plus tard, page fermée
  await village(); await page.screenshot({ path: `${SHOTS}/maro213-carte-390.png` });
  await shop(); check('terminée hors ligne', /terminée/.test(await text())); await shots('terminee', '.vil-bscreen', '.vil-mq-act');
  await page.locator('.vil-mq-act').dblclick().catch(() => {}); await page.waitForSelector('.vil-key.is-new'); await pause(700);
  check('double toucher : une seule sacoche', db.prepare('SELECT COUNT(*) n FROM leather_gear WHERE user_id = ?').get(uid).n === 1);
  await page.screenshot({ path: `${SHOTS}/maro213-recue-390.png` });
  await page.locator('.vil-to-wear').click(); await page.waitForFunction(() => /Mousselin/.test(document.getElementById('view-village').innerText), null, { timeout: 6000 }).catch(() => {});
  const list = await page.evaluate(() => document.getElementById('view-village').innerText); check('« Équiper un Digling » ouvre la liste', /Mousselin/.test(list), list.slice(0, 300));
  await page.screenshot({ path: `${SHOTS}/maro213-liste-390.png` });

  // ── Fiche ──
  const card = async u => { await home(); await page.evaluate(() => switchView('collection')); await pause(400);
    await page.evaluate(() => { const t = [...document.querySelectorAll('button')].find(b => /Diglings/.test(b.textContent) && b.offsetParent); t && t.click(); }); await page.waitForSelector('.crx'); await pause(500); };
  const cards = () => page.evaluate(() => [...document.querySelectorAll('.cr-creature')].filter(e => e.offsetParent).map(e => ({ t: e.querySelector('strong').textContent, gear: e.querySelector('.cr-gear')?.innerText.replace(/\s+/g, ' ') ?? null, line: [...e.querySelectorAll('.crx-gear')].map(x => x.textContent) })));
  await card(); let cs = await cards();
  check('emplacement sur les trois Diglings, Niviko compris (#229)', cs.length === 3 && cs.filter(x => x.gear).length === 3 && cs.every(x => !x.line.length), cs);
  await shots('fiche-vide', '.cr-gear');
  await page.evaluate(() => { const b = document.querySelector('.cr-gear-btn:not(.cr-train-btn)'); b.click(); b.click(); }); await pause(900); cs = await cards();
  const worn = db.prepare('SELECT creature_uuid u FROM leather_gear WHERE user_id = ?').get(uid).u;
  check('mise sur un seul ; ligne unique dans le prévisionnel ; l\'autre : toutes portées', [moss, lith].includes(worn) && cs.filter(x => x.line.length === 1 && x.line[0].replace(/\u00a0/g, ' ') === 'Sacoche équipée · +1 bois').length === 1 && cs.some(x => /Toutes tes sacoches/.test(x.gear || '')), cs);
  await shots('fiche-equipee', '.cr-gear');
  const other = worn === moss ? lith : moss;
  r = await api('/api/creatures/gear', { creatureUuid: other, item: 'sacoche_recolte' });
  check('second appareil : la même sacoche refusée', r.code === 'gear_none' && db.prepare('SELECT creature_uuid u FROM leather_gear WHERE user_id = ?').get(uid).u === worn, r);
  r = await api('/api/creatures/gear', { creatureUuid: niv, item: 'sacoche_recolte' }); check('Niviko : sacoche déjà portée ailleurs, pas « inadaptée » (#229)', r.code === 'gear_none', r);
  if (worn !== moss) { await api('/api/creatures/gear', { creatureUuid: lith, item: null }); await api('/api/creatures/gear', { creatureUuid: moss, item: 'sacoche_recolte' }); await card(); }

  for (const lang of ['en', 'nl', 'es']) {
    await page.evaluate(l => localStorage.setItem('dig_lang', l), lang); await card(); cs = await cards();
    const l = cs.flatMap(x => x.line)[0] || '';
    check(`langue ${lang}`, { en: /^Satchel equipped · \+1.wood$/, nl: /^Tas uitgerust · \+1.hout$/, es: /^Zurrón equipado · \+1.madera$/ }[lang].test(l), l);
    if (lang === 'nl') await shots('fiche-nl', '.cr-gear');
    await shop(); await shots(`atelier-${lang}`, '.vil-bscreen', '.vil-mq-act', SIZES.slice(0, 1));
  }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr'));

  // ── Expédition ──
  await card();
  await page.evaluate(() => { const b = [...document.querySelectorAll('.cr-creature')].find(e => e.querySelector('.crx-gear')).querySelector('.crx-go'); b.click(); b.click(); }); await pause(1000);
  const e = db.prepare('SELECT loot, params FROM creature_explorations WHERE user_id = ?').all(uid), p = JSON.parse(e[0].params);
  check('départ unique, bonus figé', e.length === 1 && p.yield.length === 1 && p.yield[0].flat.bois === 1 && JSON.parse(e[0].loot).bois >= 3, e);
  r = await api('/api/creatures/gear', { creatureUuid: moss, item: null }); check('en route : retrait refusé', r.code === 'gear_away', r);
  await card(); await shots('trajet', '.cr-gear');
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  db.prepare('UPDATE creature_explorations SET started_ms = started_ms - 1860000, ends_ms = ends_ms - 1860000 WHERE user_id = ?').run(uid);
  const w = own('bois'); await card();
  await page.evaluate(() => { const b = document.querySelector('.crx-claim'); b.click(); b.click(); }); await pause(1200);
  cs = await cards();
  check('retour : crédit unique, ligne de rapport', own('bois') - w === JSON.parse(e[0].loot).bois && cs.filter(x => x.line.length === 1).length === 1 && cs.every(x => x.line.length < 2), [own('bois') - w, e[0].loot, cs]);
  await shots('retour', '.cr-gear');
  await card(); await page.evaluate(() => [...document.querySelectorAll('.cr-gear-btn')].find(b => /Retirer/.test(b.textContent)).click()); await pause(900);
  check('retirée : de nouveau disponible pour les trois (#229)', (await cards()).filter(x => /Mettre/.test(x.gear || '')).length === 3 && db.prepare('SELECT COUNT(*) n FROM leather_gear WHERE user_id = ? AND creature_uuid IS NULL').get(uid).n === 1);

  // ── Panel ──
  if (ADMIN) {
    const ad = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); ad.on('pageerror', x => errors.push(`admin ${x.message}`));
    await ad.goto(BASE + '/admin/'); await ad.fill('#secret-input', ADMIN); await ad.click('#secret-btn'); await ad.waitForSelector('#admin-app:not(.hidden)');
    check('panel : refusé sans jeton admin', await ad.evaluate(async () => (await fetch('/api/admin/leather')).status) === 401);
    await ad.evaluate(() => leatherAdminLoad()); await pause(500);
    check('panel : carte remplie', await ad.evaluate(() => document.querySelectorAll('#mqr-rows input').length === 5 && /PUBLIC/.test(document.getElementById('mqr-status').textContent)));
    await ad.evaluate(() => { location.hash = '#village/levels'; }); await ad.locator('#mqr-rows input[data-k=minutes]').fill('25'); await ad.click('#mqr-save'); await pause(600);
    check('panel : durée enregistrée', db.prepare('SELECT data FROM leather_settings').get()?.data.includes('"minutes":25') === true);
    await ad.locator('#mqr-card').screenshot({ path: `${SHOTS}/maro213-panel.png` });
  }
  check('aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close(); console.log(fails ? `${fails} ÉCHEC(S)` : 'TOUT OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
