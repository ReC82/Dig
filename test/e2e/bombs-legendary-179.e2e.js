/**
 * Parcours Chromium réels du ticket #179 (GO du propriétaire du 25/12), serveur de TEST seulement, 320×640, 390×844
 * (tactile CDP réel) et PC 1280×900 (souris) :
 *  - bloc légendaire (diamant) : maintien de 2 s → fenêtre d'avertissement AVANT tout débit (bloc et stock intacts) ;
 *  - un tap sur le fond (là où est le bloc) ne ferme pas la fenêtre et ne mine pas ;
 *  - « Continuer à miner » (focus par défaut) : fenêtre fermée, rien débité ;
 *  - bloc changé pendant la fenêtre (Auto-Dig…) : fenêtre rangée, rien débité ;
 *  - « Utiliser la bombe » (double clic) : une seule explosion, une seule bombe débitée ;
 *  - bloc ordinaire (pierre) : flux #151 inchangé, aucune fenêtre ;
 *  - captures FR (3 tailles) + EN/NL/ES (390) pour la recette UX (#139).
 *
 *   NODE_ENV=test DB_FILE=test-179.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/bombs-legendary-179.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const PW = process.env.HOME + '/.cache/ms-playwright';
const _dirs = fs.readdirSync(PW).sort();
const _full = _dirs.filter(d => d.startsWith('chromium-')).pop();
const _shell = _dirs.filter(d => d.startsWith('chromium_headless_shell-')).pop();
const CHROME = _full ? `${PW}/${_full}/chrome-linux64/chrome` : `${PW}/${_shell}/chrome-headless-shell-linux64/chrome-headless-shell`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const r0 = await fetch(`${BASE}/api/admin/previews/bombs`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` },
    body: JSON.stringify({ mode: 'public', go: 'GO', note: 'e2e #179' }) });
  if (!r0.ok) throw new Error(`drapeau bombs : ${r0.status}`);
  const browser = await chromium.launch({ executablePath: CHROME });
  const runs = [[320, 640, 'm320', 'fr', true], [390, 844, 'm390', 'fr', true], [1280, 900, 'pc', 'fr', true],
    [390, 844, 'en390', 'en', false], [390, 844, 'nl390', 'nl', false], [390, 844, 'es390', 'es', false]];
  for (const [w, h, tag, lang, full] of runs) {
    const mobile = !tag.startsWith('pc');
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const user = `lg${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(800);
    await page.evaluate(async () => {
      GameState.coinsCents = 1_000_000_000; renderStats(); Save.save(); await _syncToCloud();
      const items = (await (await fetch('/api/bombs')).json()).items;
      const p = id => items.find(i => i.item === id).priceCents;
      await _buyBomb({ item: 'charge_gemmes', qty: 3, unitCents: p('charge_gemmes'), requestId: 'e2e179g' + Date.now() });
      await _buyBomb({ item: 'bombe_roche', qty: 1, unitCents: p('bombe_roche'), requestId: 'e2e179r' + Date.now() });
      await DigBombs.load();
    });
    const force = id => page.evaluate(async b => {
      Blocks.current = { ...Blocks.current, type: Blocks.byId(b), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined };
      renderBlock(); Save.save(); await _syncToCloud();
    }, id);
    await force('diamant');
    await page.waitForSelector('#bomb-quick:not([hidden]):not(.is-off)', { timeout: 10_000 });
    const snap = () => page.evaluate(() => ({ depth: GameState.depth, seq: Blocks.current.seq, hp: Blocks.current.hp }));
    const owned = id => page.evaluate(async i => ((await (await fetch('/api/bombs')).json()).items.find(x => x.item === i) || {}).owned || 0, id);
    const cdp = mobile ? await ctx.newCDPSession(page) : null;
    const center = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
    const press = async () => { const c = await center('#bomb-quick'); if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y }] }); else { await page.mouse.move(c.x, c.y); await page.mouse.down(); } };
    const release = () => (mobile ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
    const tapAt = async c => { if (mobile) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else await page.mouse.click(c.x, c.y); };
    const modal = () => page.evaluate(() => {
      const m = document.getElementById('bomb-legend-modal');
      if (!m) return null;
      const s = m.querySelector('.bomb-legend-sheet').getBoundingClientRect();
      return { text: m.querySelector('.bomb-legend-text').textContent, keep: m.querySelector('.bomb-legend-keep').textContent, use: m.querySelector('.bomb-legend-use').textContent,
        focus: document.activeElement && document.activeElement.className, fits: s.left >= 0 && s.right <= innerWidth && s.top >= 0 && s.bottom <= innerHeight,
        modal: m.getAttribute('aria-modal'), eggImg: !!m.querySelector('.bomb-legend-egg img') };
    });
    const holdFull = async () => { await pause(2500); await press(); await pause(2300); await release(); await pause(400); };

    // 1. Maintien 2 s sur un diamant → fenêtre, rien débité, bloc intact
    const g0 = await owned('charge_gemmes');
    let before = await snap();
    await holdFull();
    let m = await modal();
    let after = await snap();
    check(tag, 'diamant : fenêtre d\'avertissement après 2 s', !!m && m.modal === 'true', JSON.stringify(m));
    check(tag, 'avant débit : bloc intact, stock inchangé', after.seq === before.seq && after.depth === before.depth && after.hp === before.hp && (await owned('charge_gemmes')) === g0);
    if (m) {
      check(tag, '« Continuer à miner » a le focus, fenêtre visible en entier', /bomb-legend-keep/.test(m.focus) && m.fits, JSON.stringify(m));
      check(tag, 'illustration œuf fossile réutilisée', m.eggImg);
      if (lang === 'fr') check(tag, 'texte FR exact', /Es-tu sûr de vouloir utiliser une bombe sur ce bloc légendaire \?/.test(m.text) && m.keep === 'Continuer à miner' && m.use === 'Utiliser la bombe', JSON.stringify(m));
      else check(tag, `texte ${lang} traduit`, !/Es-tu sûr/.test(m.text) && m.text.length > 30, m.text);
    }
    await page.screenshot({ path: `${SHOTS}/bombs179-${tag}-warning.png` });
    if (!full) {
      await page.click('.bomb-legend-keep');
      check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
      await ctx.close();
      continue;
    }

    // 2. Tap sur le fond, à l'endroit du bloc : la fenêtre reste, le bloc n'est pas frappé
    const bc = await center('#block');
    await tapAt(bc); await pause(200); await tapAt(bc); await pause(300);
    after = await snap();
    check(tag, 'tap de minage sur le fond : fenêtre conservée, bloc non frappé', !!(await modal()) && after.hp === before.hp);

    // 3. Continuer à miner → fermée, rien débité
    if (mobile) await page.tap('.bomb-legend-keep'); else await page.click('.bomb-legend-keep');
    await pause(300);
    check(tag, '« Continuer à miner » : fenêtre fermée, rien débité', !(await modal()) && (await owned('charge_gemmes')) === g0);
    if (mobile) await page.tap('#block'); else await page.click('#block');
    await pause(300);
    check(tag, 'après annulation : le minage reprend', (await snap()).hp < before.hp);

    // 4. Bloc changé pendant la fenêtre (Auto-Dig, autre appareil) → rangée sans débit
    await force('diamant');
    await holdFull();
    check(tag, 'fenêtre rouverte (aucun « ne plus demander »)', !!(await modal()));
    await page.evaluate(async () => { Blocks.current = { ...Blocks.current, seq: Blocks.current.seq + 1, depth: Blocks.current.depth }; GameState.blockSeq = Blocks.current.seq; renderBlock(); });
    await pause(300);
    check(tag, 'bloc changé : fenêtre rangée, rien débité', !(await modal()) && (await owned('charge_gemmes')) === g0);
    await page.evaluate(async () => { Blocks.current = { ...Blocks.current, seq: Blocks.current.seq - 1 }; GameState.blockSeq = Blocks.current.seq; renderBlock(); });

    // 5. Utiliser la bombe (double clic) → une seule explosion, une seule bombe
    await force('diamant');
    before = await snap();
    await holdFull();
    check(tag, 'fenêtre avant confirmation', !!(await modal()));
    await page.evaluate(() => { const b = document.querySelector('.bomb-legend-use'); b.click(); b.click(); });
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 6000, polling: 50 });
    await pause(1500);
    after = await snap();
    check(tag, 'confirmé : une explosion (+1 m), une seule bombe débitée', after.depth === before.depth + 1 && (await owned('charge_gemmes')) === g0 - 1, `${before.depth}→${after.depth}`);
    check(tag, 'fenêtre fermée après l\'explosion', !(await modal()));
    await page.screenshot({ path: `${SHOTS}/bombs179-${tag}-after.png` });

    // 6. Bloc ordinaire : flux #151 inchangé (aucune fenêtre)
    await force('pierre');
    before = await snap();
    await pause(2500);
    await press();
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 6000, polling: 50 }).catch(() => {});
    await release();
    await pause(800);
    after = await snap();
    check(tag, 'pierre : explosion directe sans fenêtre', after.depth === before.depth + 1 && (await owned('bombe_roche')) === 0 && !(await modal()), `${before.depth}→${after.depth}`);
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
