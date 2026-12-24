/**
 * Parcours Chromium réel #163 (recette du propriétaire du 24/12) — serveur de TEST seulement, base neuve, décisions
 * appliquées au démarrage :
 *  - joueur A sans œuf : carte « Ton premier œuf » (compteur, barre, aide ⓘ fermée), onglet 🦎 Diglings, bestiaire
 *    (compteur d'espèces, cartes mystère, fiche + retour Dig) ;
 *  - joueur B dont le premier œuf vient d'être émis par le serveur : fenêtre de découverte volontaire au chargement,
 *    taps sur le fond et taps immédiats ignorés, « Génial ! » ferme et acquitte (seen_at), aucune nouvelle fenêtre après F5 ;
 *  - 4 langues (libellés Diglings), captures 320 / 390 / 1280, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/diglings-163.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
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
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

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
}
async function boot(page) {
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await pause(1500);
}
async function openInv(page, sub) {
  await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
  await page.evaluate(s => { _invTabNext = s; switchView('collection'); _setCollectionTab('inventory', { focus: true }); }, sub);
  await pause(1200);
}

(async () => {
  for (const key of ['inventory', 'village']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #163' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const watch = page => { page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); }); };
  const shots = async (page, name) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(400);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(`${name} ${tag} : aucun débordement horizontal`, !ov);
      await page.screenshot({ path: `${SHOTS}/diglings163-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };

  // ── Joueur A : carte du premier œuf, onglet Diglings, bestiaire ──
  let { ctx, page } = await newPage(browser); watch(page);
  await register(page, 'digla163'); await boot(page);
  const ua = db.prepare('SELECT id FROM users WHERE username = ?').get('digla163').id;
  db.prepare("INSERT INTO creature_starter_cursors (user_id, epoch, last_manual, last_hand, season_id, blocks) VALUES (?, (SELECT json_extract(data, '$.starter.epoch') FROM creature_settings WHERE id = 1), 0, 0, NULL, 43) ON CONFLICT(user_id) DO UPDATE SET blocks = 43").run(ua);
  await openInv(page, 'egg');
  const card = await page.evaluate(() => { const c = document.querySelector('.cr-starter-card'); return c && { count: c.querySelector('.cr-st-count').textContent, w: c.querySelector('.cr-st-bar > span').style.width,
    img: !!c.querySelector('.cr-egg img'), fold: !c.querySelector('details').open, tabs: [...document.querySelectorAll('#inventory-panel button')].map(b => b.textContent).join(' | ') }; });
  check('carte du premier œuf : compteur 43 / 150, barre 29 %, visuel de l\'œuf, aide fermée', card && /43 \/ 150/.test(card.count) && card.w === '29%' && card.img && card.fold, JSON.stringify(card));
  check('onglet « 🦎 Diglings » (plus « Créatures »)', card && /Diglings/.test(card.tabs) && !/Créatures/.test(card.tabs), card && card.tabs);
  await shots(page, 'premier-oeuf');
  await openInv(page, 'cre');
  const best = await page.evaluate(() => ({ seg: [...document.querySelectorAll('.cr-seg-btn')].map(b => b.textContent), count: (document.querySelector('.cr-bcount') || {}).textContent, tiles: document.querySelectorAll('.cr-btile').length }));
  check('Mes Diglings / Bestiaire en contrôle segmenté, compteur d\'espèces, cartes mystère', best.seg.length === 2 && /Mes Diglings/.test(best.seg[0]) && /Espèces découvertes/.test(best.count || '') && best.tiles >= 3, JSON.stringify(best));
  await shots(page, 'bestiaire');
  await page.locator('.cr-btile').first().click(); await pause(500);
  const det = await page.evaluate(() => { const b = document.querySelector('.cr-bback'); return b && { txt: b.textContent, cls: b.className, bg: getComputedStyle(b).backgroundColor, name: document.querySelector('.cr-bsheet strong').textContent }; });
  check('fiche mystère : nom caché, retour stylé Dig (pas de bouton gris natif)', det && det.name === '???' && det.cls === 'cr-bback' && !/btn/.test(det.cls), JSON.stringify(det));
  await shots(page, 'fiche');
  await ctx.close();
  for (const [l, re] of [['en', /My Diglings/], ['nl', /Mijn Diglings/], ['es', /Mis Diglings/]]) {
    ({ ctx, page } = await newPage(browser, l)); watch(page);
    await page.goto(BASE + '/');
    await page.evaluate(async () => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'digla163', password: 'secret123' }) }));
    await boot(page); await openInv(page, 'cre');
    const seg = await page.evaluate(() => [...document.querySelectorAll('.cr-seg-btn')].map(b => b.textContent).join(' | '));
    check(`langue ${l} : ${re}`, re.test(seg), seg);
    await page.screenshot({ path: `${SHOTS}/diglings163-bestiaire-${l}-390.png` });
    await ctx.close();
  }

  // ── Joueur B : premier œuf émis par le serveur → fenêtre de découverte volontaire ──
  ({ ctx, page } = await newPage(browser)); watch(page);
  await register(page, 'diglb163');
  const ub = db.prepare('SELECT id FROM users WHERE username = ?').get('diglb163').id;
  const mint = execFileSync(process.execPath, ['-e', `
    const db = require('./server/db'); db.initDb(); require('./server/blockCatalog').init(); require('./server/previews').init(); require('./server/monuments').init();
    const c = require('./server/creatures'); c.init();
    const e = c.mintEgg({ scope: 'real', userId: ${ub}, editionId: 'premiers_pas', channel: 'starter', mintKey: 'starter:${ub}' });
    process.stdout.write(JSON.stringify({ uuid: e && e.uuid }));`], { cwd: ROOT, env: { ...process.env, DB_FILE: DBF, NODE_ENV: 'test' } }).toString();
  const egg = JSON.parse(mint.trim().split('\n').pop());
  await page.goto(BASE + '/');
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await page.waitForSelector('#discovery-modal:not([hidden])', { timeout: 15_000 }).catch(() => null);
  const pop = await page.evaluate(() => { const m = document.getElementById('discovery-modal'); return { open: !m.hidden, title: document.getElementById('discovery-title').textContent, kicker: document.getElementById('discovery-kicker').textContent,
    img: !!document.querySelector('#discovery-art img'), alt: !document.getElementById('btn-discovery-alt').hidden, note: document.getElementById('discovery-note').textContent }; });
  check('fenêtre « Ton premier œuf ! » au chargement : visuel, félicitations, Digling secret, 2 actions', pop.open && /premier œuf/.test(pop.title) && /Bravo/.test(pop.kicker) && pop.img && pop.alt && /Digling/.test(pop.note), JSON.stringify(pop));
  // Taps de minage immédiats (bouton encore « armé ») et taps sur le fond : la fenêtre reste
  await page.evaluate(() => document.getElementById('btn-discovery-close').click());
  await page.mouse.click(10, 10); await page.mouse.click(195, 420);
  await pause(300);
  const still = await page.evaluate(() => !document.getElementById('discovery-modal').hidden);
  check('taps immédiats et taps sur le fond ignorés : fenêtre toujours ouverte', still);
  check('pas encore acquittée (seen_at NULL)', db.prepare('SELECT seen_at FROM creature_eggs WHERE uuid = ?').get(egg.uuid).seen_at === null);
  await shots(page, 'decouverte');
  await pause(1000);
  await page.locator('#btn-discovery-close').click(); await pause(800);
  const closed = await page.evaluate(() => document.getElementById('discovery-modal').hidden);
  check('« Génial ! » ferme la fenêtre', closed);
  check('acquittée côté serveur à la fermeture volontaire', !!db.prepare('SELECT seen_at FROM creature_eggs WHERE uuid = ?').get(egg.uuid).seen_at);
  await page.reload(); await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' }); await page.waitForSelector('#block-name:not(:empty)'); await pause(2500);
  check('aucune nouvelle fenêtre après rechargement (présentée une fois)', await page.evaluate(() => document.getElementById('discovery-modal').hidden));
  await ctx.close();

  // ── Joueur C : « Voir mon œuf » ouvre l'inventaire → Objets spéciaux ──
  ({ ctx, page } = await newPage(browser)); watch(page);
  await register(page, 'diglc163');
  const uc = db.prepare('SELECT id FROM users WHERE username = ?').get('diglc163').id;
  execFileSync(process.execPath, ['-e', `
    const db = require('./server/db'); db.initDb(); require('./server/blockCatalog').init(); require('./server/previews').init(); require('./server/monuments').init();
    const c = require('./server/creatures'); c.init(); c.mintEgg({ scope: 'real', userId: ${uc}, editionId: 'premiers_pas', channel: 'starter', mintKey: 'starter:${uc}' });`], { cwd: ROOT, env: { ...process.env, DB_FILE: DBF, NODE_ENV: 'test' } });
  await page.goto(BASE + '/');
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await page.waitForSelector('#discovery-modal:not([hidden])', { timeout: 15_000 }).catch(() => null);
  await pause(1100);
  await page.locator('#btn-discovery-alt').click(); await pause(1500);
  const inv = await page.evaluate(() => ({ view: document.querySelector('#view-collection.active, #view-collection:not(.hidden)') != null, egg: (document.querySelector('.cr-egg-card strong') || {}).textContent }));
  check('« Voir mon œuf » : inventaire → Objets spéciaux, Œuf moussu visible', /moussu/.test(inv.egg || ''), JSON.stringify(inv));
  await shots(page, 'inventaire-oeuf');
  await ctx.close();

  await browser.close();
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 5).join(' / '));
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); console.log(results.join('\n')); process.exit(1); });
