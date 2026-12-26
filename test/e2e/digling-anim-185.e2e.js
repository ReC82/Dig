/**
 * Parcours Chromium réel #185 — Digling animé (serveur de TEST seulement, base neuve, décisions appliquées).
 *   DB_FILE=<base> PORT=3185 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3185 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/digling-anim-185.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3185';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
// Chromium complet ou « headless shell », selon ce que Playwright a installé
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(PW).sort().reverse().flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => path.join(PW, d, f))).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
let fails = 0;
const check = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/');
  const reg = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'mineur185', email: 'mineur185@example.invalid', password: 'secret123' }) })).status);
  check('inscription', reg === 200, String(reg));
  const uid = db.prepare("SELECT id FROM users WHERE username = 'mineur185'").get().id;
  const ins = (species, test, i) => {
    const egg = crypto.randomUUID(), cu = crypto.randomUUID(), ed = test ? 'recette' : 'parrains';
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
      VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?, ?)`).run(egg, ed, species, i, uid, uid, cu, test ? 1 : 0);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 1, ?, ?, ?, ?, ?, ?, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, egg, ed, species, i, uid, uid, test ? 1 : 0);
    return cu;
  };
  ins('taupyre', false, 1); ins('opalisse', true, 2);
  const open = async () => {
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
    await page.evaluate(async () => { switchView('collection'); await DigCreatures.load(); });
    await pause(300);
    const inv = page.locator('button', { hasText: '🎒' }).first(); if (await inv.count()) await inv.click().catch(() => null);
    await page.locator('.mon-tab', { hasText: 'Diglings' }).click();
    await page.waitForSelector('.crx', { timeout: 8000 });
    await page.waitForFunction(() => [...document.querySelectorAll('.cr-portrait img')].every(i => i.complete));
    await pause(500);
  };
  const running = () => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect.target.closest && a.effect.target.closest('.dga')).length);
  await open();
  let st = await page.evaluate(() => ({ on: document.querySelectorAll('.cr-portrait .dga.is-on').length, img: document.querySelectorAll('.cr-portrait img').length, demo: document.querySelectorAll('.dga-demo').length }));
  check('seul le Digling de recette est animé, l\'image fixe reste dans la page', st.on === 1 && st.img >= 2 && st.demo === 1, JSON.stringify(st));

  await page.evaluate(() => { document.querySelector('.dga-demo').open = true; });
  await pause(600);
  // Pose figée à un instant choisi : captures reproductibles
  const freeze = (sel, t) => page.evaluate(([s, ms]) => document.querySelectorAll(s).forEach(e => e.getAnimations().forEach(a => { a.pause(); a.currentTime = ms; })), [sel, t]);
  for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
    await page.setViewportSize({ width: w, height: h });
    await freeze('.dga-tile:nth-child(2) .dga-strip', 2650); await freeze('.dga-tile:nth-child(3) .dga-strip', 50);
    await page.evaluate(() => document.querySelector('.dga-demo').scrollIntoView({ block: 'center' })); await pause(200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`pas de débordement horizontal (${tag})`, over <= 0, String(over));
    await page.screenshot({ path: `${SHOTS}/anim185-demo-${tag}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.querySelectorAll('.dga').forEach(d => d.getAnimations({ subtree: true }).forEach(a => a.play())));

  // Option statique, réduction des animations, hors écran
  await page.locator('.dga-toggle input').click(); await pause(200);
  st = await page.evaluate(() => ({ on: document.querySelectorAll('.dga.is-on').length, vis: getComputedStyle(document.querySelector('.dga > img')).visibility }));
  check('option statique : image fixe visible tout de suite', st.on === 0 && st.vis === 'visible', JSON.stringify(st));
  await page.locator('.dga-toggle input').click(); await pause(500);
  check('option réactivée', (await page.evaluate(() => document.querySelectorAll('.dga.is-on').length)) === 3);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await pause(300);
  check('prefers-reduced-motion : aucune planche', (await page.evaluate(() => document.querySelectorAll('.dga.is-on').length)) === 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await pause(500);
  const vis = await running();
  await page.evaluate(() => { document.querySelectorAll('.dga').forEach(d => { d.style.position = 'fixed'; d.style.top = '-3000px'; }); }); await pause(400);
  const off = await running();
  check('hors écran : animations en pause', vis > 0 && off === 0, `${vis} → ${off}`);

  // Expédition : marche et sens (aller vers la droite, retour vers la gauche)
  await open();
  await page.locator('.crx.is-test .crx-go').first().click(); await page.waitForSelector('.crx-live .dga.is-on', { timeout: 8000 });
  const scene = () => page.evaluate(() => { const d = document.querySelector('.crx-live .dga'); return { flip: d.classList.contains('is-flip'), walk: /walk/.test(d.querySelector('.dga-strip').style.backgroundImage), phase: document.querySelector('.crx-live').dataset.phase }; });
  st = await scene();
  check('départ : marche, tête vers la droite', st.phase === 'depart' && st.walk && st.flip, JSON.stringify(st));
  await freeze('.crx-live .dga-strip', 50);
  await page.evaluate(() => document.querySelector('.crx-live').scrollIntoView({ block: 'center' }));
  await page.locator('.crx-live .crx-scene').screenshot({ path: `${SHOTS}/anim185-aller.png` });
  const shift = f => page.evaluate(k => { const n = document.querySelector('.crx-live'), len = Date.parse(n.dataset.end) - Date.parse(n.dataset.start); n.dataset.start = new Date(Date.now() - len * k).toISOString(); n.dataset.end = new Date(Date.now() + len * (1 - k)).toISOString(); }, f);
  await shift(0.5); await pause(1500); st = await scene();
  check('exploration : repos', st.phase === 'explore' && !st.walk, JSON.stringify(st));
  await shift(0.95); await pause(1800); st = await scene();
  check('retour : marche, tête vers la gauche', st.phase === 'return' && st.walk && !st.flip, JSON.stringify(st));
  await freeze('.crx-live .dga-strip', 410);
  await page.locator('.crx-live .crx-scene').screenshot({ path: `${SHOTS}/anim185-retour.png` });

  // Coût : 24 Diglings animés visibles ensemble, comparés aux mêmes images fixes (5 s chacun)
  const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable');
  const cpu = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value])).TaskDuration;
  const cost = async on => {
    await page.evaluate(async a => {
      const c = (await (await fetch('/api/creatures')).json()); const sp = c.creatures.find(x => x.species.anim).species;
      document.querySelector('#perf185')?.remove();
      const box = document.createElement('div'); box.id = 'perf185'; box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#111827;display:grid;grid-template-columns:repeat(4,1fr)';
      for (let i = 0; i < 24; i++) { const s = document.createElement('span'); s.style.cssText = 'width:84px;height:84px'; const im = new Image(84, 84); im.src = sp.image; im.style.cssText = 'width:100%;height:100%';
        s.appendChild(a ? DiglingAnim.wrap(im, sp.anim, { clip: i % 2 ? 'walk' : 'idle' }) : im); box.appendChild(s); }
      document.body.appendChild(box);
    }, on);
    await pause(1000); const t0 = await cpu(); await pause(5000); return ((await cpu()) - t0) / 5 * 100;
  };
  const still = await cost(false), moving = await cost(true);
  check('24 Diglings animés : surcoût du fil principal < 15 points', moving - still < 15, `fixe ${still.toFixed(1)} % → animé ${moving.toFixed(1)} %`);

  // Planche indisponible → image fixe
  await page.route('**/assets/creatures/anim/**', r => r.abort());
  await ctx.clearCookies({ name: 'none' }); await page.evaluate(() => document.querySelector('#perf185').remove());
  const cd = await ctx.newCDPSession(page); await cd.send('Network.setCacheDisabled', { cacheDisabled: true });
  await open();
  st = await page.evaluate(() => ({ on: document.querySelectorAll('.dga.is-on').length, vis: getComputedStyle(document.querySelector('.dga > img')).visibility }));
  check('planche indisponible : image fixe', st.on === 0 && st.vis === 'visible', JSON.stringify(st));
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); db.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
