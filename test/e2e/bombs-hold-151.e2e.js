/**
 * Parcours Chromium réels du ticket #151 (GO du propriétaire du 19/12), serveur de TEST seulement, 320×640, 390×844
 * (tactile CDP réel) et PC 1280×900 (souris) :
 *  - maintien de 2 s (plus 3) : rien à 1,6 s, explosion unique peu après 2 s ;
 *  - progression visible SUR LE BLOC (remplissage vertical bas → haut semi-transparent) synchronisée au maintien, avec
 *    l'anneau de l'icône en secondaire ; illustration et PV non masqués ; remise à zéro immédiate au relâchement ;
 *  - le calque ne capte aucun clic : un clic sur le bloc mine toujours ; pas d'explosion par simple clic de minage ;
 *  - captures pour la recette UX (#139).
 *
 *   NODE_ENV=test DB_FILE=test-151.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/bombs-hold-151.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const r0 = await fetch(`${BASE}/api/admin/previews/bombs`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` },
    body: JSON.stringify({ mode: 'public', go: 'GO', note: 'e2e #151' }) });
  if (!r0.ok) throw new Error(`drapeau bombs : ${r0.status}`);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[320, 640, 'm320'], [390, 844, 'm390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const user = `bh${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(800);
    await page.evaluate(async () => {
      GameState.coinsCents = 100_000_000; renderStats(); Save.save(); await _syncToCloud();
      const it = (await (await fetch('/api/bombs')).json()).items.find(i => i.item === 'bombe_roche');
      await _buyBomb({ item: 'bombe_roche', qty: 3, unitCents: it.priceCents, requestId: 'e2e151' + Date.now() });
      await DigBombs.load();
    });
    const force = () => page.evaluate(async () => {
      Blocks.current = { ...Blocks.current, type: Blocks.byId('pierre'), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined };
      renderBlock(); Save.save(); await _syncToCloud();
    });
    await force();
    await page.waitForSelector('#bomb-quick:not([hidden]):not(.is-off)', { timeout: 10_000 });
    const snap = () => page.evaluate(() => ({ depth: GameState.depth, seq: Blocks.current.seq, hp: Blocks.current.hp }));
    const owned = () => page.evaluate(async () => ((await (await fetch('/api/bombs')).json()).items.find(i => i.item === 'bombe_roche') || {}).owned || 0);
    const cdp = mobile ? await ctx.newCDPSession(page) : null;
    const center = () => page.evaluate(() => { const r = document.getElementById('bomb-quick').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const press = async () => { const c = await center(); if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y }] }); else { await page.mouse.move(c.x, c.y); await page.mouse.down(); } };
    const release = () => (mobile ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
    const fill = () => page.evaluate(() => {
      const f = document.querySelector('#block .bomb-hold-fill'); const k = document.getElementById('block');
      if (!f) return null;
      const fr = f.getBoundingClientRect(), kr = k.getBoundingClientRect(), hp = document.getElementById('hp-bar-wrap').getBoundingClientRect(), ht = document.getElementById('hp-text').getBoundingClientRect();
      const before = getComputedStyle(f, '::before');
      const top = document.elementFromPoint(kr.left + kr.width / 2, kr.top + kr.height / 2);
      return { on: f.classList.contains('is-on'), hold: Number(f.style.getPropertyValue('--hold') || 0), opacity: getComputedStyle(f).opacity,
        pe: getComputedStyle(f).pointerEvents, bg: before.backgroundImage.slice(0, 40), insideBlock: fr.left >= kr.left - 1 && fr.right <= kr.right + 1 && fr.top >= kr.top - 1 && fr.bottom <= kr.bottom + 1,
        hpBelow: hp.top >= kr.bottom - 1 && ht.top >= kr.bottom - 1, hitTop: top && (top.id || top.className), blockHolding: k.classList.contains('bomb-holding'),
        ring: Number(document.querySelector('#bomb-quick .bomb-ring-arc').style.strokeDashoffset) };
    });

    // 1. Clic de minage sur le bloc : mine (PV baissent), aucune explosion, aucune progression
    let before = await snap();
    for (let i = 0; i < 3; i++) { if (mobile) await page.tap('#block'); else await page.click('#block'); await pause(150); }
    let after = await snap();
    let f = await fill();
    check(tag, 'clic de minage : le bloc est frappé, pas d\'explosion', after.seq === before.seq && after.depth === before.depth && after.hp < before.hp, `${before.hp}→${after.hp}`);
    check(tag, 'calque présent mais inactif, ne capte aucun clic', f && !f.on && f.pe === 'none' && !/bomb-hold/.test(String(f.hitTop)), JSON.stringify(f));
    await force();
    await pause(300);

    // 2. Maintien 1 s : progression ≈ 50 % sur le bloc + anneau ; PV et illustration non masqués
    before = await snap();
    await pause(2500);   // laisse disparaître le rappel éventuel
    await press();
    await pause(1000);
    f = await fill();
    check(tag, 'maintien 1 s : remplissage du bloc ≈ moitié', f.on && f.hold > 0.35 && f.hold < 0.7 && f.blockHolding, JSON.stringify(f));
    check(tag, 'remplissage semi-transparent, limité au bloc, PV sous le bloc', /rgba/.test(f.bg) && f.insideBlock && f.hpBelow, JSON.stringify(f));
    check(tag, 'anneau secondaire synchronisé (≈ moitié)', f.ring > 45 && f.ring < 125, String(f.ring));
    await page.screenshot({ path: `${SHOTS}/bombs151-${tag}-hold.png` });
    // 3. Relâché avant 2 s : annulation immédiate (calque remis à zéro dans la même frame), rien débité
    await pause(600);
    await release();
    await pause(60);
    f = await fill();
    check(tag, 'relâché à 1,6 s : progression remise à zéro immédiatement', !f.on && f.hold === 0 && !f.blockHolding, JSON.stringify(f));
    await pause(800);
    after = await snap();
    check(tag, 'relâché à 1,6 s : pas d\'explosion, rien débité', after.seq === before.seq && after.depth === before.depth && (await owned()) === 3);

    // 4. Maintien continu : explosion unique vers 2 s (pas 3), maintien prolongé sans répétition
    await pause(2500);
    before = await snap();
    let tUse = 0;
    const onReq = r => { if (!tUse && /\/api\/bombs\/use/.test(r.url())) tUse = Date.now(); };
    page.on('request', onReq);
    const t0 = Date.now();
    await press();
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 6000, polling: 20 });
    const dt = Date.now() - t0, du = tUse - t0;
    page.off('request', onReq);
    check(tag, 'explosion envoyée au serveur à ≈ 2 s de maintien (plus 3 s)', du >= 1900 && du < 2300, `envoi ${du} ms, bloc remplacé ${dt} ms`);
    await pause(2500);
    await release();
    await pause(800);
    after = await snap();
    f = await fill();
    check(tag, 'une seule explosion (+1 m), une bombe débitée', after.depth === before.depth + 1 && (await owned()) === 2, `${before.depth}→${after.depth}`);
    check(tag, 'après explosion : progression effacée', !f.on && f.hold === 0, JSON.stringify(f));
    await page.screenshot({ path: `${SHOTS}/bombs151-${tag}-after.png` });
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
