/**
 * Parcours Chromium de la jauge de Rage (#207), serveur de TEST seulement : 320×640, 390×844 (tactile), 1280×900, plus mouvement réduit.
 *  - vrais coups sur le bloc (cadence humaine irrégulière) : +1 % tous les 4 coups comptés, une impulsion par % ;
 *  - rien au chargement ni après F5 ; jauge gardée après F5 et sur un second appareil ; barre et bloc ne bougent pas ;
 *  - captures au repos, au sommet de l'impulsion et à 100 %.
 *
 *   NODE_ENV=test RATE_LIMIT=off DB_FILE=test-207.sqlite PORT=3101 ADMIN_SECRET=<64 hex> node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/rage-gauge-207.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(PW).filter(d => /^chromium(_headless_shell)?-/.test(d)).sort().map(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra !== '' ? ` — ${extra}` : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = async (method, path, body) => { const r = await fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`); };

// Compte les impulsions réelles et fige la dernière à la demande (capture)
const spy = () => {
  localStorage.setItem('dig_lang', 'fr');
  localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
  window.__pulses = 0; window.__freeze = false;
  const real = Element.prototype.animate;
  Element.prototype.animate = function (...a) {
    const an = real.apply(this, a);
    if (/^rage-(spark|glow|label)$/.test(this.className)) { if (this.className === 'rage-spark') window.__pulses++; if (window.__freeze) { an.pause(); an.currentTime = 60; } }
    return an;
  };
};

(async () => {
  await admin('PUT', '/api/admin/previews/rage', { mode: 'public', go: 'GO', note: 'e2e #207' });
  await admin('PUT', '/api/admin/rage', { settings: { threshold: 400 } });
  const browser = await chromium.launch({ executablePath: exe });
  const run = async (w, h, tag, reducedMotion) => {
    const mobile = w < 500, opts = { viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block', reducedMotion };
    const ctx = await browser.newContext(opts);
    await ctx.addInitScript(spy);
    const user = `rg${tag}${Date.now() % 1e6}`;
    const reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
    check(tag, 'inscription', reg.ok(), reg.status());
    const errors = [];
    const open = async (c) => {
      const page = await c.newPage();
      page.on('pageerror', e => errors.push(e.message));
      await ready(page, () => page.goto(`${BASE}/`));
      return page;
    };
    const ready = async (page, go) => {
      await go();
      await page.waitForSelector('#block-name:not(:empty)'); await page.waitForSelector('#rage-bar:not([hidden])'); await pause(900);
      await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); for (const id of ['discovery-modal', 'whatsnew-panel', 'news-panel']) { const m = document.getElementById(id); if (m) m.hidden = true; }
        Blocks.current = { ...Blocks.current, type: Blocks.byId('pierre'), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined }; renderBlock(); });
    };
    const st = page => page.evaluate(() => { const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); };
      return { hits: GameState.stats.rageHits, pct: DigRage.gaugePct(), label: document.querySelector('.rage-label').textContent, n: window.__pulses, bar: r('.rage-gauge'), block: r('#rage-bar'),
        over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    const tap = async (page, i) => {
      const b = await page.evaluate(() => { const r = document.getElementById('block').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const x = b[0] + (i * 7) % 23 - 11, y = b[1] + (i * 5) % 19 - 9;
      if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      await pause(150 + (i * 53) % 170);
    };
    const page = await open(ctx);
    const s0 = await st(page);
    check(tag, 'ouverture : 0 %, aucune impulsion', s0.pct === 0 && s0.n === 0, `${s0.label} / ${s0.n}`);
    for (let i = 0; i < 23; i++) await tap(page, i);
    const s1 = await st(page);
    check(tag, '4 coups comptés = 1 %', s1.hits > 15 && s1.pct === Math.floor(s1.hits / 4), `${s1.hits} coups → ${s1.pct} %`);
    check(tag, reducedMotion ? 'mouvement réduit : aucune impulsion' : 'une impulsion par %', s1.n === (reducedMotion ? 0 : s1.pct), s1.n);
    check(tag, 'barre immobile, aucun débordement', s1.bar === s0.bar && s1.block === s0.block && !s1.over, s1.bar);
    await page.evaluate(() => _syncToCloud()); await pause(300);
    check(tag, 'synchronisation identique : rien', (await st(page)).n === s1.n);
    await ready(page, () => page.reload());
    const s2 = await st(page);
    await page.evaluate(() => _syncToCloud()); await pause(200);
    const s3 = await st(page);
    check(tag, 'F5 : jauge gardée, aucune impulsion', s3.pct === s1.pct && s2.n === 0 && s3.n === 0, `${s1.pct} → ${s2.pct} → ${s3.pct}`);
    // Second appareil : même compte, même jauge
    const ctx2 = await browser.newContext(opts);
    await ctx2.addInitScript(spy);
    const li = await ctx2.request.post(`${BASE}/api/login`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
    const p2 = await ctx2.newPage();
    await p2.goto(`${BASE}/`);
    await p2.waitForSelector('#rage-bar:not([hidden])', { state: 'attached', timeout: 10_000 }); await pause(700);
    const d2 = await p2.evaluate(async () => { const v = await (await fetch('/api/rage')).json(); return { srv: Math.floor(v.gauge / v.threshold * 100), pct: DigRage.gaugePct(), n: window.__pulses }; });
    check(tag, 'second appareil : même jauge, aucune impulsion', li.ok() && d2.srv === s1.pct && d2.pct === s1.pct && d2.n === 0, JSON.stringify(d2));
    await ctx2.close();
    // Captures : jauge à 46 % au repos, au sommet de l'impulsion, puis pleine
    await ready(page, () => page.reload());
    const force = g => page.evaluate(v => { DigRage.onSaveState({ gauge: v, threshold: 400 }); DigRage.onSaveState({ gauge: v, threshold: 400 }); }, g);
    const clip = async n => { const b = await page.evaluate(() => { const r = document.getElementById('rage-bar').getBoundingClientRect(); return { x: Math.max(0, r.x - 6), y: r.y - 6, width: r.width + 12, height: r.height + 12 }; }); await page.screenshot({ path: `${SHOTS}/r207-${tag}-${n}.png`, clip: b }); };
    await force(184); await pause(400); await page.screenshot({ path: `${SHOTS}/r207-${tag}-ecran.png` }); await clip('repos');
    if (!reducedMotion) {
      await page.evaluate(() => { window.__freeze = true; for (let i = 0; i < 4; i++) DigRage.noteHit({ full: true }, false); }); await pause(350); await clip('impulsion');
      await page.evaluate(() => { window.__freeze = false; });
    }
    await force(399); const n0 = (await st(page)).n;
    await page.evaluate(() => { for (let i = 0; i < 9; i++) DigRage.noteHit({ full: true }, false); }); await pause(500);
    const full = await st(page);
    check(tag, '100 % : prête, une seule impulsion', full.pct === 100 && full.n - n0 === (reducedMotion ? 0 : 1) && await page.isVisible('.rage-go'), full.n - n0);
    await clip('pleine');
    check(tag, 'aucune erreur', errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  };
  const jobs = [run(320, 640, 'm320'), run(390, 844, 'm390'), run(1280, 900, 'pc'), run(390, 844, 'reduit', 'reduce')];
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') results.push(`FAIL ${r.reason}`);
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
