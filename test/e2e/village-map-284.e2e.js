/**
 * Parcours Chromium réel #284 — carte du village sans bord : 11/13 (capture du propriétaire), 17 parcelles, 49 en losange, ligne vers chaque côté, coordonnées
 * négatives (aménager, construire, déplacer), deux appareils, zoom et déplacement aux limites, durée du dessin. Serveur de TEST seulement.
 *
 *   RATE_LIMIT=off DB_FILE=test-284.sqlite PORT=3184 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3184 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-map-284.e2e.js
 *   DIG_E2E_BEFORE=1 : captures seules (ancienne version). DIG_E2E_PART=vues | cotes : moitié du parcours (à lancer ensemble, même serveur).
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3184';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = `${Date.now() % 1000000}${(process.env.DIG_E2E_PART || '').slice(0, 1)}`, BEFORE = process.env.DIG_E2E_BEFORE === '1', PART = process.env.DIG_E2E_PART || '';
if (BEFORE && PART === 'cotes') process.exit(0);
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ` — ${extra}` : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const diamond = n => { const l = []; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) l.push([3 + x, 3 + y]); return l.sort((a, b) => Math.abs(a[0] - 3) + Math.abs(a[1] - 3) - Math.abs(b[0] - 3) - Math.abs(b[1] - 3)).slice(0, n); };
const line = (dx, dy, n) => Array.from({ length: n }, (_, i) => [3 + dx * i, 3 + dy * i]);

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const prepare = async (tag, level, parcels, more = []) => {
    const user = `m284${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, email: `${user}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    parcels.forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, w, l] of [['maison', 12, 12, 4, level], ...more]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, w, l);
    for (const [k, q] of Object.entries({ pierre: 400, gres: 400, granite: 90, argile: 90, charbon: 90, minerai_fer: 90, planche_bois: 60, lingot_fer: 40 })) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)').run(uid, k, q);
    return { user, uid };
  };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h) => {
    const touch = w < 1000, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /village|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const s = { page, ctx,
      village: async () => {
        await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
        await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
        await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(900);
      },
      ctl: async i => { await page.click(`.vil-cbtn >> nth=${i}`); await pause(250); },
      at: (x, y) => page.evaluate(([tx, ty]) => { const c = DigVillage._test.cam(), r = document.querySelector('.vil-canvas').getBoundingClientRect(); return { x: r.left + (tx * 32 - c.x) * c.s + r.width / 2, y: r.top + (ty * 32 - c.y) * c.s + r.height / 2 }; }, [x, y]),
      tap: async (px, py) => {
        await page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); }); await s.ctl(3);
        const p = await s.at(px * 4 + 2, py * 4 + 2); if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await pause(350);
      },
      keys: async k => { await page.evaluate(key => { const c = document.querySelector('.vil-canvas'); for (let i = 0; i < 40; i++) c.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); }, k); await pause(300); },
      sheet: async () => (await page.innerText('.vil-sheet')).replace(/\n+/g, ' | '),
      coins: () => page.evaluate(async () => { GameState.coinsCents = 9_000_000_000; GameState.relicFragments = 90; renderStats(); Save.save(); await _syncToCloud(); }),
      view: () => page.evaluate(async () => (await fetch('/api/village')).json()),
      shot: n => page.screenshot({ path: `${SHOTS}/v284-${BEFORE ? 'avant' : 'apres'}-${n}.png` }),
      // Le fond noir d'avant (#16221a) ne doit apparaître nulle part, et la brume ne couvre ni parcelle utile ni première rangée de forêt
      clean: name => page.evaluate(() => {
        const c = document.querySelector('.vil-canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] === 0x16 && d[i + 1] === 0x22 && d[i + 2] === 0x1a) dark++;
        const l = DigVillage._test.land(), m = l.mist; let hidden = 0;
        for (let j = 0; j < m.H; j++) for (let i = 0; i < m.W; i++) { const x = m.x0 + Math.floor(i * m.w / m.W), y = m.y0 + Math.floor(j * m.h / m.H), k = l.cells.get(`${x},${y}`); if (k && k.d === 0 && m.a[j * m.W + i]) hidden++; }
        return { dark, hidden };
      }).then(r => check(`${name} : aucun vide noir, aucune parcelle voilée`, !r.dark && !r.hidden, JSON.stringify(r))),
      // Dessins répétés en déplaçant la carte : durée médiane et pire
      perf: async name => { const r = await page.evaluate(async () => { const c = document.querySelector('.vil-canvas'), t = []; for (let i = 0; i < 24; i++) { c.dispatchEvent(new KeyboardEvent('keydown', { key: i % 2 ? 'ArrowLeft' : 'ArrowRight', bubbles: true })); await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); t.push(DigVillage._test.paintMs()); } t.sort((a, b) => a - b); return { med: +t[12].toFixed(1), max: +t[23].toFixed(1) }; }); check(`${name} : dessin fluide`, r.med < 16, `médiane ${r.med} ms, pire ${r.max} ms`); } };
    return s;
  };
  const eleven = diamond(13).slice(0, 11), bld = [['forge', 16, 12, 3, 1], ['artisanat', 8, 12, 2, 1]];
  const sizes = BEFORE ? [[390, 844], [1280, 900]] : [[320, 640], [390, 844], [430, 932], [820, 1180], [1280, 900]];
  if (PART !== 'cotes') {
  const A = await prepare('a', 2, eleven, bld), D = await prepare('d', 10, diamond(49), bld);
  await Promise.all([[A, '11'], [D, '49']].map(async ([who, tag]) => {   // deux onglets à la fois au plus : machine partagée
    for (const [w, h] of sizes) {
      const s = await open(who.user, w, h), n = `${tag}-${w}`;
      await s.village(); await s.shot(`${n}-centre`); await s.ctl(3); await s.shot(`${n}-tout`);
      if (w !== 820) await s.perf(n);
      if (!BEFORE) {
        await s.clean(n);
        if (w === 390 || w === 1280) {
          await s.page.evaluate(() => { for (let i = 0; i < 12; i++) document.querySelectorAll('.vil-cbtn')[1].click(); }); await pause(300); await s.clean(`${n} zoom minimum`); await s.shot(`${n}-min`);
          await s.ctl(2); await s.keys('ArrowUp'); await s.clean(`${n} bord nord`); await s.shot(`${n}-nord`);
          await s.keys('ArrowRight'); await s.clean(`${n} angle`); await s.shot(`${n}-angle`);
        }
      }
      await s.ctx.close();
    }
  }));
  }
  if (!BEFORE && PART !== 'vues') {
    // Chaque direction, au-delà de l'ancienne carte : maison 6 (distance 4), voisine hors de 0…6
    const dirs = { nord: [0, -1], sud: [0, 1], est: [1, 0], ouest: [-1, 0] };
    for (const [name, [dx, dy]] of Object.entries(dirs)) {
      const u = await prepare(name[0] + name.length, 6, [...line(dx, dy, 4), ...diamond(5).slice(1).filter(([x, y]) => x !== 3 + dx || y !== 3 + dy)], bld.slice(0, 0)), s = await open(u.user, 390, 844);
      await s.village(); await s.coins(); await s.village();
      const cam0 = await s.page.evaluate(() => DigVillage._test.cam()), t = [3 + dx * 4, 3 + dy * 4];
      await s.tap(...t); await s.shot(`${name}-1`);
      const go = s.page.locator('.vil-sheet .vil-btn-primary').first(); check(`${name} : parcelle ${t} aménageable`, await go.count() && await go.isEnabled(), (await s.sheet()).slice(0, 120));
      await go.click(); await pause(400); const yes = s.page.locator('.vil-confirm .vil-btn-primary, .vil-sheet .vil-btn-primary').first(); if (await yes.count()) await yes.click(); await pause(900);
      let v = await s.view(); check(`${name} : travaux lancés`, v.parcelWorks.some(w => w.px === t[0] && w.py === t[1]), JSON.stringify(v.parcelWorks.map(w => [w.px, w.py])));
      await s.page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); }); await s.ctl(3); await s.clean(`${name} en travaux`); await s.shot(`${name}-2-travaux`);
      const edge = await s.page.evaluate(([x, y]) => { const c = DigVillage._test.land().cells; return [-1, 0, 1].flatMap(j => [-1, 0, 1].map(i => c.get(`${x + i},${y + j}`)?.d ?? 9)).every(d => d <= 1); }, [t[0] + dx, t[1] + dy]);
      check(`${name} : forêt complète autour de la parcelle suivante`, edge);
      db.prepare("UPDATE village_parcel_works SET started_ms = 1, ends_ms = 2 WHERE user_id = ?").run(u.uid);
      const other = await open(u.user, 1280, 900); await other.village(); v = await other.view();
      check(`${name} : parcelle acquise, vue sur un deuxième appareil`, v.parcels.some(p => p.px === t[0] && p.py === t[1]) && new Set(v.parcels.map(p => `${p.px},${p.py}`)).size === v.parcels.length, v.parcels.length);
      await other.shot(`${name}-3-pc`);
      await other.coins();
      const spot = await other.page.evaluate(async ([px, py]) => {   // le deuxième appareil a pris la main en s'ouvrant
        const rev = (await (await fetch('/api/village')).json()).rev;
        const r = await fetch('/api/village/build', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'puits', x: px * 4 + 1, y: py * 4 + 1, requestId: `e2e-284-${Date.now()}`, expectRev: rev, controllerId: _tabId }) });
        return { s: r.status, b: await r.text() };
      }, t);
      await other.village(); v = await other.view(); const b = v.buildings.find(x => x.type === 'puits');
      check(`${name} : bâtiment posé sur la nouvelle parcelle`, b && b.x === t[0] * 4 + 1 && b.y === t[1] * 4 + 1, b ? `${b.x},${b.y}` : `${spot.s} ${spot.b.slice(0, 90)}`);
      const h = v.buildings.find(x => x.type === 'maison'); check(`${name} : maison immobile`, h.x === 12 && h.y === 12 && Number.isFinite(cam0.x));
      if (b) { await other.shot(`${name}-4-bati`); }
      await other.ctx.close(); await s.ctx.close();
    }
    const L = await prepare('l', 10, line(0, -1, 25), []), s = await open(L.user, 390, 844);   // extrême : tout vers le nord
    await s.village(); await s.ctl(3); await s.clean('ligne de 25 au nord'); await s.perf('ligne de 25 au nord'); await s.shot('ligne-25'); await s.ctx.close();
  }
  await browser.close();
  console.log(results.join('\n')); if (errors.length) console.log('ERREURS\n' + [...new Set(errors)].join('\n'));
  const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.length - bad}/${results.length}`); process.exit(bad || errors.length ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
