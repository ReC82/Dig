/**
 * Parcours Chromium réel de l'ouverture PUBLIQUE de l'incubation (#157, GO du propriétaire du 24/12/2026) — serveur de TEST
 * seulement, base neuve, décisions appliquées au démarrage (drapeau `creatures` → public) :
 *  - un joueur ordinaire (pas le compte de recette) possède déjà son premier œuf (Mousselin, source « starter ») ;
 *  - il construit maison + incubateur, ouvre l'écran dédié : l'œuf est proposé avec sa durée normale (48 h, pas de durée de
 *    recette), placement, froid, charbon de l'inventaire, caresse, prêt, CTA « Faire éclore » doré et animé (non grisé),
 *    éclosion animée, fiche, bouton « Fermer » doré ;
 *  - reconnexion (nouveau contexte navigateur, connexion par mot de passe) : la créature est toujours là (fiche persistante) ;
 *  - captures 320 / 390 / 1280, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/incubator-157-public.e2e.js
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
const STOCK = { pierre: 5000, gres: 2000, charbon: 60, granite: 2000, minerai_fer: 2000, quartz: 100, obsidienne: 100 };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const USER = 'mineuse157', PASS = 'secret123';
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
const isGrey = bg => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(bg || ''); if (!m) return !/gradient/.test(bg || ''); const [r, g, b] = m.slice(1).map(Number); return Math.max(r, g, b) - Math.min(r, g, b) < 30; };

async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  return { ctx, page };
}

(async () => {
  for (const key of ['inventory', 'village']) {
    const r0 = await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #157 public' });
    if (r0.status !== 200) throw new Error(`drapeau ${key} : ${r0.status}`);
  }
  const dec = await admin('GET', '/api/admin/creatures');
  check('décision du 24/12 appliquée : drapeau creatures public', dec.body && dec.body.feature === 'public', dec.body && dec.body.feature);
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  let { ctx, page } = await newPage(browser);
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
  const shots = async name => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await pause(350);
      await page.screenshot({ path: `${SHOTS}/incubator157pub-${name}-${tag}.png`, fullPage: false });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await page.goto(BASE + '/');
  const reg = await page.evaluate(async ([u, p]) => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: p }) })).status, [USER, PASS]);
  check('inscription d\'un joueur ordinaire', reg === 200, String(reg));
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await pause(800);
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
  for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
  // Premier œuf déjà possédé (comme un joueur réel qui l'a trouvé avant l'ouverture) : émission serveur réelle, source « starter »
  const mint = execFileSync(process.execPath, ['-e', `
    const db = require('./server/db'); db.initDb(); require('./server/blockCatalog').init(); require('./server/previews').init(); require('./server/monuments').init();
    const c = require('./server/creatures'); c.init();
    const e = c.mintEgg({ scope: 'real', userId: ${uid}, editionId: 'premiers_pas', channel: 'starter', mintKey: 'starter:${uid}' });
    process.stdout.write(JSON.stringify({ uuid: e && e.uuid, sp: e && e.speciesId }));`], { cwd: ROOT, env: { ...process.env, DB_FILE: DBF, NODE_ENV: 'test' } }).toString();
  const egg = JSON.parse(mint.trim().split('\n').pop());
  check('premier œuf (Mousselin) possédé', egg.sp === 'mousselin', mint);
  const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
  const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }], ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }]]) {
    const r = await pay(p, b);
    check(`préparation ${p} ${b.type || ''}`, r.ok, JSON.stringify(r));
  }
  await page.evaluate(() => switchView('village'));
  await page.waitForSelector('.vil-canvas', { timeout: 10_000 });
  await pause(1200);
  const bid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'incubator').id);
  await page.evaluate(id => DigVillage._test.openScreen(id), bid);
  await page.waitForSelector('.vil-incubator .cri-pick', { timeout: 8000 });
  await pause(900);
  const pl = await page.evaluate(() => {
    const s = document.querySelector('.vil-bscreen'); const b = s.querySelector('.cri-pick button');
    return { name: (s.querySelector('.cri-pick strong') || {}).textContent, sub: (s.querySelector('.cri-pick .cr-sub') || {}).textContent, note: (s.querySelector('.cri-note') || {}).textContent || '',
      bg: b && getComputedStyle(b).backgroundImage, dis: b && b.disabled };
  });
  check('œuf public proposé : « Œuf moussu », durée normale 2 j (pas de durée de recette)', /moussu/.test(pl.name || '') && /2 j/.test(pl.sub || ''), JSON.stringify(pl));
  check('plus de « ouvre bientôt »', !/ouvre bientôt/.test(pl.note), pl.note);
  check('bouton « Placer » doré, actif', /gradient/.test(pl.bg || '') && !pl.dis, pl.bg);
  await shots('placement');
  await page.locator('.cri-pick button').click();
  await page.waitForSelector('.cri-gauges', { timeout: 8000 });
  await pause(800);
  let st = await page.evaluate(() => ({ state: document.querySelector('.cri-state').textContent, btn: getComputedStyle(document.querySelector('.is-heat button')).backgroundColor }));
  check('placé : froid (pause sans perte)', /Froid/.test(st.state), JSON.stringify(st));
  check('boutons secondaires lisibles (fond explicite)', !/rgba\(0, 0, 0, 0\)/.test(st.btn), st.btn);
  const c0 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty;
  await page.locator('.is-heat button').nth(1).click();
  await pause(900);
  const c1 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty;
  check('charbon de l\'inventaire réel : réserve normale remplie (24)', c0 - c1 === 24, `${c0} → ${c1}`);
  await page.locator('.cri-pet').click();
  await pause(600);
  st = await page.evaluate(() => ({ state: document.querySelector('.cri-state').textContent, care: document.querySelector('.is-care .cri-g-val').textContent, heat: document.querySelector('.is-heat .cri-g-val').textContent }));
  check('au chaud, soin ≈ 1 j, chaleur ≈ 1 j', /Au chaud/.test(st.state) && /(1 j|23 h)/.test(st.care) && /(1 j|23 h)/.test(st.heat), JSON.stringify(st));
  await shots('au-chaud');
  db.prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs'), last_tick_ms = ? WHERE user_id = ? AND status = 'active'").run(Date.now(), uid);
  await page.click('.vil-top .vil-scr-back'); await page.waitForSelector('.vil-canvas:not([hidden])'); await pause(300);
  await page.evaluate(id => { DigVillage._test.openScreen(id); }, bid);
  await page.waitForSelector('.cri-hatch', { timeout: 8000 });
  await pause(700);
  const cta = await page.evaluate(() => { const b = document.querySelector('.cri-hatch'); const cs = getComputedStyle(b); return { bg: cs.backgroundImage, color: cs.color, anim: cs.animationName, op: cs.opacity, dis: b.disabled }; });
  check('CTA « Faire éclore » doré, animé, pleinement opaque et actif', /gradient/.test(cta.bg) && cta.anim === 'cri-cta' && cta.op === '1' && !cta.dis, JSON.stringify(cta));
  await shots('pret');
  await page.locator('.cri-hatch').click();
  await page.waitForSelector('.cri-hatch-scene.is-reveal', { timeout: 10_000 });
  await pause(800);
  const rv = await page.evaluate(() => { const b = document.querySelector('.cri-hatch-scene .cri-close'); return { meet: document.querySelector('.cri-meet').textContent, card: !!document.querySelector('.cri-hatch-scene .cr-creature'),
    serial: (document.querySelector('.cri-hatch-scene .cr-serial') || {}).textContent, closeBg: b && getComputedStyle(b).backgroundImage }; });
  check('éclosion : Mousselin apparaît avec sa fiche', /Mousselin/.test(rv.meet) && rv.card, JSON.stringify(rv));
  check('bouton « Fermer » doré (non grisé)', /gradient/.test(rv.closeBg || '') && !isGrey(rv.closeBg), rv.closeBg);
  await shots('fiche');
  const before = await page.evaluate(async () => (await (await fetch('/api/creatures')).json()).creatures.map(c => ({ uuid: c.uuid, sp: c.species.id, stats: c.stats })));
  await page.locator('.cri-hatch-scene .cri-close').click();
  await pause(400);
  await ctx.close();
  // Reconnexion : nouveau navigateur, connexion par mot de passe → la fiche est toujours là
  ({ ctx, page } = await newPage(browser));
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto(BASE + '/');
  const li = await page.evaluate(async ([u, p]) => (await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) })).status, [USER, PASS]);
  check('reconnexion', li === 200, String(li));
  const after = await page.evaluate(async () => (await (await fetch('/api/creatures')).json()).creatures.map(c => ({ uuid: c.uuid, sp: c.species.id, stats: c.stats })));
  check('fiche persistante après reconnexion (même créature, mêmes stats)', after.length === 1 && JSON.stringify(after) === JSON.stringify(before), JSON.stringify(after));
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
