/**
 * Parcours Chromium réels du ticket #146 (PC 1280×900, smartphone 390×844), serveur de TEST seulement :
 *  A. Boutique → 💣 Bombes : achat avec confirmation, pièces débitées au centime.
 *  B. Recette 17/12 : petite icône à côté du bloc (bombe compatible seulement, quantité compatible) ; confirmation avec
 *     « Ne plus me demander de confirmer » ; Annuler sans débit ni changement de préférence ; action directe ensuite ;
 *     choix compact si plusieurs bombes compatibles ; explosion : +1 m, matériau compté, aucune pièce, ni manuel ni Auto-Dig.
 *  C. Paramètres : confirmation réactivable (préférence du compte, serveur).
 *  D. « Sauvegardé ✓ » sous les compteurs (plus sur le bas de l'écran) ; boutons au style du jeu ; aucun débordement,
 *     aucune erreur console.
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
    // Boutons de la fenêtre d'achat : style du jeu, plus le gris natif (recette 17/12)
    const btnStyle = await page.evaluate(async () => {
      const b = document.querySelector('#shop-bombs .matshop-confirm') || null;
      return b ? { r: getComputedStyle(b).borderRadius, h: b.getBoundingClientRect().height } : null;
    });
    await tap('#shop-bombs .matshop-confirm');
    await page.waitForSelector('#shop-bombs .matshop-flash', { timeout: 10_000 });
    const coinsAfterBuy = await page.evaluate(() => GameState.coinsCents);
    check(tag, 'achat : 2 × 2 500 pièces débitées au centime', coinsAfterBuy === 500_000, String(coinsAfterBuy));


    // B. Retour à la Mine : bloc forcé en pierre (compatible) → petite icône à côté du bloc, quantité compatible
    await page.evaluate(() => { if (typeof _toggleHeaderView === 'function' && isViewActive('shop')) _toggleHeaderView('shop'); else switchView('dig'); });
    await pause(400);
    const force = id => page.evaluate(async id => {
      Blocks.current = { ...Blocks.current, type: Blocks.byId(id), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined };
      renderBlock(); Save.save(); await _syncToCloud();
    }, id);
    const snap = () => page.evaluate(() => ({ depth: GameState.depth, coins: GameState.coinsCents, mined: { ...GameState.stats.minedByType },
      manual: GameState.seasonStats.manualBlocks, auto: GameState.seasonStats.autoBlocks, destroyed: GameState.stats.blocksDestroyed, seq: Blocks.current.seq }));
    const server = () => page.evaluate(async () => (await fetch('/api/bombs')).json());
    const owned = (v, id) => (v.items.find(i => i.item === id) || {}).owned || 0;
    await force('pierre');
    await page.waitForSelector('#bomb-quick:not([hidden])', { timeout: 10_000 });
    const q = await page.evaluate(() => { const b = document.getElementById('bomb-quick').getBoundingClientRect(); const k = document.getElementById('block').getBoundingClientRect();
      return { w: b.width, h: b.height, right: b.right, left: b.left, blockLeft: k.left, midDiff: Math.abs((b.top + b.bottom) / 2 - (k.top + k.bottom) / 2),
        n: document.querySelector('#bomb-quick .bomb-quick-n').textContent, ico: document.querySelector('#bomb-quick .bomb-quick-ico').textContent };
    });
    check(tag, 'icône à côté du bloc (à gauche, centrée), ≥ 44 px, dans l\'écran', q.w >= 44 && q.h >= 44 && q.right <= q.blockLeft && q.left >= 0 && q.midDiff < 4, JSON.stringify(q));
    check(tag, 'icône officielle de la bombe + quantité compatible (2)', q.ico === '💣' && q.n === '2', `${q.ico} ${q.n}`);
    check(tag, 'plus de gros bouton ni de panneau', await page.evaluate(() => !document.getElementById('bomb-hud') && !document.getElementById('bomb-panel')));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-icon.png` });

    // B1. Premier geste : confirmation avec la case « Ne plus me demander » ; Annuler → rien débité, préférence inchangée
    let before = await snap();
    await tap('#bomb-quick');
    await page.waitForSelector('#bomb-pop:not([hidden]) .bomb-fire');
    const pop = await page.evaluate(() => { const p = document.getElementById('bomb-pop'); const r = p.getBoundingClientRect();
      return { cb: !!p.querySelector('.bomb-dont-ask input[type=checkbox]'), text: p.textContent, l: r.left, r: r.right, vw: innerWidth,
        rad: getComputedStyle(p.querySelector('.bomb-fire')).borderRadius }; });
    check(tag, 'confirmation : case « Ne plus me demander de confirmer »', pop.cb && /Ne plus me demander de confirmer/.test(pop.text));
    check(tag, 'fenêtre dans l\'écran, boutons au style du jeu', pop.l >= 0 && pop.r <= pop.vw && pop.rad === '10px', JSON.stringify(pop).slice(0, 160));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-confirm.png` });
    await page.check('#bomb-pop .bomb-dont-ask input');
    await tap('#bomb-pop .bomb-cancel');
    await pause(400);
    let v = await server();
    check(tag, 'Annuler : rien débité, préférence inchangée (case cochée ignorée)', owned(v, 'bombe_roche') === 2 && v.prefs.confirm === true
      && await page.evaluate(() => document.getElementById('bomb-pop').hidden), JSON.stringify(v.prefs));

    // B2. Confirmation avec la case cochée → explosion ; préférence du compte enregistrée
    await tap('#bomb-quick');
    await page.waitForSelector('#bomb-pop:not([hidden]) .bomb-fire');
    const reCb = await page.$eval('#bomb-pop .bomb-dont-ask input', c => c.checked);
    check(tag, 'case décochée à la réouverture', reCb === false);
    await page.check('#bomb-pop .bomb-dont-ask input');
    await tap('#bomb-pop .bomb-fire');
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 });
    await pause(500);
    let after = await snap();
    check(tag, 'explosion : +1 m', after.depth === before.depth + 1, `${before.depth} → ${after.depth}`);
    check(tag, 'explosion : matériau compté une fois', (after.mined.pierre || 0) === (before.mined.pierre || 0) + 1);
    check(tag, 'explosion : aucune pièce', after.coins === before.coins, `${before.coins} → ${after.coins}`);
    check(tag, 'explosion : ni manuel ni Auto-Dig ni blocsDétruits', after.manual === before.manual && after.auto === before.auto && after.destroyed === before.destroyed);
    v = await server();
    check(tag, 'stock serveur 1 + préférence « sans confirmation » enregistrée', owned(v, 'bombe_roche') === 1 && v.prefs.confirm === false, JSON.stringify(v.prefs));

    // B3. Sans confirmation, un seul type compatible : un geste = explosion directe
    await force('granite');
    await page.waitForSelector('#bomb-quick:not([hidden])');
    before = await snap();
    await tap('#bomb-quick');
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 });
    await pause(500);
    after = await snap();
    check(tag, 'action directe : explosion sans fenêtre', after.depth === before.depth + 1 && await page.evaluate(() => document.getElementById('bomb-pop').hidden));
    v = await server();
    check(tag, 'action directe : 1 bombe débitée', owned(v, 'bombe_roche') === 0);
    check(tag, 'stock épuisé → icône masquée', await page.evaluate(() => { renderBlock(); return document.getElementById('bomb-quick').hidden; }));

    // B4. Plusieurs bombes compatibles : choix compact (sans confirmation) ; incompatible jamais proposé
    await page.evaluate(async () => {
      GameState.coinsCents = 10_000_000; renderStats(); Save.save(); await _syncToCloud();
      const cat = (await (await fetch('/api/bombs')).json()).items;
      for (const id of ['petard_terre', 'bombe_roche', 'charge_gemmes']) {
        const it = cat.find(i => i.item === id);
        await _buyBomb({ item: id, qty: 1, unitCents: it.priceCents, requestId: 'e2eb' + id + Date.now() });
      }
    });
    await page.evaluate(() => DigBombs.load());
    await force('pierre');
    await page.waitForSelector('#bomb-quick:not([hidden])');
    const n2 = await page.$eval('#bomb-quick .bomb-quick-n', e => e.textContent);
    check(tag, 'pierre : quantité compatible seulement (roche + gemmes = 2, pétard exclu)', n2 === '2', n2);
    before = await snap();
    await tap('#bomb-quick');
    await page.waitForSelector('#bomb-pop:not([hidden]) .bomb-choice');
    const choices = await page.$$eval('#bomb-pop .bomb-choice', els => els.map(e => e.textContent));
    check(tag, 'choix compact : 2 bombes compatibles, pas le pétard', choices.length === 2 && !choices.some(c => /Pétard/.test(c)), choices.join(' | '));
    check(tag, 'choix sans case (confirmation désactivée)', !(await page.$('#bomb-pop .bomb-dont-ask')));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-choice.png` });
    await (mobile ? page.tap('#bomb-pop .bomb-choice >> nth=0') : page.click('#bomb-pop .bomb-choice >> nth=0'));
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 });
    await pause(500);
    v = await server();
    check(tag, 'choix : la bombe choisie (roche) est débitée, les autres non', owned(v, 'bombe_roche') === 0 && owned(v, 'charge_gemmes') === 1 && owned(v, 'petard_terre') === 1);

    // Incompatible : émeraude → icône masquée pour le pétard ; refus serveur sans débit
    await page.evaluate(() => { Blocks.current = { ...Blocks.current, type: Blocks.byId('emeraude'), hp: 500, maxHp: 500 }; renderBlock(); });
    const nEm = await page.evaluate(() => document.getElementById('bomb-quick').hidden ? 'hidden' : document.querySelector('#bomb-quick .bomb-quick-n').textContent);
    check(tag, 'émeraude : seule la charge à gemmes compte (1)', nEm === '1', nEm);
    const refuse = await page.evaluate(async () => { const c = Blocks.current; return _useBomb({ item: 'petard_terre', seq: c.seq, depth: c.depth, requestId: 'e2etest' + Date.now() }); });
    check(tag, 'émeraude + pétard : refus serveur « incompatible »', refuse.status === 409 && refuse.data.code === 'incompatible', JSON.stringify(refuse.data));
    v = await server();
    check(tag, 'refus : rien débité', owned(v, 'petard_terre') === 1);

    // C. Paramètres : confirmation réactivable (préférence du compte)
    await page.evaluate(() => switchView('settings'));
    await page.waitForSelector('#opt-bomb-confirm');
    check(tag, 'Paramètres : case « confirmation » décochée', !(await page.$eval('#opt-bomb-confirm', c => c.checked)));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-settings.png` });
    await (mobile ? page.tap('#opt-bomb-confirm') : page.click('#opt-bomb-confirm'));
    await pause(600);
    v = await server();
    check(tag, 'Paramètres : confirmation réactivée côté serveur', v.prefs.confirm === true);
    await page.evaluate(() => switchView('dig'));
    await pause(300);

    // D. « Sauvegardé ✓ » : sous les compteurs, jamais sur le bas de l'écran (gains, boutons)
    const crowded = await page.evaluate(async () => {
      showAchievement('💣', 'Message de test assez long pour tenir sur deux lignes sur un smartphone en portrait', 'success');
      showAchievement('💣', 'Deuxième message de test assez long pour tenir sur deux lignes sur smartphone', 'success');
      await new Promise(r => setTimeout(r, 300));
      const el = document.getElementById('save-toast'); el.classList.remove('visible'); await new Promise(r => setTimeout(r, 300));
      showSaveToast();
      await new Promise(r => setTimeout(r, 350));
      const t = el.getBoundingClientRect(), e = document.getElementById('event-toasts').getBoundingClientRect();
      return { visible: getComputedStyle(el).opacity !== '0', overlap: el.classList.contains('visible') && t.top < e.bottom && t.bottom > e.top };
    });
    check(tag, 'toast Sauvegardé jamais sur les messages du minage', !crowded.overlap, JSON.stringify(crowded));
    const toast = await page.evaluate(async () => {
      document.getElementById('event-toasts')?.replaceChildren();
      document.getElementById('save-toast').classList.remove('visible');
      showSaveToast();
      await new Promise(r => setTimeout(r, 350));
      const t = document.getElementById('save-toast').getBoundingClientRect();
      const st = document.getElementById('stats').getBoundingClientRect();
      const blk = document.getElementById('block').getBoundingClientRect();
      return { shown: document.getElementById('save-toast').classList.contains('visible'), top: t.top, bottom: t.bottom, statsBottom: st.bottom, blockTop: blk.top, vh: innerHeight };
    });
    check(tag, 'toast Sauvegardé sous les compteurs, au-dessus du bloc', toast.shown && toast.top >= toast.statsBottom && toast.bottom <= toast.blockTop, JSON.stringify(toast));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-toast.png` });
    check(tag, 'Boutique : bouton « Confirmer l\'achat » au style du jeu', !!btnStyle && btnStyle.r === '10px' && btnStyle.h >= 36, JSON.stringify(btnStyle));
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
