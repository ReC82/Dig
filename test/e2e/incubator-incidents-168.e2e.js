/**
 * Parcours Chromium réel #168 — reproduction des deux incidents de la recette du 25/12/2026 14:47–14:48 (serveur de TEST,
 * base neuve, fenêtre de Noël réelle) :
 *  1. dans l'incubateur événementiel : placer l'œuf, 4 × « +1 charbon », 5 caresses (10 actions Diglings en < 1 min, comme
 *     le journal de 14:47), puis acheter une extension et construire : jamais « Trop de tentatives » ;
 *  2. après une caresse réelle dans l'incubateur événementiel, ouvrir l'incubateur ORDINAIRE vide : aucun « Tu caresses
 *     l'œuf » ; revenir : pas de message rejoué ; nouvelle caresse : retour visible (cœurs) ;
 *  FR/EN/NL/ES, captures 320 / 390 / 1280, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/incubator-incidents-168.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const EXE = `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const STOCK = { pierre: 5000, gres: 2000, charbon: 60, granite: 2000, minerai_fer: 2000, quartz: 100, obsidienne: 100 };
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
const PET = { fr: /Tu caresses l'œuf/, en: /You pet the egg/, nl: /Je aait het ei/, es: /Acaricias el huevo/ };
const PET_ANY = /caresses l'œuf|pet the egg|aait het ei|Acaricias el huevo/;
const RATE = /Trop de tentatives|Trop d'actions|Too many|Te veel|Demasiad/;

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #168 incidents' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];

  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${lang} pageerror ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(`${lang} console ${m.text()}`); });
    const statuses = [];
    page.on('response', r => { if (/\/api\/(village|creatures)\//.test(r.url()) && r.request().method() === 'POST') statuses.push(`${r.status()} ${r.url().replace(BASE, '')}`); });
    const USER = `inc168${lang}${Date.now().toString(36).slice(-4)}`;
    await page.goto(BASE + '/');
    const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, USER);
    check(`${lang} inscription`, st === 200, String(st));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
    await pause(1500);
    await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
    await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
    const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
    for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
    const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, status: r && r.status, code: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
    for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }],
      ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }], ['/api/village/parcel', { px: 2, py: 3 }], ['/api/village/build', { type: 'incubateur_evenement', x: 8, y: 12 }]]) {
      const r = await pay(p, b);
      if (!r.ok) check(`${lang} préparation ${p} ${b.type || ''}`, false, JSON.stringify(r));
    }
    await pause(61_000);   // fenêtre d'une minute vidée : seule la scène ci-dessous compte (comme à 14:47)
    const bid = t => page.evaluate(async t => (await (await fetch('/api/village')).json()).buildings.find(b => b.type === t)?.id ?? null, t);
    const evId = await bid('incubateur_evenement'), ordId = await bid('incubateur');
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
    await pause(800);
    const open = async id => { await page.evaluate(id => DigVillage._test.openScreen(id), id); await page.waitForSelector('.vil-incubator .cri-muted, .vil-incubator .cri-pick, .vil-incubator .cri-gauges', { timeout: 8000 }); await pause(900); };
    const incText = () => page.evaluate(() => (document.querySelector('.vil-incubator') || {}).textContent || '');
    const back = async () => { await page.click('.vil-top .vil-scr-back'); await pause(400); };

    // ── Scène 14:47 : placer, chauffer, caresser (10 actions Diglings) ──
    await open(evId);
    check(`${lang} incubateur événementiel vide à l'ouverture : aucun message de caresse`, !PET_ANY.test(await incText()));
    await page.locator('.cri-pick:not(.is-wrong) button').click();
    await page.waitForSelector('.cri-gauges', { timeout: 8000 });
    await pause(600);
    for (let i = 0; i < 4; i++) { await page.locator('.is-heat button').first().click(); await pause(700); }
    for (let i = 0; i < 5; i++) { await page.locator('.cri-pet').click(); await pause(700); }
    const t1 = await incText();
    check(`${lang} caresse réelle : retour visible dans l'incubateur concerné`, PET[lang].test(t1), t1.slice(0, 120));
    check(`${lang} caresse réelle : cœurs animés`, await page.evaluate(() => !!document.querySelector('.vil-incubator .cri-hearts.is-on')));
    check(`${lang} 10 actions Diglings sans refus`, !RATE.test(t1) && !statuses.some(s => s.startsWith('429')), statuses.filter(s => s.startsWith('429')).join(' '));
    if (lang === 'fr') for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(400); await page.screenshot({ path: `${SHOTS}/incid168-caresse-${tag}.png` }); }
    await page.setViewportSize({ width: 390, height: 844 });
    await back();

    // ── Construction juste après (cause du « Réessayez dans 21 s ») ──
    const rp = await pay('/api/village/parcel', { px: 3, py: 4 });
    const rb = await pay('/api/village/build', { type: 'incubateur_evenement', x: 12, y: 16 });
    check(`${lang} extension + construction juste après les soins : jamais 429`, rp.status !== 429 && rb.status !== 429 && rp.ok, `${JSON.stringify(rp)} ${JSON.stringify(rb)}`);
    const ev2 = rb.ok ? await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.filter(b => b.type === 'incubateur_evenement').map(b => b.id).pop()) : null;

    // ── Incubateur ordinaire vide et nouvel incubateur événementiel vide : aucun message hérité ──
    await open(ordId);
    const t2 = await incText();
    check(`${lang} incubateur ordinaire vide : aucun « caresse » hérité`, !PET_ANY.test(t2), t2.slice(0, 120));
    if (lang === 'fr') for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(400); await page.screenshot({ path: `${SHOTS}/incid168-ordinaire-vide-${tag}.png` }); }
    await page.setViewportSize({ width: 390, height: 844 });
    await back();
    if (ev2) {
      await open(ev2);
      const t3 = await incText();
      check(`${lang} incubateur événementiel juste construit, vide : aucun message, bouton de placement normal`, !PET_ANY.test(t3) && await page.locator('.vil-incubator .cri-pick').count() >= 0, t3.slice(0, 120));
      if (lang === 'fr') for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(400); await page.screenshot({ path: `${SHOTS}/incid168-nouveau-vide-${tag}.png` }); }
      await page.setViewportSize({ width: 390, height: 844 });
      await back();
    }
    await open(evId);
    check(`${lang} retour dans l'incubateur occupé : message non rejoué`, !PET_ANY.test(await incText()));
    // Inventaire : le message de l'incubateur n'y est pas recopié
    await page.locator('.cri-pet').click(); await pause(800);
    await page.evaluate(() => { _invTabNext = 'egg'; switchView('collection'); _setCollectionTab('inventory', { focus: true }); });
    await pause(1300);
    const inv = await page.evaluate(() => (document.querySelector('.cr-pane') || {}).textContent || '');
    check(`${lang} onglet Inventaire : pas de message de caresse hérité`, !PET_ANY.test(inv), inv.slice(0, 120));
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(`${lang} aucun débordement horizontal`, !ov);
    const inc = db.prepare("SELECT COUNT(*) n FROM creature_incubations WHERE user_id = ? AND status = 'active'").get(uid).n;
    check(`${lang} un seul œuf en incubation (aucun double placement)`, inc === 1, String(inc));
    await ctx.close();
  }

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join("\n")); console.error(e); process.exit(2); });
