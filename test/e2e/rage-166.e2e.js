/**
 * Parcours Chromium réels du ticket #166 (mode Rage + potions), serveur de TEST seulement, 320×640, 390×844 (tactile CDP)
 * et PC 1280×900 (souris) :
 *  - jauge visible sous le bloc, « Activer la rage » quand elle est pleine, minuterie serveur ;
 *  - maintien 2,0 s relâché : rien ; maintien 3 s : bloc détruit une fois (profondeur +1) ; un toucher court mine ;
 *  - ouverture du 26/12 : compte sans accès aux potions = jauge et Rage seules, aucun bouton 🧪 ; rafale de touchers courts pendant la
 *    Rage = aucun appel de maintien ;
 *  - potions : sélecteur 🧪, « Boire » lance la Rage sans vider la jauge ; captures pour la recette UX (#139).
 *
 *   NODE_ENV=test DB_FILE=test-166.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/rage-166.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(PW).filter(d => /^chromium(_headless_shell)?-/.test(d)).sort().map(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${PW}/${d}/chrome-linux/headless_shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (method, path, body) => fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: body ? JSON.stringify(body) : undefined });

(async () => {
  for (const k of ['rage', 'rage_potions']) {
    const r0 = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'e2e #166' });
    if (!r0.ok) throw new Error(`drapeau ${k} : ${r0.status}`);
  }
  const browser = await chromium.launch({ executablePath: exe });
  for (const [w, h, tag] of [[320, 640, 'm320'], [390, 844, 'm390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const user = `rg${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    const g = await admin('POST', '/api/admin/rage/grant', { username: user, item: 'rage_2', qty: 1, fillGauge: true });
    check(tag, 'outil de recette admin', g.ok, String(g.status));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.waitForSelector('#rage-bar:not([hidden]) .rage-go', { timeout: 10_000 });
    await page.screenshot({ path: `${SHOTS}/rage-166-${tag}-ready.png` });
    const force = () => page.evaluate(async () => {
      Blocks.current = { ...Blocks.current, type: Blocks.byId('pierre'), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined };
      renderBlock(); Save.save(); await _syncToCloud();
    });
    await force();
    await page.click('#rage-bar .rage-go');
    await page.waitForFunction(() => DigRage.isActive(), null, { timeout: 5000 });
    const secs = await page.evaluate(() => DigRage.remainingSecs());
    check(tag, 'Rage activée (30 s serveur)', secs >= 28 && secs <= 30, String(secs));
    const snap = () => page.evaluate(() => ({ depth: GameState.depth, seq: Blocks.current.seq, hp: Blocks.current.hp, manual: GameState.seasonStats.manualBlocks }));
    const cdp = mobile ? await ctx.newCDPSession(page) : null;
    const center = () => page.evaluate(() => { const r = document.getElementById('block').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const press = async () => { const c = await center(); if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y }] }); else { await page.mouse.move(c.x, c.y); await page.mouse.down(); } };
    const release = () => (mobile ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());

    // 1. Maintien 2 s relâché : aucun bloc détruit
    let before = await snap();
    await press(); await pause(1500);
    await page.screenshot({ path: `${SHOTS}/rage-166-${tag}-holding.png` });
    const holding = await page.evaluate(() => document.getElementById('block').classList.contains('rage-holding'));
    check(tag, 'fissures incandescentes pendant le maintien', holding);
    await pause(500); await release(); await pause(1200);
    let after = await snap();
    check(tag, 'maintien de 2 s : rien détruit', after.depth === before.depth && after.seq === before.seq, `${before.depth}→${after.depth}`);
    await force(); await pause(300);
    // 2. Maintien 3 s+ : un bloc détruit, compté manuel (Rage naturelle)
    before = await snap();
    await press(); await pause(3900); await release(); await pause(1500);
    after = await snap();
    check(tag, 'maintien de 3 s : bloc détruit une fois', after.depth === before.depth + 1, `${before.depth}→${after.depth}`);
    check(tag, 'Rage naturelle : un bloc manuel', after.manual >= before.manual + 1 && after.manual <= before.manual + 2, `${before.manual}→${after.manual}`);
    // 3. Toucher court pendant la Rage : coup normal
    await force(); await pause(300);
    before = await snap();
    if (mobile) await page.tap('#block'); else await page.click('#block');
    await pause(400);
    after = await snap();
    check(tag, 'toucher court : coup normal', after.seq === before.seq && after.hp < before.hp, `${before.hp}→${after.hp}`);
    // 3 bis. Rafale de touchers courts : des coups normaux, aucun maintien envoyé au serveur
    let holds = 0; const count = r => { if (/\/api\/rage\/hold/.test(r.url())) holds++; };
    page.on('request', count);
    for (let i = 0; i < 12; i++) { await press(); await pause(40); await release(); await pause(90); }
    await pause(400); page.off('request', count);
    check(tag, 'rafale de touchers courts : aucun appel de maintien', holds === 0, String(holds));
    // 4. Potion refusée pendant la Rage (rien consommé), sélecteur visible
    await page.click('#rage-bar .rage-pbtn');
    await page.screenshot({ path: `${SHOTS}/rage-166-${tag}-potions.png` });
    const disabled = await page.evaluate(() => [...document.querySelectorAll('#rage-bar .rage-drink')].every(b => b.disabled));
    check(tag, 'potion indisponible pendant une Rage', disabled);
    const pv = await page.evaluate(async () => (await (await fetch('/api/rage')).json()).potions.find(p => p.item === 'rage_2').owned);
    check(tag, 'potion conservée', pv === 1, String(pv));
    const text = () => page.evaluate(() => document.getElementById('rage-bar').textContent);
    // 5. Potion bue après la Rage : bloc classé, sans œuf annoncé
    await page.click('#rage-bar .rage-pbtn');
    await page.waitForFunction(() => !DigRage.isActive(), null, { timeout: 40_000 });
    await page.evaluate(() => { document.querySelector('#rage-bar .rage-pbtn').click(); });
    await page.click('#rage-bar .rage-drink');
    await page.waitForFunction(() => DigRage.isActive(), null, { timeout: 5000 });
    check(tag, 'potion : « Classement : oui. Œuf fossile : non. »', /Classement : oui\. Œuf fossile : non\./.test(await text()));
    await force(); await pause(300);
    before = await snap();
    await press(); await pause(3900); await release(); await pause(1500);
    after = await snap();
    check(tag, 'potion : un bloc détruit, un bloc manuel', after.depth === before.depth + 1 && after.manual === before.manual + 1, `${before.manual}→${after.manual}`);
    await page.screenshot({ path: `${SHOTS}/rage-166-${tag}-potion-active.png` });
    // 6. Potions fermées à ce compte (état public du 26/12) : ni bouton, ni palier, activation refusée
    await admin('PUT', '/api/admin/previews/rage_potions', { mode: 'off' });
    await page.evaluate(() => DigRage.load());
    await page.click('#rage-bar .rage-gauge-btn');
    const pub = await page.evaluate(async () => ({ btn: document.querySelectorAll('#rage-bar .rage-pbtn').length, bar: !document.getElementById('rage-bar').hidden, txt: document.getElementById('rage-bar').textContent,
      act: (await fetch('/api/rage/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: 'potion', item: 'rage_2', requestId: 'e2e166potion' }) })).status }));
    check(tag, 'sans accès aux potions : jauge seule, aucune mention', pub.bar && pub.btn === 0 && !/otion/.test(pub.txt) && pub.act === 404, JSON.stringify(pub).slice(0, 200));
    await page.screenshot({ path: `${SHOTS}/rage-166-${tag}-public.png` });
    await admin('PUT', '/api/admin/previews/rage_potions', { mode: 'public', go: 'GO', note: 'e2e #166' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(tag, 'aucun débordement horizontal', !overflow);
    check(tag, 'aucune erreur console', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
