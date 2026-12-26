/**
 * Parcours Chromium #169 (retour du propriétaire du 26/12/2026) — minutes d'incubation visibles au-delà d'un jour :
 * 48 h / 72 h, frontière 24 h, −10 / −30 / −60 min, effet partiel, pause (froid) et œuf prêt, FR/EN/NL/ES, 320 / 390 / PC.
 * Serveur de TEST seulement ; mêmes variables que alchemy-169.e2e.js (DIG_E2E_BASE, DIG_E2E_DB, DIG_E2E_SHOTS, NODE_PATH).
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3169';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
const MIN = 60_000, H = 60 * MIN, D = 24 * H;
// Marge de 20 s : le compte à rebours avance pendant l'essai, l'arrondi à la minute reste le même
const PAD = 20_000;
const W = {
  fr: { d: 'j', h: 'h', left: /Éclosion dans ≈ /, done: (g, t) => `−${g} min d'incubation · reste ${t}`, ready: /^−8 min d'incubation · ton œuf est prêt/ },
  en: { d: 'd', h: 'h', left: /Hatches in ≈ /, done: (g, t) => `−${g} min of incubation · ${t} left`, ready: /^−8 min of incubation · your egg is ready/ },
  nl: { d: 'd', h: 'u', left: /Komt uit over ≈ /, done: (g, t) => `−${g} min broedtijd · nog ${t}`, ready: /^−8 min broedtijd · je ei is klaar/ },
  es: { d: 'd', h: 'h', left: /Eclosiona en ≈ /, done: (g, t) => `−${g} min de incubación · quedan ${t}`, ready: /^−8 min de incubación · ¡tu huevo está listo/ },
};

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  for (const [l, w] of Object.entries(W)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(x => { localStorage.setItem('dig_lang', x); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, l);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const u = `min169${l}`;
    await page.goto(BASE + '/');
    const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, u);
    check(`${l} inscription`, st === 200, String(st));
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal { display: none !important; }' });
    await pause(1200);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(u).id;
    await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.gems = 20; renderStats(); Save.save(); await _syncToCloud(); });
    const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
    for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'quartz', 'obsidienne']) up.run(uid, it, 2000);
    for (const [p, b] of [['land', {}], ['build', { type: 'maison', x: 12, y: 12 }], ['parcel', { px: 2, py: 3 }], ['build', { type: 'incubateur_evenement', x: 8, y: 12 }]]) {
      const ok = await page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return !!(r && r.ok); }, [`/api/village/${p}`, { ...b, requestId: rid() }]);
      if (!ok) check(`${l} préparation ${b.type || p}`, false);
    }
    for (const it of ['catalyst_1', 'catalyst_2', 'catalyst_3']) db.prepare("INSERT INTO alchemy_stock (scope, user_id, item, qty) VALUES ('real', ?, ?, 9)").run(uid, it);
    const id = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.type === 'incubateur_evenement').id);
    await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(600);
    // Attend la relecture du serveur : l'écran précédent reste affiché jusque-là
    const open = async () => {
      const fresh = page.waitForResponse(r => new URL(r.url()).pathname === '/api/creatures' && r.request().method() === 'GET');
      await page.evaluate(id => { if (DigVillage._test.screen() != null) DigVillage.goUp(); DigVillage._test.openScreen(id); }, id); await (await fresh).finished(); await pause(250);
      await page.waitForSelector('.cri-gauges, .cri-pick, .cri-hatch');
    };
    await open();
    await page.locator('.cri-pick:not(.is-wrong) button').click(); await page.waitForSelector('.cri-gauges'); await pause(400);
    await page.locator('.is-heat button').nth(1).click(); await pause(600);
    const left = (total, ms) => db.prepare("UPDATE creature_incubations SET params = json_set(params, '$.durationMs', ?), progress_ms = ?, last_tick_ms = ? WHERE user_id = ? AND status = 'active'").run(total, total - ms, Date.now(), uid);
    const txt = s => page.evaluate(s => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent : null; }, s);
    const T = (d, h, m) => [d && `${d} ${w.d}`, h && `${h} ${w.h}`, m && `${m} min`].filter(Boolean).join(' ');
    const step = async (name, total, ms, n, g, a, b, shot) => {
      left(total, ms + PAD); await open();
      const pct = await txt('.cri-pct');
      check(`${l} ${name} : compte à rebours`, w.left.test(pct) && pct.endsWith(`≈ ${a}`), pct);
      await page.locator('.cri-cat').nth(n).click(); await page.waitForSelector('.cri-cat-ask');
      const eta = await txt('.cri-cat-eta');
      check(`${l} ${name} : confirmation`, eta.includes(`${a} `) && eta.endsWith(`→ ${b}`), eta);
      if (shot) await shots(`${shot}-confirmation`, '.cri-cat-ask');
      await page.locator('.cri-cat-go').click(); await page.waitForSelector('.cri-msg.is-cat');
      const msg = await txt('.cri-msg'), after = await txt('.cri-pct');
      check(`${l} ${name} : message chiffré`, msg === w.done(g, b), msg);
      check(`${l} ${name} : message = compte à rebours`, after.endsWith(`≈ ${b}`), after);
      if (shot) await shots(`${shot}-message`, '.cri-msg');
    };
    const shots = async (name, sel) => {
      for (const [vw, vh] of [[320, 640], [390, 844], [1280, 900]]) {
        await page.setViewportSize({ width: vw, height: vh }); await pause(200);
        await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
        check(`${l} ${name} ${vw} : aucun débordement`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
        await page.screenshot({ path: `${SHOTS}/min169-${l}-${name}-${vw}.png` });
      }
      await page.setViewportSize({ width: 390, height: 844 });
    };
    await step('48 h −10', 2 * D, D + 4 * H + 37 * MIN, 0, 10, T(1, 4, 37), T(1, 4, 27), '48h');
    await step('72 h −30', 3 * D, 2 * D + 23 * H + 50 * MIN, 1, 30, T(2, 23, 50), T(2, 23, 20));
    await step('72 h −60', 3 * D, 2 * D + 27 * MIN, 2, 60, T(2, 0, 27), T(1, 23, 27));
    await step('frontière 24 h', 2 * D, D + 5 * MIN, 0, 10, T(1, 0, 5), T(0, 23, 55));
    // Froid alors que le message et la confirmation sont affichés : plus aucun « reste » trompeur
    await page.locator('.cri-cat').nth(0).click(); await pause(150);
    db.prepare("UPDATE creature_incubations SET fuel_milli = 0, last_tick_ms = ? WHERE user_id = ? AND status = 'active'").run(Date.now(), uid);
    await page.evaluate(async () => { await DigCreatures.load(); }); await pause(1600);
    const cold = { msg: await txt('.cri-msg.is-cat'), eta: await txt('.cri-cat-eta'), pct: await txt('.cri-pct'), go: await page.evaluate(() => document.querySelector('.cri-cat-go')?.disabled ?? true) };
    check(`${l} en pause : ni message, ni avant → après, ni compte à rebours`, !cold.msg && !cold.eta && !w.left.test(cold.pct) && cold.go, JSON.stringify(cold));
    if (l === 'fr') await shots('pause', '.cri-cats');
    // Effet partiel accepté → prêt
    await open(); await page.locator('.is-heat button').nth(1).click(); await pause(500);
    left(2 * D, 8 * MIN); await open();
    await page.locator('.cri-cat').nth(1).click(); await page.waitForSelector('.cri-cat-ask');
    await page.locator('.cri-cat-go').click(); await page.waitForSelector('.cri-hatch'); await pause(1200);
    const rm = await txt('.cri-msg'), rp = await txt('.cri-pct');
    check(`${l} effet partiel : gain réel et prêt`, w.ready.test(rm || '') && !w.left.test(rp), `${rm} | ${rp}`);
    if (l === 'fr') await shots('pret', '.cri-msg');
    await ctx.close();
  }
  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
