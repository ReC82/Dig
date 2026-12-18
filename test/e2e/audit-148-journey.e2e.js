/**
 * #148 — Audit global (phase 2, LECTURE SEULE) : parcours joueur mesuré, ordinateur 1280×900 et
 * smartphone portrait 390×844, avec la méthode du skill `gamedev-craft-audit` (preuves observées).
 *
 *  A. Démarrage à froid d'un invité (profil jetable) : temps DOMContentLoaded / load, requêtes et octets
 *     transférés, premier écran (choix de langue ?), tutoriel proposé.
 *  B. Première minute : coups sur le bloc à ~4/s à des positions variées (pas d'autoclic au même pixel),
 *     temps jusqu'au 1er bloc cassé, blocs/pièces après 60 s, interruptions (fenêtres) apparues.
 *  C. Tour des 6 onglets : défilement horizontal, cibles tactiles < 44 px (mobile), captures.
 *  D. Retour (F5) : progression invitée conservée.
 *  E. prefers-reduced-motion : flocons désactivés, animation du bloc remplacée.
 *  F. Smartphone, processeur ralenti ×4 (CDP) : tâches longues pendant 20 s de minage.
 *
 * Écrit seulement dans la base de TEST (comptes invités jetables). JAMAIS contre la production :
 *   (worktree) DB_FILE=test-148.sqlite PORT=3148 node server/index.js
 *   PW=<…/node_modules/playwright-core> BASE=http://127.0.0.1:3148 OUT=$D node test/e2e/audit-148-journey.e2e.js
 * Sortie : $OUT/audit-148-*.png et $OUT/audit-148-metrics.json (les chiffres du rapport).
 */
'use strict';

