/**
 * Parcours Chromium réel #168 (recette du 25/12 : 2 h + incubateur événementiel) — serveur de TEST seulement (base neuve,
 * décisions appliquées au démarrage, horloge réelle dans la fenêtre de Noël 2026) :
 *  - inscription → œuf de Noël ; maison + extension + incubateur ORDINAIRE : la fiche de l'œuf explique qu'il se couve dans
 *    l'Incubateur événementiel et propose « Construire l'incubateur » → catalogue du village, bâtiment mis en avant, visuel IA ;
 *  - incubateur ordinaire : l'œuf de Noël y est expliqué (pas de bouton Placer) ;
 *  - incubateur événementiel construit (visuel IA sur la carte) : œuf proposé « 2 h », placement, décor givré, réserve 4,
 *    prêt, éclosion animée → Niviko ;
 *  - FR/EN/NL/ES (fiche de l'œuf), captures 320 / 390 / 1280, aucun débordement, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/event-incubator-168.e2e.js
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

async function newPage(browser, lang = 'fr') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
  return { ctx, page: await ctx.newPage() };
}
async function register(page, u) {
  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, u);
  check(`inscription ${u}`, st === 200, String(st));
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await pause(1500);
  await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
  await pause(300);
}
async function openEggs(page) {
  await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
  await page.evaluate(() => { _invTabNext = 'egg'; switchView('collection'); _setCollectionTab('inventory', { focus: true }); });
  await pause(1300);
}

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #168' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const watch = page => { page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); }); };
  const shots = async (page, name) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(400);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(`${name} ${tag} : aucun débordement horizontal`, !ov);
      await page.screenshot({ path: `${SHOTS}/evinc168-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };

  let { ctx, page } = await newPage(browser); watch(page);
  const USER = 'givre168';
  await register(page, USER);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  const egg = db.prepare("SELECT uuid FROM creature_eggs WHERE owner_id = ? AND edition_id = 'noel_2026'").get(uid);
  check('œuf de Noël attribué à l\'inscription', !!egg);
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
  for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
  const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }],
    ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }], ['/api/village/parcel', { px: 2, py: 3 }]]) {
    const r = await pay(p, b);
    check(`préparation ${p} ${b.type || ''}`, r.ok, JSON.stringify(r));
  }

  // ── Fiche de l'œuf : incubateur ordinaire seulement → explication + lien de construction ──
  await openEggs(page);
  const card = await page.evaluate(() => { const c = document.querySelector('.cr-egg-card.is-xmas'); if (!c) return null;
    return { hint: (c.querySelector('.cr-hint') || {}).textContent || '', btn: [...c.querySelectorAll('button')].map(b => b.textContent), ev: c.classList.contains('is-event-egg') }; });
  check('fiche de l\'œuf : se couve dans l\'Incubateur événementiel', card && /Incubateur événementiel/.test(card.hint) && card.ev, JSON.stringify(card));
  check('fiche de l\'œuf : pas de « Mettre en incubation », bouton « Construire l\'incubateur »', card && card.btn.some(t => /Construire l'incubateur/.test(t)) && !card.btn.some(t => /Mettre en incubation/.test(t)), JSON.stringify(card && card.btn));
  await shots(page, 'fiche-oeuf');
  await page.locator('.cr-egg-card.is-xmas button', { hasText: 'Construire' }).click();
  await page.waitForSelector('.vil-cat-item.is-focus', { timeout: 10_000 }).catch(() => null);
  await pause(900);
  const cat = await page.evaluate(() => { const li = document.querySelector('.vil-cat-item.is-focus'); if (!li) return null;
    const im = li.querySelector('.vil-cat-img'); return { name: li.querySelector('strong').textContent, cost: (li.querySelector('.vil-cat-cost') || {}).textContent, img: !!im && im.complete && im.naturalWidth > 0,
      btn: (li.querySelector('.vil-cat-go') || {}).textContent, dis: (li.querySelector('.vil-cat-go') || {}).disabled }; });
  check('lien → catalogue du village, Incubateur événementiel mis en avant (2×2)', cat && /Incubateur événementiel · 2×2/.test(cat.name), JSON.stringify(cat));
  check('catalogue : visuel IA chargé, coût modeste, bouton Construire actif', cat && cat.img && /3\D?000/.test(cat.cost || '') && !cat.dis, JSON.stringify(cat));
  await shots(page, 'catalogue');

  // ── Incubateur ordinaire : œuf de Noël expliqué, pas de placement ──
  const bid = type => page.evaluate(async t => (await (await fetch('/api/village')).json()).buildings.find(b => b.type === t)?.id ?? null, type);
  await page.evaluate(id => DigVillage._test.openScreen(id), await bid('incubateur'));
  await page.waitForSelector('.vil-incubator .cri-pick', { timeout: 8000 });
  await pause(700);
  const ord = await page.evaluate(() => ({ wrong: [...document.querySelectorAll('.cri-pick.is-wrong .cr-sub')].map(x => x.textContent), place: document.querySelectorAll('.cri-pick:not(.is-wrong) button').length }));
  check('incubateur ordinaire : œuf de Noël expliqué, aucun bouton Placer', ord.wrong.some(t => /Incubateur événementiel/.test(t)) && ord.place === 0, JSON.stringify(ord));
  await shots(page, 'incubateur-ordinaire');
  await page.click('.vil-top .vil-scr-back'); await pause(400);

  // ── Construction de l'incubateur événementiel ──
  const r = await pay('/api/village/build', { type: 'incubateur_evenement', x: 8, y: 12 });
  check('incubateur événementiel construit (2×2, sur l\'extension)', r.ok, JSON.stringify(r));
  await page.evaluate(() => switchView('village'));
  await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
  await pause(1500);
  await shots(page, 'carte-village');
  const eid = await bid('incubateur_evenement');
  await page.evaluate(id => DigVillage._test.openScreen(id), eid);
  await page.waitForSelector('.vil-incubator .cri-pick button', { timeout: 8000 });
  await pause(800);
  const pl = await page.evaluate(() => ({ ev: document.querySelector('.vil-incubator').classList.contains('is-event'), sub: (document.querySelector('.cri-pick:not(.is-wrong) .cr-sub') || {}).textContent,
    name: (document.querySelector('.cri-pick:not(.is-wrong) strong') || {}).textContent }));
  check('incubateur événementiel : décor givré, œuf de Noël proposé, durée 2 h', pl.ev && /Noël/.test(pl.name || '') && /2 h/.test(pl.sub || ''), JSON.stringify(pl));
  await shots(page, 'incubateur-evenementiel');
  await page.locator('.cri-pick:not(.is-wrong) button').click();
  await page.waitForSelector('.cri-gauges', { timeout: 8000 });
  await pause(700);
  const c0 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty;
  await page.locator('.is-heat button').nth(1).click();
  await pause(900);
  const c1 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty;
  check('chaleur au tarif commun : réserve pleine = 4 charbon (2 h + marge)', c0 - c1 === 4, `${c0} → ${c1}`);
  const warm = await page.evaluate(() => ({ state: document.querySelector('.cri-state').textContent, pct: document.querySelector('.cri-pct').textContent }));
  check('au chaud, reste ≈ 2 h', /Au chaud/.test(warm.state) && /(2 h|1 h 59)/.test(warm.pct), JSON.stringify(warm));
  await shots(page, 'au-chaud');
  db.prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs'), last_tick_ms = ? WHERE user_id = ? AND status = 'active'").run(Date.now(), uid);
  await page.click('.vil-top .vil-scr-back'); await pause(400);
  await page.evaluate(id => DigVillage._test.openScreen(id), eid);
  await page.waitForSelector('.cri-hatch', { timeout: 8000 });
  await pause(600);
  await page.locator('.cri-hatch').click();
  await page.waitForSelector('.cri-hatch-scene.is-reveal', { timeout: 10_000 });
  await pause(800);
  const rv = await page.evaluate(() => (document.querySelector('.cri-meet') || {}).textContent || '');
  check('éclosion volontaire : Niviko apparaît', /Niviko/.test(rv), rv);
  await shots(page, 'eclosion');
  await ctx.close();

  // ── Langues : fiche de l'œuf sans incubateur événementiel ──
  const LANGS = { en: /Event incubator/, nl: /Evenementbroedmachine/, es: /Incubadora de eventos/ };
  for (const [l, re] of Object.entries(LANGS)) {
    ({ ctx, page } = await newPage(browser, l)); watch(page);
    await register(page, `givre168${l}`);
    await openEggs(page);
    const t = await page.evaluate(() => { const c = document.querySelector('.cr-egg-card.is-xmas'); return c ? (c.querySelector('.cr-hint') || {}).textContent : null; });
    check(`langue ${l} : fiche de l'œuf → incubateur événementiel`, re.test(t || ''), t);
    await page.screenshot({ path: `${SHOTS}/evinc168-fiche-${l}-390.png` });
    await ctx.close();
  }

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
