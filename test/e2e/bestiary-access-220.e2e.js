/**
 * Parcours Chromium réel #220 — Bestiaire depuis « Mes Diglings » : bulle de la carte, maison, Collection ; avec et sans Digling, sans village ;
 * défilement, caméra, retours écran et téléphone, cinq langues. Serveur de TEST seulement (base neuve).
 *
 *   RATE_LIMIT=off DB_FILE=test-220.sqlite PORT=3220 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3220 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/bestiary-access-220.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3220';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000;
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ` — ${extra}` : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF);
  const prepare = async (tag, { village = true, diglings = 0 } = {}) => {
    const USER = `bes220${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    if (village) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    }
    for (let i = 0; i < diglings; i++) db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'premiers_pas', 'mousselin', ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(crypto.randomUUID(), crypto.randomUUID(), uid * 100 + i, uid, uid);
    return USER;
  };
  const many = await prepare('a', { diglings: 14 }), own = { 390: many, 320: await prepare('d', { diglings: 14 }), pc: await prepare('e', { diglings: 14 }) },   // une session de jeu par compte
     none = await prepare('b'), bare = await prepare('c', { village: false });
  const count = () => db.prepare('SELECT COUNT(*) n FROM creatures').get().n, before = count();
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, touch, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    await page.goto(BASE + '/');
    await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
    await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-bub-diglings'); await pause(700);
    return { ctx, page, shot: n => page.screenshot({ path: `${SHOTS}/r220-${n}.png` }) };
  };
  const cam = p => p.evaluate(() => { const x = DigVillage._test.cam(); return [x.x, x.y, x.s].join(); });
  const title = p => p.innerText('.vil-top .vil-title');
  const pos = p => p.evaluate(() => DigBack._pos());
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.crm *')].some(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const scr = (p, set) => p.evaluate(v => { for (let n = document.querySelector('.crm').parentElement; n; n = n.parentElement) if (/auto|scroll/.test(getComputedStyle(n).overflowY)) { if (v != null) n.scrollTop = v; return Math.round(n.scrollTop); } return -1; }, set);
  const clickJs = (p, s) => p.evaluate(x => document.querySelector(x).click(), s);   // sans que Playwright ne fasse défiler

  await Promise.all([['390', 390, 844, true], ['320', 320, 640, true], ['pc', 1280, 900, false]].map(async ([name, w, h, touch]) => {
    const s = await open(own[name], w, h, touch), p = s.page;
    if (touch) { await p.click('.vil-cbtn >> nth=0'); await pause(200); }
    const c0 = await cam(p);
    await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-row'); await pause(300); await s.shot(`liste-${name}`);
    const bt = await p.evaluate(() => { const r = document.querySelector('.cr-bopen').getBoundingClientRect(); return { t: r.top, h: r.height, first: r.top < document.querySelector('.crm-row').getBoundingClientRect().top }; });
    check(`${name} : bouton Bestiaire en tête, ≥ 44 px, sans débordement`, bt.first && bt.h >= 44 && bt.t < 200 && !(await wide(p)), JSON.stringify(bt));
    const y = await scr(p, 120), p1 = await pos(p);
    await clickJs(p, '.cr-bopen'); await p.waitForSelector('.cr-bgrid'); await pause(300); await s.shot(`bestiaire-${name}`);
    check(`${name} : bestiaire en haut, titre, un niveau de retour`, (await title(p)) === 'Bestiaire' && await scr(p) === 0 && await pos(p) === p1 + 1 && !(await wide(p)), `${p1}→${await pos(p)}`);
    if (!touch) check('pc : bestiaire en pleine largeur', await p.evaluate(() => document.querySelector('.cr-bgrid').offsetWidth > 0.95 * document.querySelector('.crm').clientWidth));
    const secret = await p.evaluate(() => [...document.querySelectorAll('.cr-btile:not(.is-found)')].every(t => t.querySelector('.cr-bname').textContent === '???'));
    check(`${name} : espèces non découvertes masquées`, secret && await p.locator('.cr-btile:not(.is-found)').count() > 5);
    const y2 = await scr(p, 300), key = await p.evaluate(() => { const t = [...document.querySelectorAll('.cr-btile')].pop(); t.click(); return t.dataset.sp; }); await pause(300); await s.shot(`espece-${name}`);
    check(`${name} : espèce ouverte, un seul bouton retour`, (await title(p)) === '???' && await p.locator('.cr-bsheet').count() === 1 && await p.locator('.cr-bback').count() === 0 && await scr(p) === 0 && await pos(p) === p1 + 2);
    if (touch) await p.goBack(); else await p.click('.vil-scr-back'); await pause(400);
    check(`${name} : espèce → bestiaire, place et focus gardés`, await p.locator('.cr-bgrid').count() === 1 && await scr(p) === y2 && await p.evaluate(() => document.activeElement.dataset.sp) === key, `${y2} / ${await scr(p)}`);
    if (touch) await p.goBack(); else await p.click('.vil-scr-back'); await pause(400);
    check(`${name} : bestiaire → Mes Diglings, même place`, (await title(p)) === 'Mes Diglings' && await p.locator('.crm-row').count() === 14 && await scr(p) === y && await pos(p) === p1, `${y} / ${await scr(p)}`);
    if (touch) await p.goBack(); else await p.click('.vil-scr-back'); await pause(400);
    check(`${name} : Mes Diglings → carte, caméra et zoom gardés`, await p.locator('.vil-dock').count() === 1 && await cam(p) === c0);

    // Maison : liste → bestiaire → liste → maison, puis entrée directe
    await p.evaluate(() => DigVillage.goTo('maison')); await p.waitForSelector('.vil-sec-dig .cr-bopen'); await pause(300); await s.shot(`maison-${name}`);
    await p.click('.vil-dig-tile'); await p.waitForSelector('.crm-row'); await pause(300);
    const h1 = await scr(p, 100); await clickJs(p, '.cr-bopen'); await p.waitForSelector('.cr-bgrid'); await pause(200);
    await p.click('.vil-scr-back'); await pause(300);
    check(`${name} : maison, liste → bestiaire → liste, même place`, /Mes Diglings$/.test(await title(p)) && await scr(p) === h1, `${h1} / ${await scr(p)}`);
    await p.click('.vil-scr-back'); await pause(300); await p.click('.vil-sec-dig .cr-bopen'); await p.waitForSelector('.cr-bgrid'); await p.locator('.cr-btile').last().click(); await pause(200);
    await p.goBack(); await pause(300); const mid = await title(p); await p.goBack(); await pause(300);
    check(`${name} : maison → bestiaire direct → espèce → bestiaire → maison`, mid === 'Bestiaire' && await p.locator('.vil-sec-dig .cr-bopen').count() === 1 && await p.locator('.cr-bgrid').count() === 0);
    await p.goBack(); await pause(300); check(`${name} : maison → carte`, await p.locator('.vil-dock').count() === 1 && await cam(p) === c0);

    // Collection : inchangée, y compris après un passage par le village
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures'); }); await p.waitForSelector('.cr-seg'); await p.click('.cr-seg-btn >> nth=1'); await p.waitForSelector('#creatures-panel .cr-bgrid');
    await p.locator('#creatures-panel .cr-btile').last().click(); await pause(200); const inBack = await p.locator('#creatures-panel .cr-bback').count(); await p.goBack(); await pause(300);
    check(`${name} : Collection → Diglings → Bestiaire intact`, inBack === 1 && await p.locator('#creatures-panel .cr-bgrid').count() === 1 && !(await p.locator('.cr-bopen').count()));
    await s.ctx.close();
  }));
  { // Village sans aucun Digling : liste vide et maison
    const s = await open(none, 320, 640, true), p = s.page;
    await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-empty'); await pause(200); await s.shot('vide-320'); await p.click('.cr-bopen'); await p.waitForSelector('.cr-bgrid'); await p.goBack(); await pause(300);
    check('sans Digling : bestiaire puis retour à la liste vide', await p.locator('.crm-empty').count() === 1); await p.goBack(); await pause(300);
    await p.evaluate(() => DigVillage.goTo('maison')); await p.waitForSelector('.vil-dig-empty'); await pause(200); await s.shot('maison-vide-320'); await p.click('.vil-sec-dig .cr-bopen'); await p.waitForSelector('.cr-bgrid');
    check('sans Digling : bestiaire depuis la maison, sans débordement', !(await wide(p))); await s.ctx.close();
  }
  { // Ni village, ni maison, ni Digling
    const s = await open(bare, 390, 844, true), p = s.page;
    await p.click('.vil-bub-diglings'); await p.click('.cr-bopen'); await p.waitForSelector('.cr-bgrid'); await p.locator('.cr-btile').last().click(); await pause(200);
    await p.goBack(); await pause(200); await p.goBack(); await pause(200); await p.goBack(); await pause(300);
    check('sans maison : trois retours jusqu\'à l\'accueil du village', await p.locator('.vil-acq-art').count() === 1); await s.ctx.close();
  }
  for (const [l, t, b] of [['en', 'My Diglings', 'Bestiary'], ['nl', 'Mijn Diglings', 'Bestiarium'], ['es', 'Mis Diglings', 'Bestiario'], ['it', 'I miei Diglings', 'Bestiario']]) {
    const s = await open(many, 320, 640, true, l), p = s.page;
    await p.click('.vil-bub-diglings'); await p.waitForSelector('.crm-row'); const t1 = await title(p), txt = await p.innerText('.cr-bopen'), cut = await p.evaluate(() => { const e = document.querySelector('.cr-bopen'); return e.scrollWidth > e.clientWidth + 1; });
    await p.click('.cr-bopen'); await p.waitForSelector('.cr-bgrid'); await pause(200); await s.shot(`bestiaire-${l}-320`);
    check(`${l} : textes traduits, rien de coupé`, t1 === t && txt.includes(b) && !cut && (await title(p)) === b && !(await wide(p)), `${t1} · ${txt}`); await s.ctx.close();
  }
  check('aucun Digling créé ni perdu', count() === before);
  await browser.close(); db.close();
})().catch(e => { results.push(`FAIL exception : ${e.message.slice(0, 600)}`); }).finally(() => {
  console.log(results.join('\n')); console.log(`Erreurs JS : ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(' | ')}` : ''}`);
  process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
});
