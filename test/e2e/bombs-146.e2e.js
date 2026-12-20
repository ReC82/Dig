/**
 * Parcours Chromium réels du ticket #146 (PC 1280×900, smartphone 390×844), serveur de TEST seulement :
 *  A. Boutique → 💣 Bombes : achat avec confirmation, pièces débitées au centime.
 *  B. Décision du 17/12 23:38 : icône ronde à côté du bloc, toujours visible ; quantité de la bombe compatible la moins
 *     puissante (choix automatique) ; explosion seulement après un MAINTIEN continu de 2 s depuis #151 (souris, toucher CDP, Espace) ;
 *     toucher court, relâchement anticipé, glissé hors de l'icône, changement de bloc, perte du focus → rien débité ;
 *     une seule explosion par maintien ; grisée sans stock → Boutique prépositionnée ; plus de confirmation ni de menu.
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
    await page.evaluate(async () => { GameState.coinsCents = 10_000_000; renderStats(); Save.save(); await _syncToCloud(); });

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
    check(tag, 'achat : 2 × 25 000 pièces débitées au centime', coinsAfterBuy === 5_000_000, String(coinsAfterBuy));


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
    check(tag, 'icône de la bombe de roche + sa quantité (2)', q.ico === '💣' && q.n === '2', `${q.ico} ${q.n}`);
    check(tag, 'plus de gros bouton ni de panneau', await page.evaluate(() => !document.getElementById('bomb-hud') && !document.getElementById('bomb-panel')));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-icon.png` });

    // Gestes de maintien : souris (PC), vrais événements tactiles CDP (mobile), clavier (Espace)
    const cdp = mobile ? await ctx.newCDPSession(page) : null;
    const center = () => page.evaluate(() => { const r = document.getElementById('bomb-quick').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const press = async () => { const c = await center(); if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y }] }); else { await page.mouse.move(c.x, c.y); await page.mouse.down(); } return c; };
    const moveTo = (x, y) => (mobile ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y));
    const release = () => (mobile ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
    const state = () => page.evaluate(() => { const b = document.getElementById('bomb-quick'); return { hidden: b.hidden, off: b.classList.contains('is-off'),
      holding: b.classList.contains('is-holding'), n: b.querySelector('.bomb-quick-n').hidden ? '' : b.querySelector('.bomb-quick-n').textContent,
      ico: b.querySelector('.bomb-quick-ico').textContent, label: b.getAttribute('aria-label'), item: b.dataset.item,
      hint: b.querySelector('.bomb-quick-hint').hidden ? '' : b.querySelector('.bomb-quick-hint').textContent,
      ring: Number(b.querySelector('.bomb-ring-arc').style.strokeDashoffset) }; });
    const sameBlock = (a, b) => a.depth === b.depth && a.seq === b.seq;
    check(tag, 'aucune fenêtre de confirmation ni de choix dans la page', await page.evaluate(() => !document.getElementById('bomb-pop')));

    // B1. Clic / toucher court : rien n'explose, rien n'est débité, rappel « Maintiens 2 s »
    let before = await snap();
    if (mobile) await page.tap('#bomb-quick'); else await page.click('#bomb-quick');
    await pause(400);
    let st = await state();
    let v = await server();
    check(tag, 'toucher court : pas d\'explosion, rien débité', sameBlock(before, await snap()) && owned(v, 'bombe_roche') === 2, JSON.stringify(st));
    check(tag, 'toucher court : rappel « Maintiens 2 s »', /2/.test(st.hint), st.hint);
    const hintBox = await page.evaluate(() => { const h = document.querySelector('#bomb-quick .bomb-quick-hint').getBoundingClientRect(); return { l: h.left, r: h.right, w: innerWidth }; });
    check(tag, 'rappel lisible dans l\'écran', hintBox.l >= 0 && hintBox.r <= hintBox.w, JSON.stringify(hintBox));

    // B2. Maintien 1 s (≈ moitié de 2 s) puis relâchement : anneau de progression visible, annulé sans débit
    await pause(2500);
    await press();
    await pause(1000);
    st = await state();
    check(tag, 'maintien : anneau de progression (≈ moitié)', st.holding && st.ring > 30 && st.ring < 135, String(st.ring));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-hold.png` });
    await release();
    await pause(2200);
    v = await server();
    st = await state();
    check(tag, 'relâché à 1 s : annulé, rien débité, anneau remis à zéro', sameBlock(before, await snap()) && owned(v, 'bombe_roche') === 2 && !st.holding && st.ring > 160, JSON.stringify(st));

    // B3. Glisser hors de l'icône pendant le maintien : annulé (même si le doigt reste appuyé 2 s et plus)
    const c0 = await press();
    await pause(800);
    await moveTo(c0.x + 120, c0.y - 120);
    await pause(2800);
    await release();
    await pause(500);
    v = await server();
    check(tag, 'mouvement hors de l\'icône : annulé, rien débité', sameBlock(before, await snap()) && owned(v, 'bombe_roche') === 2);

    // B4. Changement de bloc pendant le maintien (Auto-Dig) : annulé
    await press();
    await pause(800);
    await page.evaluate(() => { DigBombs.renderQuick(document.getElementById('bomb-quick'), { ...Blocks.current, seq: Blocks.current.seq + 1 }); renderBlock(); });
    await pause(2800);
    await release();
    await pause(500);
    v = await server();
    check(tag, 'changement de bloc : annulé, rien débité', sameBlock(before, await snap()) && owned(v, 'bombe_roche') === 2);

    // B5. Perte du focus de la fenêtre pendant le maintien : annulé
    await press();
    await pause(800);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await pause(2800);
    await release();
    await pause(500);
    v = await server();
    check(tag, 'perte du focus : annulé, rien débité', sameBlock(before, await snap()) && owned(v, 'bombe_roche') === 2);

    // B6. Maintien continu 2 s (prolongé jusqu'à 6 s) : UNE explosion, +1 m, matériau, aucune pièce, ni manuel ni Auto-Dig
    before = await snap();
    await press();
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 });
    const tFired = Date.now();
    await pause(Math.max(0, 3000 - (Date.now() - tFired)));
    await release();
    await pause(800);
    let after = await snap();
    v = await server();
    check(tag, 'maintien 2 s : bloc détruit, +1 m (une seule fois malgré le maintien prolongé)', after.depth === before.depth + 1, `${before.depth}→${after.depth}`);
    check(tag, 'explosion : 1 pierre comptée, aucune pièce', (after.mined.pierre || 0) === (before.mined.pierre || 0) + 1 && after.coins === before.coins);
    check(tag, 'explosion : ni manuel ni Auto-Dig', after.manual === before.manual && after.auto === before.auto);
    check(tag, 'explosion : 1 bombe débitée (serveur)', owned(v, 'bombe_roche') === 1, String(owned(v, 'bombe_roche')));

    // B7. Clavier : Espace maintenu 2 s sur l'icône (accessibilité)
    await force('pierre');
    await page.waitForFunction(() => document.querySelector('#bomb-quick .bomb-quick-n').textContent === '1');
    before = await snap();
    await page.focus('#bomb-quick');
    await page.keyboard.down('Space');
    await pause(1000);
    await page.keyboard.up('Space');
    await pause(400);
    check(tag, 'clavier : Espace relâché à 1 s → rien', sameBlock(before, await snap()));
    await page.evaluate(() => { window.__fl = []; document.addEventListener('focusin', e => window.__fl.push('in:' + (e.target.id || e.target.className || e.target.tagName)), true);
      document.addEventListener('focusout', e => window.__fl.push('out:' + (e.target.id || e.target.tagName) + '>' + (e.relatedTarget ? (e.relatedTarget.id || e.relatedTarget.tagName) : 'null')), true); });
    await page.focus('#bomb-quick');
    await page.keyboard.down('Space');
    await pause(1500);
    const kdiag = await page.evaluate(() => ({ active: document.activeElement && (document.activeElement.id || document.activeElement.tagName), cls: document.getElementById('bomb-quick').className,
      dialogs: [...document.querySelectorAll('dialog[open], .modal:not([hidden])')].map(d => d.id || d.className).join(','), fl: window.__fl, hasFocus: document.hasFocus() }));
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 }).catch(() => results.push('INFO kdiag ' + JSON.stringify(kdiag)));
    await page.keyboard.up('Space');
    await pause(800);
    v = await server();
    check(tag, 'clavier : Espace maintenu 2 s → explosion, stock 0', (await snap()).depth === before.depth + 1 && owned(v, 'bombe_roche') === 0);

    // B8. Stock compatible nul : icône toujours visible, grisée, sans quantité ; un toucher ouvre la Boutique sur la bombe de roche
    await force('pierre');
    await pause(300);
    st = await state();
    check(tag, 'sans stock : icône visible, grisée, sans quantité', !st.hidden && st.off && st.n === '', JSON.stringify(st));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-off.png` });
    before = await snap();
    if (mobile) await page.tap('#bomb-quick'); else await page.click('#bomb-quick');
    await page.waitForSelector('#shop-bombs .matshop-form', { timeout: 10_000 });
    await pause(500);
    const target = await page.evaluate(() => { const r = document.querySelector('#shop-bombs .bomb-shop-row.is-target'); const f = document.querySelector('#shop-bombs .matshop-form').getBoundingClientRect();
      return { item: r && r.dataset.item, formTop: f.top, formBottom: f.bottom, vh: innerHeight }; });
    check(tag, 'grisée → Boutique, achat prépositionné sur la bombe de roche, visible', target.item === 'bombe_roche' && target.formTop >= 0 && target.formTop < target.vh, JSON.stringify(target));
    await page.screenshot({ path: `${SHOTS}/bombs146-${tag}-shop-target.png` });
    v = await server();
    check(tag, 'grisée : rien acheté ni débité', owned(v, 'bombe_roche') === 0 && (await snap()).coins === before.coins);
    await page.evaluate(() => { if (typeof _toggleHeaderView === 'function' && isViewActive('shop')) _toggleHeaderView('shop'); else switchView('dig'); });
    await pause(400);

    // B9. Plusieurs bombes compatibles : la MOINS PUISSANTE est choisie automatiquement (type + quantité affichés)
    await page.evaluate(async () => {
      GameState.coinsCents = 1_000_000_000; renderStats(); Save.save(); await _syncToCloud();
      const cat = (await (await fetch('/api/bombs')).json()).items;
      for (const [id, q] of [['petard_terre', 1], ['bombe_roche', 1], ['charge_gemmes', 3]]) {
        const it = cat.find(i => i.item === id);
        await _buyBomb({ item: id, qty: q, unitCents: it.priceCents, requestId: 'e2eb' + id + Date.now() });
      }
    });
    await page.evaluate(() => DigBombs.load());
    await force('pierre');
    await pause(300);
    st = await state();
    check(tag, 'pierre : bombe de roche choisie (moins puissante), quantité de ce type (1)', st.item === 'bombe_roche' && st.n === '1' && !st.off && /roche/i.test(st.label), JSON.stringify(st));
    before = await snap();
    await press();
    await page.waitForFunction(s => Blocks.current && Blocks.current.seq > s, before.seq, { timeout: 10_000 });
    await release();
    await pause(800);
    v = await server();
    check(tag, 'seule la bombe de roche est débitée', owned(v, 'bombe_roche') === 0 && owned(v, 'charge_gemmes') === 3 && owned(v, 'petard_terre') === 1);
    await force('pierre');
    await pause(300);
    st = await state();
    check(tag, 'pierre sans roche : la charge à gemmes prend le relais (3)', st.item === 'charge_gemmes' && st.n === '3', JSON.stringify(st));

    // Incompatible : émeraude → charge à gemmes seulement ; refus serveur du pétard sans débit
    await page.evaluate(() => { Blocks.current = { ...Blocks.current, type: Blocks.byId('emeraude'), hp: 500, maxHp: 500 }; renderBlock(); });
    st = await state();
    check(tag, 'émeraude : charge à gemmes (3), pétard jamais proposé', st.item === 'charge_gemmes' && st.n === '3', JSON.stringify(st));
    const refuse = await page.evaluate(async () => { const c = Blocks.current; return _useBomb({ item: 'petard_terre', seq: c.seq, depth: c.depth, requestId: 'e2etest' + Date.now() }); });
    check(tag, 'émeraude + pétard : refus serveur « incompatible »', refuse.status === 409 && refuse.data.code === 'incompatible', JSON.stringify(refuse.data));
    v = await server();
    check(tag, 'refus : rien débité', owned(v, 'petard_terre') === 1);
    check(tag, 'Paramètres : plus de réglage de confirmation', await page.evaluate(() => { switchView('settings'); const x = !document.getElementById('opt-bomb-confirm'); switchView('dig'); return x; }));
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
