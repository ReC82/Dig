/**
 * Parcours Chromium réel #200 — catalogue de construction : onglets, coûts illustrés, « Pas assez de place », pose puis débit unique, Retour.
 * Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test). Quatre comptes indépendants en parallèle :
 *  390 construction complète · 320 village plein · PC sans ressources · 320 en/nl/es/it.
 *
 *   RATE_LIMIT=off DB_FILE=test-200.sqlite PORT=3200 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3200 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-catalog-200.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3200';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000;
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF);
  db.pragma('busy_timeout = 5000');
  const RING = [[3, 3], [4, 3], [2, 3], [3, 4], [3, 2], [5, 3]];
  const prepare = async (tag, { parcels = 1, level = 1, buildings = [], mats = {} } = {}) => {
    const USER = `cata200${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    RING.slice(0, parcels).forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    const b = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)");
    b.run(uid, 'maison', 12, 12, 4, 4, level);
    for (const [t, x, y, w] of buildings) b.run(uid, t, x, y, w, w, 1);
    for (const [k, q] of Object.entries(mats)) db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)").run(uid, k, q);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'premiers_pas', 'mousselin', ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(crypto.randomUUID(), crypto.randomUUID(), uid, uid, uid);
    return { USER, uid };
  };
  const qty = (uid, k) => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, k)?.qty ?? 0;
  const RICH = { pierre: 300, gres: 200, granite: 200, charbon: 200, minerai_fer: 200, quartz: 60, argile: 90, terre_meuble: 60, obsidienne: 30 };
  const A = { a: await prepare('a', { parcels: 3, mats: RICH }), b: await prepare('b', { parcels: 2, buildings: [['fontaine', 17, 13, 2]], mats: { ...RICH, granite: 7 } }), c: await prepare('c', { parcels: 2, mats: { pierre: 12 } }), d: await prepare('d', { mats: { pierre: 12 } }) };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const village = async () => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
      await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(900);
    };
    const cat = async () => { await page.click('.vil-bub-build'); await page.waitForSelector('.vil-cat'); await pause(350); };
    const tab = async k => { await page.click(`[data-tab="${k}"]`); await pause(250); };
    const info = id => page.evaluate(i => { const l = document.querySelector(`.vil-cat-item[data-type="${i}"]`), b = l && l.querySelector('.vil-cat-go'); return l && { txt: l.innerText, why: (l.querySelector('.vil-cat-why') || {}).textContent || '', go: b ? !b.disabled : null }; }, id);
    return { ctx, page, village, cat, tab, info, shot: n => page.screenshot({ path: `${SHOTS}/v200-${n}.png` }) };
  };
  const coins = s => s.page.evaluate(async () => { GameState.coinsCents = 900_000_000; GameState.relicFragments = 20; renderStats(); Save.save(); await _syncToCloud(); });
  const built = uid => db.prepare('SELECT type FROM village_buildings WHERE user_id = ? ORDER BY id').all(uid).map(r => r.type).join();
  /** Pas de débordement, page (presque) plein écran, boutons d'au moins 40 px. */
  const fits = async (s, name) => { const r = await s.page.evaluate(() => {
    const p = document.querySelector('.vil-sheet.is-catalog').getBoundingClientRect(), pg = document.querySelector('.vil-cat-page');
    const cut = e => e.scrollWidth > e.clientWidth + 1;
    const bad = [...document.querySelectorAll('.vil-title, .vil-line-name')].filter(cut).map(e => e.textContent); if (bad.length) return `coupé : ${bad.join(', ')}`;
    const out = [...document.querySelectorAll('.vil-cat-item *')].filter(e => { const r = e.getBoundingClientRect(); return r.width >= 2 && r.right > innerWidth; }).map(e => `${e.className} ${e.textContent}`); if (out.length) return `dehors : ${out.join(' ; ')}`;
    const low = [...document.querySelectorAll('.vil-cat-go, .vil-cat-tab')].filter(b => b.offsetHeight < 40).map(b => b.textContent); if (low.length) return `trop petit : ${low.join()}`;
    return document.documentElement.scrollWidth <= innerWidth && pg.scrollWidth <= pg.clientWidth && p.height > innerHeight * 0.8;
  }); check(`${name} : page entière, rien de coupé`, r === true, r === true ? '' : String(r)); };
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true); await s.village(); await coins(s); await s.village();
      const cam = await s.page.evaluate(() => DigVillage._test.cam());
      await s.cat(); await fits(s, '390'); await s.shot('village-390');
      check('cinq onglets, Village d\'abord', (await s.page.locator('.vil-cat-tab').allInnerTexts()).join() === 'Village,Incubation,Artisanat,Cultures,Décorations' && await s.page.locator('.vil-cat-tab.is-on').innerText() === 'Village');
      for (const k of ['eggs', 'craft', 'crops', 'deco']) { await s.tab(k); await fits(s, `390 ${k}`); await s.shot(`${k}-390`); }
      check('champ : décoration, pas une culture', !!await s.info('champ') && await s.page.locator('.vil-cat-item').count() === 2);
      await s.page.goBack(); await pause(400);
      check('Retour du téléphone → carte, cadrage conservé', await s.page.locator('.vil-dock').count() === 1 && JSON.stringify(await s.page.evaluate(() => DigVillage._test.cam())) === JSON.stringify(cam));
      await s.cat(); check('onglet retrouvé à la réouverture', await s.page.locator('.vil-cat-tab.is-on').innerText() === 'Décorations');
      await s.tab('craft'); const f = await s.info('forge'); check('forge : coût réel ligne par ligne, constructible', f.go && /Granite[\s\S]*200 \/ 40/.test(f.txt) && /10\s?000/.test(f.txt), f.txt.replace(/\n/g, ' | '));
      const go = '.vil-cat-item[data-type="forge"] .vil-cat-go';
      await s.page.click(go); await pause(400); await s.shot('pose-390');
      const goSeen = p => p.evaluate(() => { const b = document.querySelector('.vil-place-go .vil-btn-primary').getBoundingClientRect(); return b.bottom <= innerHeight && b.height >= 40; });
      check('pose : bouton de confirmation visible', await goSeen(s.page));
      check('pose : taille et coût rappelés', /3×3/.test(await s.page.innerText('.vil-sheet')) && await s.page.locator('.vil-sheet .vil-line').count() === 4);
      await s.page.locator('.vil-sheet .vil-row .vil-btn').last().click(); await pause(300);
      check('annulé : rien débité, rien construit', qty(A.a.uid, 'granite') === 200 && built(A.a.uid) === 'maison');
      await s.cat(); await s.page.click(go); await pause(300); await s.page.locator('.vil-sheet .vil-btn-primary').dblclick(); await pause(900);
      check('double clic : construit et débité une fois', qty(A.a.uid, 'granite') === 160 && built(A.a.uid) === 'maison,forge', `${qty(A.a.uid, 'granite')} ${built(A.a.uid)}`);
      await s.cat(); await s.tab('craft'); check('limite atteinte : plus de bouton', (await s.info('forge')).go === null && /Maximum/.test((await s.info('forge')).txt)); await s.shot('limite-390');
      // Autre appareil : la place est prise pendant la pose
      await s.tab('deco'); await s.page.click('.vil-cat-item[data-type="fontaine"] .vil-cat-go'); await pause(300);
      const q = qty(A.a.uid, 'quartz'); db.prepare('UPDATE village_plots SET rev = rev + 1 WHERE user_id = ?').run(A.a.uid);
      await s.page.locator('.vil-sheet .vil-btn-primary').click(); await pause(800);
      check('village changé ailleurs : refus clair sans débit', qty(A.a.uid, 'quartz') === q && await s.page.locator('.vil-msg-err').count() === 1, await s.page.innerText('.vil-sheet')); await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 640, true); await s.village(); await coins(s); await s.village(); await s.cat(); await fits(s, '320'); await s.shot('plein-320');
      const e = await s.info('entrepot'); check('12 cases libres mais pas de 3×3 : « Pas assez de place », bouton éteint, coût visible', e.go === false && /Pas assez de place/.test(e.why) && !/Ressources/.test(e.why) && /Pierre/.test(e.txt), e.txt.replace(/\n/g, ' | '));
      await s.tab('craft'); const f = await s.info('forge'); check('place ET ressources : deux motifs', /place/.test(f.why) && /Ressources/.test(f.why), f.why); await fits(s, '320 artisanat'); await s.shot('plein-artisanat-320');
      const r = await s.page.evaluate(async () => { const v = await (await fetch('/api/village')).json(); const x = await fetch('/api/village/build', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'entrepot', x: 16, y: 12, requestId: 'force200abcdef', expectRev: v.rev }) }); return x.status; });
      check('requête forcée : refusée sans débit', r === 409 && qty(A.b.uid, 'gres') === 200 && built(A.b.uid) === 'maison,fontaine', String(r));
      await s.page.click('.vil-cat-grow'); await pause(400); check('« Agrandir » → fiche de parcelle, rien acheté', (await s.page.evaluate(() => DigVillage._test.sel()))?.kind === 'parcel' && qty(A.b.uid, 'pierre') === 300); await s.shot('agrandir-320');
      db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 2, 3, 2)").run(A.b.uid);
      await s.village(); await s.cat(); await s.tab('village'); check('parcelle obtenue : constructible', (await s.info('entrepot')).go === true && await s.page.locator('.vil-cat-tip').count() === 0);
      await s.page.click('.vil-cat-item[data-type="entrepot"] .vil-cat-go'); await pause(400); await s.shot('pose-320');
      check('pose 320 : bâtiment à placer visible au-dessus de la fiche', await s.page.evaluate(() => { const g = DigVillage._test.ghost(), c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(); return r.top + (g.y + g.h / 2) * 32 * c.s - c.y * c.s + r.height / 2 < document.querySelector('.vil-sheet').getBoundingClientRect().top; }));
      check('pose 320 : bouton de confirmation visible', await s.page.evaluate(() => { const b = document.querySelector('.vil-place-go .vil-btn-primary').getBoundingClientRect(); return b.bottom <= innerHeight && b.height >= 40; })); await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.village(); await s.cat(); await fits(s, 'PC'); await s.shot('village-pc'); await s.tab('craft'); await s.shot('artisanat-pc');
      const f = await s.info('forge'); check('sans ressources : motif seul, bouton éteint', f.go === false && /Ressources/.test(f.why) && !/place/.test(f.why), f.why);
      await s.page.keyboard.press('ArrowRight'); await pause(200); check('flèches du clavier : onglet suivant, focus gardé', await s.page.evaluate(() => document.activeElement.dataset.tab) === 'crops'); await s.shot('cultures-pc');
      await s.page.click('.vil-cat-crops'); check('Cultures → mes cultures', (await s.page.evaluate(() => DigVillage._test.sel()))?.kind === 'crops');
      await s.page.click('.vil-x'); await s.cat(); await s.page.click('.vil-scr-back'); check('bouton Village → carte', await s.page.locator('.vil-dock').count() === 1);
      await s.page.evaluate(() => DigVillage.goTo('sanctuaire')); await pause(400); check('lien vers un bâtiment : bon onglet, mis en avant', await s.page.locator('.vil-cat-item.is-focus[data-type="sanctuaire"]').count() === 1); await s.ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 320, 640, true), seen = new Set();
      for (const l of ['en', 'nl', 'es', 'it']) {
        await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village(); await s.cat(); await s.tab('craft');
        const f = await s.info('forge'); seen.add(f.why); check(`${l} : traduit`, !/Pas assez|cat_|no_room|lack_/.test(await s.page.innerText('.vil-sheet')), f.why); await fits(s, l); await s.shot(`artisanat-${l}`);
      }
      check('langues distinctes', seen.size >= 3); await s.ctx.close();
    },
  };
  const names = Object.keys(jobs), done = await Promise.allSettled(names.map(k => jobs[k]()));
  done.forEach((r, i) => { if (r.status === 'rejected') check(`${names[i]} mené à son terme`, false, String(r.reason).split('\n').slice(0, 3).join(' ')); });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 4).join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(results.join('\n')); console.error(e); process.exit(1); });
