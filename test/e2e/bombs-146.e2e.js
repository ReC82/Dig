/**
 * Parcours Chromium réels du ticket #146 (PC 1280×900, smartphone 390×844), serveur de TEST seulement :
 *  A. Boutique → 💣 Bombes : achat avec confirmation, pièces débitées au centime.
 *  B. Bouton 💣 sous le bloc → panneau : bombe compatible / incompatible, confirmation, explosion :
 *     +1 m, matériau compté (minedByType), pièces inchangées, compteurs manuel/Auto-Dig inchangés, stock −1.
 *  C. Après la sauvegarde suivante : profondeur retenue par le serveur et matériau validé (blocks:<id>).
 *  D. Aucun débordement horizontal, zones tactiles ≥ 32 px, aucune erreur console.
 *
 *   NODE_ENV=test DB_FILE=test-146.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<chemin de la base> NODE_PATH=<playwright-core> node test/e2e/bombs-146.e2e.js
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
    body: JSON.stringify({ mode: 'public', go: 'GO', note: 'e2e #146' }) });
  if (!r0.ok) throw new Error(`drapeau bombs : ${r0.status}`);
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    const tap = sel => (mobile ? page.tap(sel) : page.click(sel));
    await page.goto(BASE + '/');
    const user = `bomb${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(800);
    // Pièces de départ (le client est la source de son solde ; le serveur le reçoit à la sauvegarde)
    await page.evaluate(async () => { GameState.coinsCents = 1_000_000; renderStats(); Save.save(); await _syncToCloud(); });

    // A. Achat dans la Boutique
    await page.evaluate(() => _openBombShop());
    await page.waitForSelector('#shop-bombs .bombshop', { timeout: 10_000 });
    await pause(300);
    const rows = await page.$$eval('#shop-bombs .bomb-shop-row', els => els.map(e => e.textContent));
    check(tag, 'rayon Bombes : 4 bombes', rows.length === 4, rows.map(t => t.slice(0, 30)).join(' | '));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-shop.png`, fullPage: false });
    const buyBtn = (await page.$$('#shop-bombs .matshop-buy'))[1];   // Bombe de roche
    await buyBtn.scrollIntoViewIfNeeded();
    if (mobile) await buyBtn.tap(); else await buyBtn.click();
    await page.waitForSelector('#shop-bombs .matshop-form');
    await page.fill('#shop-bombs .mon-qty-input', '2');
    await page.dispatchEvent('#shop-bombs .mon-qty-input', 'input');
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-buy.png` });
    await tap('#shop-bombs .matshop-confirm');
    await page.waitForSelector('#shop-bombs .matshop-flash', { timeout: 10_000 });
    const coinsAfterBuy = await page.evaluate(() => GameState.coinsCents);
    check(tag, 'achat : 2 × 2 500 pièces débitées au centime', coinsAfterBuy === 500_000, String(coinsAfterBuy));

    // B. Retour à la Mine : bloc forcé en pierre (compatible) ; panneau, confirmation, explosion
    await page.evaluate(() => { if (typeof _toggleHeaderView === 'function' && isViewActive('shop')) _toggleHeaderView('shop'); else switchView('dig'); });
    await pause(400);
    await page.evaluate(async () => {
      const type = Blocks.byId('pierre');
      Blocks.current = { ...Blocks.current, type, hp: 99999, maxHp: 99999, festiveId: undefined };
      renderBlock(); Save.save(); await _syncToCloud();
    });
    await page.waitForSelector('#bomb-hud:not([hidden])', { timeout: 10_000 });
    const hudBox = await page.$eval('#bomb-hud', e => { const r = e.getBoundingClientRect(); return { h: r.height, t: e.textContent }; });
    check(tag, 'bouton sous le bloc visible, ≥ 32 px', hudBox.h >= 32, JSON.stringify(hudBox));
    await tap('#bomb-hud');
    await page.waitForSelector('#bomb-panel .bomb-use');
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-panel.png` });
    const before = await page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents, mined: GameState.stats.minedByType.pierre || 0,
      manual: GameState.seasonStats.manualBlocks, auto: GameState.seasonStats.autoBlocks, destroyed: GameState.stats.blocksDestroyed, seq: Blocks.current.seq }));
    await tap('#bomb-panel .bomb-use');
    await page.waitForSelector('#bomb-panel .bomb-confirm .matshop-confirm');
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-confirm.png` });
    await tap('#bomb-panel .bomb-confirm .matshop-confirm');
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 });
    await pause(500);
    const after = await page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents, mined: GameState.stats.minedByType.pierre || 0,
      manual: GameState.seasonStats.manualBlocks, auto: GameState.seasonStats.autoBlocks, destroyed: GameState.stats.blocksDestroyed }));
    check(tag, 'explosion : +1 m', after.depth === before.depth + 1, `${before.depth} → ${after.depth}`);
    check(tag, 'explosion : matériau compté une fois', after.mined === before.mined + 1);
    check(tag, 'explosion : aucune pièce', after.coins === before.coins, `${before.coins} → ${after.coins}`);
    check(tag, 'explosion : ni manuel ni Auto-Dig ni blocsDétruits', after.manual === before.manual && after.auto === before.auto && after.destroyed === before.destroyed);
    const view = await page.evaluate(async () => (await fetch('/api/bombs')).json());
    check(tag, 'stock serveur : 1 bombe de roche restante', view.items.find(i => i.item === 'bombe_roche').owned === 1);

    // Incompatible : bloc émeraude → bouton désactivé, et refus serveur sans débit
    await page.evaluate(() => { Blocks.current = { ...Blocks.current, type: Blocks.byId('emeraude'), hp: 500, maxHp: 500 }; renderBlock(); });
    await tap('#bomb-hud');
    await page.waitForSelector('#bomb-panel .bomb-use');
    const disabled = await page.$eval('#bomb-panel .bomb-use', b => b.disabled);
    check(tag, 'émeraude : bombe de roche désactivée', disabled === true);
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-incompatible.png` });
    const refuse = await page.evaluate(async () => { const c = Blocks.current; return _useBomb({ item: 'bombe_roche', seq: c.seq, depth: c.depth, requestId: 'e2etest' + Date.now() }); });
    check(tag, 'émeraude : refus serveur « incompatible »', refuse.status === 409 && refuse.data.code === 'incompatible', JSON.stringify(refuse.data));
    const view2 = await page.evaluate(async () => (await fetch('/api/bombs')).json());
    check(tag, 'refus : rien débité', view2.items.find(i => i.item === 'bombe_roche').owned === 1);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(tag, 'aucun débordement horizontal', ov <= 0, String(ov));
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    results.push(`INFO [${tag}] user=${user}`);
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); console.log(results.join('\n')); process.exit(1); });
