/**
 * Parcours Chromium de l'écran Dig compact (#195), serveur de TEST seulement : 320×640, 390×844 (tactile), 1280×900.
 *  - mesures : aucun débordement, boutons ≥ 44 px, textes des barres entiers, raccourcis hors du bloc ;
 *  - ouvrir une potion, la recharge, le bonus ×2 ou les bonus du bloc ne mine, ne dépense et ne lance rien ;
 *  - captures FR partout, EN/NL/ES en 320 et 390 ; états Rage (17 %, pleine, active), pioche émoussée/pleine, ×2 en attente,
 *    grosses valeurs.
 * Rage et pioche à charges : réponses serveur simulées (`route`), seul l'affichage est contrôlé ici.
 *
 *   NODE_ENV=test RATE_LIMIT=off DB_FILE=test-195.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_SHOTS=$D NODE_PATH=/tmp/pw22/node_modules node test/e2e/mine-compact-195.e2e.js
 *   BEFORE=1 : captures et hauteurs seulement (ancienne version). ICONS=<json {id:fichier.webp}> : vrais pictogrammes.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const BEFORE = !!process.env.BEFORE;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const PRE = BEFORE ? 'avant' : 'apres';
const PWD = `${process.env.HOME}/.cache/ms-playwright`;
const exe = process.env.CHROME || fs.readdirSync(PWD).filter(d => /^chromium/.test(d)).sort().map(d => [`${PWD}/${d}/chrome-linux64/chrome`, `${PWD}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const ICONS = process.env.ICONS ? JSON.parse(fs.readFileSync(process.env.ICONS, 'utf8')) : {};
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra !== '' ? ` — ${extra}` : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

const POTIONS = [1, 2, 3].map(i => ({ item: `rage_${i}`, secs: 30 * i, owned: i === 1 ? 3 : 0, names: { fr: `Rage ${'I'.repeat(i)}` } }));
const rageState = o => ({ gauge: 0, threshold: 1000, holdMs: 3000, naturalSecs: 30, milestones: [], active: null, potions: [], potionsTest: true, keptPotions: 0, serverNow: Date.now(), ...o });
const PICK = { enabled: true, capacity: 16250, regenSeconds: 8, capacityMult: [1], speedMult: [1], capacityPrices: [], speedPrices: [], refillPacks: [10, 25, 50], refillCoinsPerCharge: 1, resumeThreshold: 0 };

const ADMIN = process.env.DIG_E2E_ADMIN;
const admin = (path, body) => fetch(`${BASE}${path}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: JSON.stringify(body) }).then(async r => { if (!r.ok) console.log(path, r.status, await r.text()); });

(async () => {
  // Raccourcis voisins visibles comme en jeu : bombe, rune, duel
  if (ADMIN) {
    for (const k of ['inventory', 'bombs', 'runes']) await admin(`/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'e2e #195' });
    await admin('/api/admin/pvp/settings', { mode: 'on', go: 'GO', note: 'e2e #195' });
  }
  const browser = await chromium.launch({ executablePath: exe });
  const run = async (w, h, lang, full) => {
    const tag = `${w}-${lang}`;
    const mobile = w < 500;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    let rage = rageState({ gauge: 170 });
    await ctx.route('**/api/rage', r => r.fulfill({ json: { ...rage, serverNow: Date.now() } }));
    await ctx.route('**/api/pickaxe/config', r => r.fulfill({ json: PICK }));
    await ctx.route('**/api/pvp', r => r.continue());
    const urls = Object.fromEntries(Object.keys(ICONS).map((id, i) => [id, `/media/icons/${String(i).padStart(16, '0')}.webp`]));
    await ctx.route('**/api/ui-icons', r => r.fulfill({ json: { icons: urls, rev: 'e2e' } }));
    await ctx.route('**/media/icons/0000*.webp', r => r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(Object.values(ICONS)[Number(new URL(r.request().url()).pathname.match(/(\d+)\.webp/)[1])]) }));
    const u = `mc${w}${lang}${Date.now() % 1e6}`;
    const reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } });
    check(tag, 'inscription', reg.ok(), reg.status());
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${BASE}/`);
    await page.waitForSelector('#block-name:not(:empty)');
    await page.waitForSelector('#rage-bar:not([hidden])');
    await page.waitForSelector('#pick-charges:not([hidden])');
    await pause(900);
    if (ADMIN) { await page.waitForSelector('#btn-pvp:not([hidden])'); await page.waitForSelector('#pvp-intro:not([hidden])', { timeout: 6000 }).then(() => page.click('#pvp-intro .pvp-btn-outline')).catch(() => {}); }
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); for (const id of ['discovery-modal', 'whatsnew-panel', 'news-panel']) { const m = document.getElementById(id); if (m) m.hidden = true; } });
    const set = o => page.evaluate(async st => {
      const big = st.big;
      Object.assign(GameState.pickaxe, { charges: st.charges, at: Date.now(), depleted: !!st.blunt });
      GameState.pickaxeLevel = big ? 2500 : 15; Relics.applyBonuses();
      if (st.boost) GameState.coinBoost = { multiplier: 2, expiresAt: Date.now() + 90_000 };
      GameState.monetization.adLastWatched = st.ad ? Date.now() - st.ad : 0;
      const type = Blocks.byId(st.type || 'minerai_or') || Blocks.byId('pierre');
      Blocks.current = { ...Blocks.current, type, hp: big ? 1128000 : 1128, maxHp: big ? 1660000 : 1660, reward: big ? 9_400_000 : 4990, festiveId: undefined, nature: undefined, runeId: undefined };
      if (st.pct != null) Blocks.current.hp = Blocks.current.maxHp * st.pct;
      await DigRage.load();
      renderBlock(); if (big) document.getElementById('block-name').textContent = 'Minerai d\'argent natif cristallisé'; renderStats(); renderCharges(); updateAdButtonState();
    }, o);
    const shot = async n => { await pause(260); await page.screenshot({ path: `${SHOTS}/${PRE}-${tag}-${n}.png` }); };
    const height = () => page.evaluate(() => { const b = document.getElementById('block').getBoundingClientRect(), z = document.getElementById('btn-bonus-boost').getBoundingClientRect(); return Math.round(z.bottom - b.bottom); });
    const measure = async n => {
      const r = await page.evaluate(() => {
        const vis = e => e && !e.hidden && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
        const small = [...document.querySelectorAll('#block-container button')].filter(vis).map(e => { const b = e.getBoundingClientRect(); return [e.id || e.className, Math.round(b.width), Math.round(b.height)]; }).filter(x => x[1] < 44 || x[2] < 44);
        const cut = ['#hp-text', '#pick-charges-text', '.rage-label', '.blk-v', '#block-name', '.mine-btn-l'].flatMap(s => [...document.querySelectorAll(`#block-container ${s}`)].filter(vis).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => `${s}:${e.textContent}`));
        // Texte centré dans un cadre rogné : comparé au cadre, pas à lui-même
        for (const [s, p] of [['#hp-text', '#hp-bar-wrap'], ['#pick-charges-text', '.pick-charges-bar'], ['.rage-label', '.rage-gauge'], ['.blk-v', '.blk-line'], ['.blk-k', '.blk-line']]) for (const e of document.querySelectorAll(`#block-container ${s}`)) {
          if (!vis(e)) continue;
          const g = document.createRange(); g.selectNodeContents(e);
          const a = g.getBoundingClientRect(), b = e.closest(p).getBoundingClientRect();
          if (a.left < b.left - 0.5 || a.right > b.right + 0.5) cut.push(`${s} hors cadre:${e.textContent}`);
        }
        const B = document.getElementById('block').getBoundingClientRect();
        const box = document.getElementById('block-container').getBoundingClientRect();
        const all = [...document.querySelectorAll('#block-container button, #hp-bar-wrap, .rage-gauge, .pick-charges-bar')].filter(vis);
        const over = all.filter(e => { const b = e.getBoundingClientRect(); return b.left < B.right - 1 && b.right > B.left + 1 && b.top < B.bottom - 1 && b.bottom > B.top + 1; }).map(e => e.id || e.className);
        const out = all.filter(e => { const b = e.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1; }).map(e => e.id || e.className);
        const hits = [];
        const btns = [...document.querySelectorAll('#block-container button')].filter(vis);
        for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) { const a = btns[i].getBoundingClientRect(), b = btns[j].getBoundingClientRect(); if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) hits.push(`${btns[i].id || btns[i].className}/${btns[j].id || btns[j].className}`); }
        return { small, cut, over, out, hits, sx: document.documentElement.scrollWidth - innerWidth, box: Math.round(box.width) };
      });
      check(tag, `${n} : boutons ≥ 44 px`, !r.small.length, JSON.stringify(r.small));
      check(tag, `${n} : aucun texte coupé`, !r.cut.length, r.cut.join(' | '));
      check(tag, `${n} : rien sur le bloc, rien hors écran, aucun chevauchement`, !r.over.length && !r.out.length && !r.hits.length && r.sx <= 0, [...r.over, ...r.out, ...r.hits, r.sx].join(' '));
    };
    const states = [
      ['base', { charges: 13347 }, { gauge: 170 }],
      ['rage-pleine', { charges: 16250 }, { gauge: 1000, potions: POTIONS, potionsTest: false }],
      ...(full ? [
        ['rage-active', { charges: 900, boost: true, pct: 0.2 }, { gauge: 0, potions: POTIONS, potionsTest: false, act: true }],
        ['x2-attente', { charges: 8000, ad: 65_000, boost: true, pct: 0.5 }, { gauge: 480 }],
      ] : []),
      ['emoussee', { charges: 0.4, blunt: true, ad: 65_000 }, { gauge: 930 }],
      ['grandes-valeurs', { charges: 16250.5, big: true, pct: 0.68 }, { gauge: 990, potions: POTIONS, potionsTest: false }],
      ['coffre', { charges: 13347, type: 'coffre_fer' }, { gauge: 0 }],
    ];
    const hs = [];
    for (const [n, st, rg] of states) {
      const { act, ...rest } = rg;
      rage = rageState({ ...rest, active: act ? { source: 'gauge', ranked: true, startedMs: Date.now() - 7000, endsMs: Date.now() + 23_000 } : null });
      await set(st); await shot(n);
      hs.push(`${n}=${await height()}`);
      if (!BEFORE) await measure(n);
    }
    check(tag, 'hauteur sous le bloc (px)', true, hs.join(' '));
    if (!BEFORE) {
      rage = rageState({ gauge: 170, potions: POTIONS, potionsTest: false });
      await set({ charges: 13347 });
      const posts = [];
      page.on('request', q => { if (q.method() === 'POST' && /rage|pickaxe|bombs|runes/.test(q.url())) posts.push(q.url()); });
      const snap = () => page.evaluate(() => JSON.stringify([Blocks.current.seq, Blocks.current.hp, GameState.depth, GameState.coinsCents, GameState.pickaxe.charges >= 13346, GameState.monetization.adLastWatched, GameState.coinBoost.expiresAt]));
      const tap = async s => { if (mobile) await page.tap(s); else await page.click(s); await pause(150); };
      const before = await snap();
      await tap('.rage-gauge-btn');
      check(tag, 'toucher la barre de Rage ouvre l\'explication', await page.isVisible('.rage-help'));
      await shot('info-rage');
      await tap('.rage-pbtn');
      check(tag, 'potion : menu ouvert, rien consommé', await page.isVisible('.rage-pick .rage-drink') && !posts.length, posts.join(' '));
      await shot('menu-potions');
      await page.keyboard.press('Escape'); await pause(100);
      check(tag, 'Échap ferme le menu', !(await page.isVisible('.rage-pop')));
      await tap('#btn-block-bonus');
      check(tag, 'Bonus : fiche à onglets, Pioche d\'abord', await page.getAttribute('#hud-tab-dmg', 'aria-selected') === 'true');
      const shown = await page.evaluate(() => [HudSheets.blockModel().damage.total, HudSheets.blockModel().coins.example.creditedCents, HudSheets.pickaxeModel().total]);
      check(tag, 'dégâts affichés = calcul du bloc', shown[0] === shown[2], shown.join(' '));
      await page.click('#btn-hud-modal-x'); await pause(100);
      await tap('#block-reward [data-blk="coins"]');
      check(tag, 'Récompense : onglet Pièces', await page.getAttribute('#hud-tab-coins', 'aria-selected') === 'true');
      await page.click('#btn-hud-modal-x'); await pause(100);
      await tap('#btn-bonus-boost');
      check(tag, '×2 : explication d\'abord, aucune vidéo lancée', await page.isVisible('#bonus-pop') && !(await page.isVisible('#bonus-modal')));
      await shot('x2-explication');
      await page.goBack(); await pause(250);
      check(tag, 'Retour ferme l\'explication, reste dans le jeu', !(await page.isVisible('#bonus-pop')) && await page.isVisible('#block'));
      await tap('#btn-bonus-boost');
      await page.click('#btn-bonus-watch'); await pause(150);
      check(tag, '« Regarder » lance la pub simulée', await page.isVisible('#bonus-modal'));
      await page.click('#btn-skip-bonus'); await pause(150);
      await tap('#btn-pick-refill');
      check(tag, 'recharge : ouvre la Boutique, sans achat', await page.isVisible('#view-shop'));
      await page.click('.nav-btn[data-view="dig"]'); await pause(150);
      check(tag, 'aucun coup, aucune dépense, même bloc', await snap() === before && !posts.length, `${before} ${await snap()}`);
      const hp0 = await page.evaluate(() => Blocks.current.hp);
      await tap('#block');
      check(tag, 'le bloc se mine toujours', await page.evaluate(() => Blocks.current.hp) < hp0);
    }
    check(tag, 'aucune erreur de page', !errors.length, errors.join(' | '));
    await ctx.close();
  };
  const jobs = [[320, 640, 'fr', true], [390, 844, 'fr', true], [1280, 900, 'fr', true]];
  if (!BEFORE) for (const l of ['en', 'nl', 'es']) jobs.push([320, 640, l, false], [390, 844, l, false]);
  for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(j => run(...j)));   // trois à la fois
  await browser.close();
  console.log((process.env.QUIET ? results.filter(r => /FAIL|hauteur/.test(r)) : results).join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exit(1);
})().catch(e => { console.log(results.join('\n')); console.error(String(e.message).slice(0, 600)); process.exit(1); });
