/**
 * Parcours Chromium réel #193 — fiche Maison allégée, parcelles verrouillées expliquées, bulles pioche / marteau.
 * Serveur de TEST seulement (base neuve, décisions appliquées : sans NODE_ENV=test). Quatre comptes indépendants en parallèle :
 *  390 maison niv. 1 · 320 niv. 1 en travaux · PC niv. 2 (maximum) · 390 en/nl/es.
 *
 *   RATE_LIMIT=off DB_FILE=test-193.sqlite PORT=3193 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3193 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-house-193.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3193';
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
  const prepare = async (tag, { level = 1, work = false } = {}) => {
    const USER = `mai193${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    const id = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, ?)").run(uid, level).lastInsertRowid;
    if (work) db.prepare('UPDATE village_buildings SET work_target = 2, work_started_ms = ?, work_ends_ms = ? WHERE id = ?').run(Date.now(), Date.now() + 3600_000, id);
    const cr = db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'premiers_pas', 'mousselin', ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`);
    cr.run(crypto.randomUUID(), crypto.randomUUID(), uid, uid, uid);
    return USER;
  };
  const accounts = { n1: await prepare('a'), work: await prepare('b', { work: true }), n2: await prepare('c', { level: 2 }), lang: await prepare('d') };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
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
    return { ctx, page, village, parcel, shot: n => page.screenshot({ path: `${SHOTS}/v193-${n}.png` }) };
  };
  const houseScreen = async (s, name) => {
    await s.page.evaluate(() => { for (let i = 0; i < 5 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); });
    await s.page.evaluate(() => DigVillage.goTo('maison')); await s.page.waitForSelector('.vil-sec-dig'); await pause(500);
    const r = await s.page.evaluate(() => {
      const scr = document.querySelector('.vil-bscreen');
      return { txt: scr.innerText, first: scr.querySelector('.vil-sec').className, lv: (scr.innerText.match(/Niv(eau|\.) \d( \/ \d)?/g) || []).filter(x => x.includes('/')).length, badge: scr.querySelectorAll('.vil-hero-lv').length,
        top: Math.round(scr.querySelector('.vil-sec-dig').getBoundingClientRect().bottom), h: innerHeight, over: document.documentElement.scrollWidth > innerWidth + 1, up: !!scr.querySelector('.vil-up-go'), move: /Déplacer/.test(scr.innerText) };
    });
    check(`${name} : plus de « En bref » ni de couronne`, !/en bref|couronne|diagonal|achetables/i.test(r.txt));
    check(`${name} : Diglings en première section, visibles sans défiler`, /vil-sec-dig/.test(r.first) && r.top <= r.h, `${r.top} / ${r.h}`);
    check(`${name} : niveau écrit une fois, bouton déplacer, sans débordement`, r.lv === 1 && r.badge === 0 && r.move && !r.over);
    return r;
  };
  const bubbles = async (s, name) => {
    const b = await s.page.evaluate(() => [...document.querySelectorAll('.vil-bub')].map(x => { const r = x.getBoundingClientRect(); return { l: x.getAttribute('aria-label'), t: x.innerText.replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim(), x: r.left, r: innerWidth - r.right, b: innerHeight - r.bottom, w: r.width, h: r.height, img: !!x.querySelector('img') }; }));
    const mine = b[0], build = b[b.length - 1];
    check(`${name} : pioche à gauche, marteau à droite, sans texte, ≥ 44 px`, mine.x < 30 && build.r < 30 && b.every(x => !x.t && x.w >= 44 && x.h >= 44 && x.b >= 0 && x.l), JSON.stringify(b.map(x => [x.l, x.img])));
    return b;
  };
  const jobs = {
    n1: async () => {
      const s = await open(accounts.n1, 390, 844, true); await s.village(); await bubbles(s, '390'); await s.shot('carte-390');
      let p = await s.parcel(4, 4); check('niv. 1 : parcelle de niveau 2 → niveau 2 et bouton', /niveau 2 pour débloquer/.test(p.txt) && p.go && !/couronne/i.test(p.txt), p.txt.replace(/\n/g, ' | ')); await s.shot('verrou-390');
      await s.page.click('.vil-parcel-house'); await s.page.waitForSelector('.vil-sec-dig'); check('raccourci → fiche Maison', true);
      await s.page.evaluate(() => DigVillage.goUp());
      p = await s.parcel(1, 2); check('trop loin → future amélioration, aucun bouton', /future amélioration/.test(p.txt) && !p.go && !/niveau \d/.test(p.txt), p.txt.replace(/\n/g, ' | '));
      p = await s.parcel(2, 3); check('achetable mais trop cher : recette et ressources manquantes, pas de verrou', /à acheter/.test(p.txt) && /Il te manque/.test(p.txt) && !p.go);
      const r = await houseScreen(s, '390 niv. 1'); check('niv. 1 : phrase utile et amélioration', /Améliore ta maison pour agrandir ton village/.test(r.txt) && r.up); await s.shot('maison-390');
      await s.page.evaluate(() => DigVillage.goUp()); await s.page.waitForSelector('.vil-dock');
      await s.page.click('.vil-bub-build'); check('marteau → menu Construire', await s.page.locator('.vil-cat').count() === 1 && await s.page.locator('.vil-dock').count() === 0); await s.shot('construire-390');
      await s.page.goBack(); await pause(400); check('Retour du téléphone → carte', await s.page.locator('.vil-dock').count() === 1);
      await s.page.click('.vil-crops-open'); check('cultures toujours accessibles', (await s.page.evaluate(() => DigVillage._test.sel()))?.kind === 'crops'); await s.page.goBack(); await pause(400);
      await s.page.click('.vil-bub-mine'); await pause(400); check('pioche → mine', await s.page.evaluate(() => isViewActive('dig') && !document.documentElement.classList.contains('vil-open')));
      await s.ctx.close();
    },
    work: async () => {
      const s = await open(accounts.work, 320, 640, true); await s.village(); await bubbles(s, '320'); await s.shot('carte-320');
      const p = await s.parcel(4, 4); check('travaux : déblocage à la fin des travaux', /fin des travaux/.test(p.txt) && p.go, p.txt.replace(/\n/g, ' | ')); await s.shot('verrou-320');
      await houseScreen(s, '320 travaux'); await s.shot('maison-320'); await s.ctx.close();
    },
    n2: async () => {
      const s = await open(accounts.n2, 1280, 900, false); await s.village(); await bubbles(s, 'PC'); await s.shot('carte-pc');
      let p = await s.parcel(4, 4); check('niv. 2 : parcelle devenue achetable', /à acheter/.test(p.txt));
      p = await s.parcel(5, 5); check('niv. max : future amélioration, aucun niveau 3', /future amélioration/.test(p.txt) && !p.go && !/niveau 3/.test(p.txt)); await s.shot('verrou-pc');
      const r = await houseScreen(s, 'PC niv. 2'); check('niv. max annoncé, aucune incitation à améliorer', /Niveau maximum atteint/.test(r.txt) && !r.up && !/Améliore ta maison/.test(r.txt)); await s.shot('maison-pc'); await s.ctx.close();
    },
    lang: async () => {
      const s = await open(accounts.lang, 390, 844, true);
      for (const [l, re, mine] of [['en', /Upgrade your house to level 2/, 'Go to the mine'], ['nl', /Verbeter je huis naar niveau 2/, 'Naar de mijn'], ['es', /Mejora tu casa al nivel 2/, 'Ir a la mina']]) {
        await s.page.evaluate(x => localStorage.setItem('dig_lang', x), l); await s.village();
        check(`${l} : bulle nommée`, await s.page.getAttribute('.vil-bub-mine', 'aria-label') === mine);
        const p = await s.parcel(4, 4); check(`${l} : parcelle expliquée`, re.test(p.txt), p.txt.replace(/\n/g, ' | '));
      }
      await s.ctx.close();
    },
  };
  const names = Object.keys(jobs), done = await Promise.allSettled(names.map(k => jobs[k]()));
  done.forEach((r, i) => { if (r.status === 'rejected') check(`${names[i]} mené à son terme`, false, String(r.reason).split('\n').slice(0, 3).join(' ')); });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 4).join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(results.join('\n')); console.error(e); process.exit(1); });
