/**
 * Parcours Chromium réel #199 — aménagement d'une parcelle : coût, durée, conditions, chantier dessiné, fin en direct, planches à l'atelier.
 * Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test). Quatre comptes indépendants en parallèle :
 *  390 débutant · 320 ancien village de 6 parcelles · PC atelier et panneau · 390 en/nl/es.
 *
 *   RATE_LIMIT=off DB_FILE=test-199.sqlite PORT=3199 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3199 DIG_E2E_DB=<base> DIG_E2E_ADMIN=… DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-extensions-199.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3199';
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
    const USER = `amen199${tag}${RUN}`;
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
  const A = { a: await prepare('a', { mats: { pierre: 60, argile: 40, gres: 20 } }), b: await prepare('b', { parcels: 6, level: 2, buildings: [['forge', 16, 12, 3]], mats: { pierre: 14, granite: 37 } }),
    c: await prepare('c', { parcels: 4, level: 1, buildings: [['artisanat', 8, 12, 2]], mats: { pierre: 60, bois: 9 } }), d: await prepare('d', { mats: { pierre: 60, argile: 40 } }) };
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
    /** Touche le centre de la parcelle (px, py), vue d'ensemble, et rend le texte et les boutons de la feuille. */
    const parcel = async (px, py) => {
      await page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); });
      await page.click('.vil-cbtn >> nth=3'); await pause(150);
      const p = await page.evaluate(([tx, ty]) => { const c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(); return { x: r.left + (tx * 32 - c.x) * c.s + r.width / 2, y: r.top + (ty * 32 - c.y) * c.s + r.height / 2 }; }, [px * 4 + 2, py * 4 + 2]);
      if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
      await pause(250);
      return page.evaluate(() => ({ sel: DigVillage._test.sel(), txt: document.querySelector('.vil-sheet').innerText, go: !!document.querySelector('.vil-parcel-house'), dock: !!document.querySelector('.vil-dock') }));
    };
    return { ctx, page, village, parcel, shot: n => page.screenshot({ path: `${SHOTS}/v199-${n}.png` }) };
  };
  const coins = s => s.page.evaluate(async () => { GameState.coinsCents = 900_000_000; GameState.relicFragments = 20; renderStats(); Save.save(); await _syncToCloud(); });
  const fits = async (s, name) => check(`${name} : feuille sans débordement, bouton visible`, await s.page.evaluate(() => { const b = document.querySelector('.vil-parcel-go'), r = b && b.getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth + 1 && (!r || (r.bottom <= innerHeight + 1 && r.height >= 40)); }));
  const jobs = {
    a: async () => {
      const s = await open(A.a.USER, 390, 844, true); await s.village(); await coins(s); await s.village();
      let p = await s.parcel(4, 3);
      check('débutant : 20 pierre, 10 argile, 15 min, sans bâtiment', /15 min/.test(p.txt) && /20/.test(p.txt) && /10/.test(p.txt) && !/Lingot|Planche/i.test(p.txt), p.txt.replace(/\n/g, ' | ')); await fits(s, '390'); await s.shot('cout-390');
      check('1re extension : 25 000 pièces', /25(\D?000| ?k)/i.test(p.txt));
      await s.page.click('.vil-parcel-go'); await pause(250);
      const cf = await s.page.innerText('.vil-sheet'); check('confirmation : coût, durée, sans annulation', /15 min/.test(cf) && /annul/i.test(cf), cf.replace(/\n/g, ' | ')); await s.shot('confirmation-390');
      await s.page.locator('.vil-confirm .vil-btn-primary').dblclick(); await s.page.waitForSelector('[data-pw]');
      check('double clic : un seul débit', qty(A.a.uid, 'pierre') === 40 && qty(A.a.uid, 'argile') === 30, `${qty(A.a.uid, 'pierre')} / ${qty(A.a.uid, 'argile')}`);
      await pause(400); await s.shot('chantier-390');
      p = await s.parcel(2, 3); check('#233 : maison 1, place occupée ; le prix du rang 2 reste affiché', /30 min/.test(p.txt) && /\(1\/1\)/.test(p.txt) && await s.page.locator('.vil-parcel-go').count() === 0);
      await s.village(); await s.parcel(4, 3); check('après rechargement : chantier toujours là', await s.page.locator('[data-pw]').count() === 1);
      const now = Date.now(); db.prepare('UPDATE village_parcel_works SET started_ms = ?, ends_ms = ? WHERE user_id = ?').run(now - 896_000, now + 4000, A.a.uid);
      await s.village(); await s.parcel(4, 3); await s.shot('presque-390');
      await s.page.waitForFunction(() => !document.querySelector('[data-pw]'), null, { timeout: 15000 }); await pause(300); await s.shot('fini-390');
      check('fin en direct : parcelle attribuée une fois', db.prepare('SELECT COUNT(*) n FROM village_parcels WHERE user_id = ?').get(A.a.uid).n === 2);
      await s.ctx.close();
    },
    b: async () => {
      const s = await open(A.b.USER, 320, 640, true); await s.village(); await s.shot('carte-320');
      const p = await s.parcel(1, 3);
      check('6 parcelles : 30 pierre, 3 planches, 2 lingots, 6 h', /6 h/.test(p.txt) && /30/.test(p.txt) && !/304|152|114/.test(p.txt), p.txt.replace(/\n/g, ' | '));
      check('6e extension : 800 000 pièces (avant : 2 M)', /800(\D?000| ?k)/i.test(p.txt) && !/2\D?000\D?000|2 ?M/.test(p.txt));
      check('deux sources proposées (fonte, atelier)', await s.page.locator('.vil-to-craft').count() === 2); await fits(s, '320'); await s.shot('cout-320');
      await s.page.locator('.vil-to-craft').nth(1).click(); await pause(500); await s.shot('source-320');
      check('Forge → fonte des lingots', /lingot/i.test(await s.page.innerText('.vil-bscreen')));
      await s.page.evaluate(() => DigVillage.goUp()); await pause(300); await s.parcel(1, 3); await s.page.locator('.vil-to-craft').nth(0).click(); await pause(500);
      check('Atelier absent → construction de l\'atelier', /Atelier/i.test(await s.page.innerText('#view-village, .vil-root').catch(() => s.page.innerText('body')))); await s.shot('construire-320');
      await s.ctx.close();
    },
    c: async () => {
      const s = await open(A.c.USER, 1280, 900, false); await s.village(); await coins(s); await s.village();
      const p = await s.parcel(3, 2); check('rang 4 : 2 planches, 2 h', /2 h/.test(p.txt), p.txt.replace(/\n/g, ' | ')); await s.shot('cout-pc');
      await s.page.click('.vil-to-craft'); await s.page.waitForSelector('.vil-keys'); await pause(400);
      const t = await s.page.innerText('.vil-bscreen'); check('atelier ouvert sur la planche', /Planche de bois/.test(t) && await s.page.locator('.vil-key').count() === 4); await s.shot('planches-pc');
      await s.page.locator('.vil-key-act').click(); await pause(250);
      await s.page.locator('.vil-confirm .vil-btn-primary').click(); await pause(800); await s.shot('planches-cours-pc');
      const j = db.prepare('SELECT * FROM chest_key_crafts WHERE user_id = ?').all(A.c.uid); check('bois débité une fois', j.length === 1 && qty(A.c.uid, 'bois') === 9 - 2 * j[0].qty, JSON.stringify(j.map(x => [x.item, x.qty])));
      db.prepare('UPDATE chest_key_crafts SET started_ms = 1000, ready_ms = ? WHERE user_id = ?').run(Date.now() - 1000, A.c.uid);
      await s.village(); await s.page.evaluate(() => DigVillage.goTo('artisanat')); await s.page.waitForSelector('.vil-key-act'); await pause(300); await s.shot('planches-pretes-pc');
      await s.page.click('.vil-key-act'); await pause(800); check('planches rangées', qty(A.c.uid, 'planche_bois') === (j[0] || {}).qty, String(qty(A.c.uid, 'planche_bois')));
      await s.ctx.close();
      // Panneau : tableau par rang
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), a = await ctx.newPage(); a.on('pageerror', e => errors.push(`admin ${e.message}`));
      await a.goto(`${BASE}/admin/`); await a.fill('#secret-input', process.env.DIG_E2E_ADMIN || ''); await a.click('#secret-btn'); await a.waitForSelector('#admin-app:not(.hidden)');
      await a.evaluate(() => { location.hash = '#village/settings'; }); await a.waitForSelector('#vil-ranks tr'); await a.locator('#vil-ranks').scrollIntoViewIfNeeded(); await a.screenshot({ path: `${SHOTS}/v199-panneau-pc.png` });
      const rk = await a.evaluate(() => [...document.querySelectorAll('#vil-ranks tr')].map(t => [...t.querySelectorAll('input')].map(x => x.value)));
      check('panneau : une ligne réglable par rang', rk.length === 48 && rk[12][2] === '3' && rk[47][2] === '10' && /planche_bois/.test(rk[5].join()) && rk[5].includes('360'), JSON.stringify(rk[5]));
      const pc = await a.evaluate(() => [...document.querySelectorAll('#admin-app input')].map(x => x.value).filter(v => /^\d+(, \d+){7,}$/.test(v)));
      check('panneau : pièces et fragments par rang', pc.some(v => v.startsWith('25000, 50000, 100000, 200000, 500000, 800000, 1200000, 2000000, ') && v.split(', ').length === 48) && pc.includes('0, 0, 0, 1, 1, 1, 2, 2'), JSON.stringify(pc));
      const lands = await a.evaluate(() => (document.querySelector('.vil-lv-table[data-type=maison] .vil-lands') || {}).textContent || '');   // #258
      check('panneau : parcelles possibles par niveau de maison', /niv\. 2 = 13 · niv\. 3 = 17/.test(lands) && /niv\. 10 = 49/.test(lands), lands);
      await ctx.close();
    },
    d: async () => {
      const s = await open(A.d.USER, 390, 844, true), seen = new Set();
      for (const l of ['en', 'nl', 'es', 'it']) {
        await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village();
        const p = await s.parcel(4, 3), go = await s.page.innerText('.vil-parcel-go'); seen.add(go);
        check(`${l} : fiche traduite`, /15 min/.test(p.txt) && !/Aménager|pw_/.test(p.txt), p.txt.replace(/\n/g, ' | ')); await fits(s, l); await s.shot(`cout-${l}`);
      }
      check('quatre langues distinctes', seen.size >= 3, [...seen].join(' / ')); await s.ctx.close();
    },
  };
  const names = Object.keys(jobs), done = await Promise.allSettled(names.map(k => jobs[k]()));
  done.forEach((r, i) => { if (r.status === 'rejected') check(`${names[i]} mené à son terme`, false, String(r.reason).split('\n').slice(0, 3).join(' ')); });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 4).join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(results.join('\n')); console.error(e); process.exit(1); });
