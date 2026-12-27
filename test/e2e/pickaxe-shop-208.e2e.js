/**
 * Parcours Chromium du rayon Pioche compact (#208), serveur de TEST seulement : 320×640, 390×844 (tactile), 1280×900.
 * Réglages de pioche simulés (`route`, barème de production) ; aucun compte réel.
 *   NODE_ENV=test RATE_LIMIT=off DB_FILE=test-208.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_SHOTS=$D NODE_PATH=/tmp/pw22/node_modules node test/e2e/pickaxe-shop-208.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const PWD = `${process.env.HOME}/.cache/ms-playwright`;
const exe = process.env.CHROME || fs.readdirSync(PWD).filter(d => /^chromium/.test(d)).sort().map(d => [`${PWD}/${d}/chrome-linux64/chrome`, `${PWD}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const PICK = { enabled: true, capacity: 5000, regenSeconds: 10, resumeThreshold: 0, capacityMult: [1, 1.5, 2.25, 3.25, 4.75, 7, 10, 15], capacityPrices: [5, 10, 20, 40, 80, 150, 300], speedMult: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3], speedPrices: [5, 10, 20, 40, 80, 150, 300], refillPacks: [10, 25, 50], refillCoinsPerCharge: 3 };
const pause = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (tag, name, ok, extra = '') => { if (!ok) bad++; if (!ok || process.env.VERBOSE) console.log(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${name} ${extra}`); };

(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  const run = async (w, h, lang) => {
    const tag = `${w}-${lang}`, mobile = w < 500;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    await ctx.route('**/api/pickaxe/config', r => r.fulfill({ json: PICK }));
    // Pictogrammes préparés (art/ui-icons) : importés au démarrage hors test, simulés ici
    const art = require('../../art/ui-icons/provenance.json').assets, ids = Object.keys(art).filter(i => i.startsWith('pioche_'));
    await ctx.route('**/api/ui-icons', r => r.fulfill({ json: { icons: Object.fromEntries(ids.map(i => [i, `/media/icons/${art[i].sha}.webp`])), rev: 'e2e' } }));
    await ctx.route('**/media/icons/*.webp', r => r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(`${__dirname}/../../art/ui-icons/${ids.map(i => art[i].file).find(f => r.request().url().includes(f.slice(-21)))}`) }));
    const u = `ps${w}${lang}${Date.now() % 1e6}`;
    await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${BASE}/`);
    await page.waitForSelector('#pick-charges:not([hidden])');
    await pause(700);
    const set = o => page.evaluate(st => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      for (const id of ['discovery-modal', 'whatsnew-panel', 'news-panel']) { const m = document.getElementById(id); if (m) m.hidden = true; }
      Object.assign(GameState.pickaxe, { charges: st.charges, at: Date.now(), depleted: st.charges < 1, capLevel: st.cap ?? 3, speedLevel: st.speed ?? 2 });
      GameState.depth = st.depth ?? 416; GameState.coinsCents = Math.round((st.coins ?? 16_044_222.37) * 100); GameState.gems = st.gems ?? 34;
      GameState.coinBoost = st.boost ? { multiplier: 2, expiresAt: Date.now() + 900_000 } : { multiplier: 1, expiresAt: 0 };
      renderStats(); renderCharges(); renderBoostBanner();
      if (isViewActive('shop')) renderShop();
    }, o);
    const state = () => page.evaluate(() => ({ c: GameState.coinsCents, g: GameState.gems, r: GameState.pickaxe.refilled || 0, n: GameState.pickaxe.charges, cap: GameState.pickaxe.capLevel }));
    const shot = async n => { await pause(150); await page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` }); };
    const measure = (n, visible) => page.evaluate(() => {
      const nav = document.getElementById('bottom-nav').getBoundingClientRect().top, box = document.getElementById('pick-now').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#shop-pickaxe button')].map(b => b.getBoundingClientRect());
      const cut = [...document.querySelectorAll('#shop-pickaxe b, #shop-pickaxe span, #shop-pickaxe p, #shop-pickaxe button')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.trim());
      const v = document.getElementById('view-shop');
      const tabs = document.getElementById('shop-tabs'), T = [...tabs.querySelectorAll('.shop-tab:not([hidden])')].map(b => b.getBoundingClientRect());
      if (T.length < 7 || tabs.scrollWidth > tabs.clientWidth || T.some(b => b.height < 44 || b.width < 36 || b.right > innerWidth)) cut.push(`onglets ${T.length} ${Math.round(T[0].width)}`);
      return { gap: Math.round(nav - box.bottom), small: btns.filter(b => b.height < 44 || b.width < 44).length, cut, sx: v.scrollWidth - v.clientWidth, top: v.scrollTop, over: v.scrollHeight - v.clientHeight };
    }).then(m => {
      check(tag, `${n} : cibles ≥ 44 px, rien de coupé ni en largeur`, !m.small && !m.cut.length && m.sx <= 0, JSON.stringify(m));
      if (visible) check(tag, `${n} : recharge entière au-dessus de la barre basse`, m.gap >= 0, JSON.stringify(m));
      if (process.env.VERBOSE) console.log(tag, n, JSON.stringify(m));
    });

    // Tous les rayons ouverts, comme en jeu (matériaux, runes, bombes)
    await page.evaluate(() => { for (const m of [DigMatShop, DigRunes, DigBombs]) { m.isOpen = () => true; m.access = async () => true; } });
    // Entrée directe depuis le minage (flèches), sans rien acheter
    await set({ charges: 14789, boost: true });
    const b0 = await state();
    await page.click('#btn-pick-refill');
    await page.waitForSelector('#pick-now');
    await measure('entrée directe, bonus actif', true); await shot('partielle-bonus');
    let s = await state();
    check(tag, 'ouvrir le rayon ne dépense rien', s.c === b0.c && s.r === b0.r && s.g === b0.g);
    await page.evaluate(() => { document.getElementById('view-shop').scrollTop = 1e5; });
    await pause(100);
    check(tag, 'bas du rayon au-dessus de la barre', await page.evaluate(() => document.querySelector('#shop-pickaxe').getBoundingClientRect().bottom <= document.getElementById('bottom-nav').getBoundingClientRect().top + 1));
    await shot('bas');
    await page.evaluate(() => _openShopTab('pickaxe'));
    await measure('retour direct après défilement', true);
    await set({ charges: 0.3, gems: 3, coins: 9000 }); await measure('émoussée, manque de tout', false); await shot('emoussee-manque');
    await set({ charges: 16250, cap: 7, speed: 7 }); await measure('niveau max', false);
    await set({ charges: 75000, cap: 7, speed: 7 }); await measure('pleine, niveau max', true); await shot('pleine-max');
    check(tag, 'réserve pleine : bouton indisponible', await page.isDisabled('#pick-now button'));

    if (lang === 'fr') {
      await set({ charges: 14789 });
      await page.click('[data-pick-help]'); check(tag, 'aide dépliée', await page.isVisible('#pick-help')); await shot('aide'); await page.click('[data-pick-help]');
      const before = await state();
      // Annulation
      await page.click('[data-pick-refill]'); await page.waitForSelector('#shop-confirm-modal:not([hidden])'); await shot('confirmation');
      await page.click('#btn-shop-confirm-back'); await pause(80); s = await state();
      check(tag, 'annuler ne débite rien', s.c === before.c && s.r === before.r);
      // Recharge naturelle pendant la confirmation (horloge de la réserve avancée de 800 s = 100 coups), puis achat unique
      await page.click('[data-pick-refill]'); await page.waitForSelector('#shop-confirm-modal:not([hidden])');
      await page.evaluate(() => { GameState.pickaxe.at -= 800_000; });
      await page.dblclick('#btn-shop-confirm-ok').catch(() => {}); await pause(200); s = await state();
      const add = s.r - before.r, unit = 3 * (1 + 415 * 0.05);
      check(tag, 'débit = coups réellement ajoutés', add > 1300 && add < 1400 && before.c - s.c === Math.ceil(add * unit) * 100, JSON.stringify([add, before.c - s.c]));
      check(tag, 'réserve pleine après achat', Math.round(s.n) === 16250);
      // Prix monté pendant la confirmation : seconde fenêtre, refus sans débit
      await set({ charges: 14789 }); const b2 = await state();
      await page.click('[data-pick-refill]'); await page.waitForSelector('#shop-confirm-modal:not([hidden])');
      await page.evaluate(() => { GameState.depth += 5; }); await page.click('#btn-shop-confirm-ok'); await pause(150);
      check(tag, 'prix monté : nouvelle confirmation, rien débité', await page.isVisible('#shop-confirm-modal') && (await state()).c === b2.c);
      await page.keyboard.press('Escape');
      // Mise à jour sur place : texte recalculé, bouton conservé
      await pause(100); await page.evaluate(() => { window.__b = document.querySelector('[data-pick-refill]'); GameState.pickaxe.charges += 50; });
      const t0 = await page.textContent('[data-pick-add]'); await pause(1300);
      check(tag, 'quantité suivie sans remplacer le bouton', await page.textContent('[data-pick-add]') !== t0 && await page.evaluate(() => window.__b.isConnected));
      // Amélioration en gemmes : confirmation existante
      await page.click('[data-pick-tree="speed"]'); await page.waitForSelector('#shop-confirm-modal:not([hidden])'); await page.click('#btn-shop-confirm-back');
      // Retour → minage
      await page.goBack(); await pause(300);
      check(tag, 'Retour : écran de minage', await page.evaluate(() => isViewActive('dig')));
    }
    check(tag, 'aucune erreur JavaScript', !errors.length, errors.join(' | '));
    await ctx.close();
  };
  const only = process.env.ONLY && process.env.ONLY.split(',');
  for (const [w, h, langs] of [[320, 640, ['fr', 'en', 'nl', 'es', 'it']], [390, 844, ['fr', 'nl']], [1280, 900, ['fr']]])
    for (const l of langs) if (!only || only.includes(`${w}-${l}`)) await run(w, h, l);
  await browser.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est vert');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