const fs = require('fs');
const { chromium } = require(process.env.PW || 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:3148';
const OUT = process.env.OUT || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Audit réservé à un serveur de test.');
const exeDir = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const CHROME = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/${exeDir}/chrome-linux64/chrome`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const metrics = {};

async function newPage(browser, w, h, opts = {}) {
  const mobile = w < 600;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile,
    reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference', locale: 'fr-BE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text().slice(0, 160)); });
  page.on('dialog', d => d.dismiss());
  const net = () => page.evaluate(() => {
    const all = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
    return { reqs: all.length, kB: Math.round(all.reduce((a, e) => a + (e.transferSize || 0), 0) / 1024),
      decodedKB: Math.round(all.reduce((a, e) => a + (e.decodedBodySize || 0), 0) / 1024) };
  });
  return { ctx, page, errors, net };
}

/** Fenêtres/modales visibles (interruptions) */
const visibleDialogs = page => page.evaluate(() => [...document.querySelectorAll('[role="dialog"], .modal, [id$="-modal"]')]
  .filter(e => !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden')
  .map(e => e.id || e.className).slice(0, 10));

async function mineFor(page, ms, mobile) {
  const box = await page.locator('#block').boundingBox();
  const t0 = Date.now();
  let hits = 0, firstBreakMs = null;
  const interruptions = {};
  const startDepth = await page.evaluate(() => GameState.depth ?? null);
  while (Date.now() - t0 < ms) {
    if (!box) break;
    // Un joueur ferme la fenêtre qui recouvre le bloc (coffre, gains, découverte…) : on la compte.
    const st = await page.evaluate(() => {
      const ids = ['btn-collect-chest', 'btn-collect-offline'];
      for (const id of ids) { const b = document.getElementById(id); if (b && b.getClientRects().length > 0) { b.click(); return { d: GameState.depth, closed: id }; } }
      const dlg = [...document.querySelectorAll('[role="dialog"]')].find(e => !e.hidden && e.getClientRects().length > 0 && !e.closest('.tuto-card'));
      if (dlg) { const b = dlg.querySelector('button'); if (b) { b.click(); return { d: GameState.depth, closed: (dlg.id || 'dialog') + ':' + (b.id || b.textContent.trim().slice(0, 20)) }; } }
      return { d: GameState.depth };
    });
    if (st.closed) { interruptions[st.closed] = (interruptions[st.closed] || 0) + 1; await sleep(250); }
    if (firstBreakMs === null && st.d !== startDepth) firstBreakMs = Date.now() - t0;
    const x = box.x + box.width * (0.25 + Math.random() * 0.5), y = box.y + box.height * (0.25 + Math.random() * 0.5);
    try {
      if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      hits++;
    } catch (_) { /* recouvert par une fenêtre */ }
    await sleep(200 + Math.random() * 120);
  }
  return { hits, firstBreakMs, interruptions };
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = w < 600;
    const m = metrics[tag] = {};
    const { ctx, page, errors, net } = await newPage(browser, w, h);
    // A. Démarrage à froid
    const t0 = Date.now();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    m.loadWallMs = Date.now() - t0;
    m.nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0];
      return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; });
    m.scripts = await page.evaluate(() => document.scripts.length);
    await sleep(1500);
    m.netAtLoad = await net();
    m.firstScreen = { langPicker: await page.isVisible('#lang-pick-screen'), dialogs: await visibleDialogs(page) };
    await page.screenshot({ path: `${OUT}/audit-148-${tag}-01-first-screen.png` });
    if (m.firstScreen.langPicker) { await page.click('.lang-pick-btn[data-lang="fr"]').catch(() => {}); await sleep(800); }
    m.tutorialOffer = await page.evaluate(() => (document.querySelector('.tuto-card')?.innerText || '').slice(0, 240));
    await page.screenshot({ path: `${OUT}/audit-148-${tag}-02-after-lang.png` });
    // Accepte le tutoriel s'il est proposé (parcours d'un vrai nouveau joueur)
    const startBtn = page.locator('.tuto-card button').first();
    if (await startBtn.count()) { m.tutorialButtons = await page.locator('.tuto-card button').allInnerTexts(); await startBtn.click().catch(() => {}); await sleep(500); }
    m.tutorialStep1 = await page.evaluate(() => (document.querySelector('.tuto-card')?.innerText || '').slice(0, 240));
    // B. Première minute
    const before = await page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents, blocks: GameState.stats.blocksDestroyed, manual: GameState.seasonStats.manualBlocks, clicks: GameState.seasonStats.manualClicks }));
    const dlgSeen = new Set();
    const poll = setInterval(async () => { try { (await visibleDialogs(page)).forEach(d => dlgSeen.add(d)); } catch (_) { /* fermé */ } }, 1000);
    const r = await mineFor(page, 60000, mobile);
    clearInterval(poll);
    const after = await page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents, blocks: GameState.stats.blocksDestroyed, manual: GameState.seasonStats.manualBlocks, clicks: GameState.seasonStats.manualClicks,
      level: GameState.pickaxeLevel ?? null }));
    m.firstMinute = { ...r, before, after, dialogsSeen: [...dlgSeen], tutoAfter: await page.evaluate(() => (document.querySelector('.tuto-card')?.innerText || '').slice(0, 200)),
      floatTexts: await page.evaluate(() => document.querySelectorAll('.float-text').length) };
    await page.screenshot({ path: `${OUT}/audit-148-${tag}-03-after-60s.png` });
    // Ferme tutoriel/fenêtres éventuels
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => { try { Tutorial?.skip?.(); } catch (_) { /* absent */ } });
    // C. Tour des onglets
    m.views = {};
    for (const v of ['dig', 'upgrades', 'collection', 'daily', 'season', 'village']) {
      const btn = page.locator(`.nav-btn[data-view="${v}"]`);
      if (!(await btn.count())) { m.views[v] = 'absent'; continue; }
      await btn.first().click().catch(e => { m.views[v] = 'clic impossible ' + e.message.slice(0, 80); });
      await sleep(700);
      m.views[v] = await page.evaluate(({ mobile }) => {
        const doc = document.documentElement;
        const hOverflow = doc.scrollWidth > doc.clientWidth + 1;
        const small = mobile ? [...document.querySelectorAll('button, a[href], [role="button"], input, select')]
          .filter(e => e.getClientRects().length > 0 && !e.closest('[hidden]'))
          .map(e => ({ e, r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.top < innerHeight * 3 && (r.width < 44 || r.height < 44))
          .map(({ e, r }) => `${e.id || e.className || e.tagName}`.slice(0, 40) + ` ${Math.round(r.width)}×${Math.round(r.height)}`) : [];
        const texts = [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length > 0 && e.children.length === 0 && e.textContent.trim()).length;
        return { hOverflow, scrollH: doc.scrollHeight, viewportH: innerHeight, smallTargets: small.length, smallSample: small.slice(0, 8), visibleTextNodes: texts };
      }, { mobile });
      await page.screenshot({ path: `${OUT}/audit-148-${tag}-view-${v}.png` });
    }
    // D. Retour (F5)
    await page.locator('.nav-btn[data-view="dig"]').first().click().catch(() => {});
    const pre = await page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents }));
    await sleep(2500);
    await page.reload({ waitUntil: 'load' }); await sleep(2500);
    const post = await page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents }));
    m.reload = { pre, post, kept: post.depth >= pre.depth };
    m.errors = errors.slice(0, 20);
    await ctx.close();
  }
  // E. Mouvements réduits (smartphone)
  {
    const { ctx, page, errors } = await newPage(browser, 390, 844, { reducedMotion: true });
    await page.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
    await page.goto(BASE + '/', { waitUntil: 'load' }); await sleep(2000);
    metrics.reducedMotion = await page.evaluate(() => ({
      snowActive: !!(window.Festive && Festive.reducedMotion && !Festive.reducedMotion()),
      snowNodes: document.querySelectorAll('.snow, .snowflake, #snow-layer canvas, #festive-snow').length,
      hitAnim: (() => { const b = document.getElementById('block'); b.classList.add('anim-hit'); const n = getComputedStyle(b).animationName; b.classList.remove('anim-hit'); return n; })(),
    }));
    metrics.reducedMotion.errors = errors.slice(0, 5);
    await ctx.close();
  }
  // F. Processeur ralenti ×4 (smartphone milieu de gamme simulé)
  {
    const { ctx, page, errors } = await newPage(browser, 390, 844);
    await page.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const t0 = Date.now();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    const loadMs = Date.now() - t0;
    await page.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }); });
    await sleep(1500);
    await page.evaluate(() => { window.__lt.length = 0; window.__fr = []; let last = performance.now();
      const f = t => { window.__fr.push(t - last); last = t; if (window.__fr.length < 5000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const r = await mineFor(page, 20000, true);
    const perf = await page.evaluate(() => {
      const fr = window.__fr.slice(5).sort((a, b) => a - b), q = p => Math.round(fr[Math.min(fr.length - 1, Math.ceil(p * fr.length) - 1)] * 10) / 10;
      return { longTasks: window.__lt.length, longTaskMax: Math.max(0, ...window.__lt), longTaskSum: window.__lt.reduce((a, b) => a + b, 0),
        frames: fr.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: Math.round(fr[fr.length - 1]), over50ms: fr.filter(x => x > 50).length,
        heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
    });
    metrics.cpu4x = { loadMs, hits: r.hits, ...perf, errors: errors.slice(0, 5) };
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/audit-148-metrics.json`, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
