/**
 * Parcours Chromium réels du ticket #108 (PC 1280×900, smartphone 390×844 et 320×640), serveur de TEST seulement :
 *  A. Barre du haut : 5 compteurs, pioche « Nv.X · Y » sur une seule zone, aucun débordement, zones ≥ 44 px.
 *  B. Fiche Pioche : ouverture au toucher, total = dégâts réels du coup (moteur), fermeture ✕ / Échap /
 *     clic extérieur / bouton Retour ; plus rien n'intercepte les coups une fois fermée.
 *  C. Fiche Pièces : multiplicateurs + exemple du bloc actuel = récompense affichée sous le bloc.
 *  D. Une seule fiche à la fois ; fiches Gemmes / Profondeur / Fragments ; liens vers les onglets.
 *
 *   DB_FILE=test-108.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 NODE_PATH=<playwright-core> node test/e2e/hud-sheets-108.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob'], [320, 640, 'mob320']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    const tap = sel => (mobile ? page.tap(sel) : page.click(sel));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(400);

    // État de test : pioche niv. 4, relique +2, un souvenir +0,05 (dans cette page seulement)
    await page.evaluate(() => {
      GameState.pickaxeLevel = 4; GameState.relics = { eye_of_miner: 1 }; GameState.upgrades.bag = 2;
      Relics.applyBonuses();
      GameState.setEventBonuses([{ kind: 'damage_flat', value: 0.05, target: { type: 'all' }, schedule: {}, source: { eventId: 'test_ev', itemId: 'test_it' } },
        { kind: 'coins_pct', value: 0.5, target: { type: 'all' }, schedule: {}, source: { trophy: 'test' } }], null);
      renderStats(); renderBlock();
    });

    // A. Barre du haut
    const bar = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('#stats .stat')];
      return {
        n: tiles.length,
        pick: document.querySelector('[data-hud="pickaxe"]').innerText.replace(/\s+/g, ' ').trim(),
        oneLine: innerWidth <= 360 || document.querySelector('.stat-pick-val').getBoundingClientRect().height < 26,
        overflow: tiles.filter(t => t.scrollWidth > t.clientWidth + 1).map(t => t.dataset.hud),
        small: tiles.filter(t => t.getBoundingClientRect().height < 44).map(t => t.dataset.hud),
        statsH: Math.round(document.getElementById('stats').getBoundingClientRect().height),
      };
    });
    check(tag, 'A 5 compteurs', bar.n === 5, JSON.stringify(bar));
    check(tag, 'A pioche « Nv.4 · 6,05✨ » réunis sur une ligne', /Nv\.4/.test(bar.pick) && /6(,05)?✨/.test(bar.pick) && bar.oneLine, bar.pick);
    check(tag, 'A aucun débordement', bar.overflow.length === 0, bar.overflow.join(','));
    check(tag, 'A zones tactiles ≥ 44 px', bar.small.length === 0, bar.small.join(','));
    await page.screenshot({ path: `${SHOTS}/hud108-${tag}-bar.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, 220) } });

    // B. Fiche Pioche
    await tap('[data-hud="pickaxe"]');
    await page.waitForSelector('#hud-modal:not([hidden])');
    const pk = await page.evaluate(() => ({
      text: document.getElementById('hud-modal-body').innerText,
      total: document.querySelector('#hud-modal .hud-row-total .hud-dmg')?.textContent,
      engine: MicroBonus.clickDamage(GameState.damage, GameState.eventBonuses, { block: Blocks.current.type, cap: GameState.eventBonusCaps.damage }),
      expanded: document.querySelector('[data-hud="pickaxe"]').getAttribute('aria-expanded'),
      focus: document.activeElement?.id,
      fits: (() => { const r = document.getElementById('hud-modal-inner').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; })(),
    }));
    check(tag, 'B total = moteur (6,05)', pk.total === '6,05' && pk.engine === 6.05, `${pk.total} / ${pk.engine}`);
    check(tag, 'B niveau, reliques, souvenirs listés', /Nv\.4/.test(pk.text) && /Œil du mineur/.test(pk.text) && /Souvenirs actifs ici : 1/.test(pk.text), pk.text.slice(0, 300));
    check(tag, 'B aria-expanded + focus sur Fermer + tient dans l\'écran', pk.expanded === 'true' && pk.focus === 'btn-hud-modal-close' && pk.fits, JSON.stringify(pk).slice(0, 120));
    await page.screenshot({ path: `${SHOTS}/hud108-${tag}-pioche.png` });
    await page.keyboard.press('Escape');
    check(tag, 'B Échap ferme', await page.evaluate(() => document.getElementById('hud-modal').hidden));
    check(tag, 'B focus rendu au compteur', await page.evaluate(() => document.activeElement?.dataset?.hud === 'pickaxe'));
    // Clic extérieur
    await tap('[data-hud="pickaxe"]');
    await page.mouse.click(5, h - 5);
    check(tag, 'B clic extérieur ferme', await page.evaluate(() => document.getElementById('hud-modal').hidden));
    // Bouton Retour (historique)
    await tap('[data-hud="pickaxe"]');
    await page.goBack().catch(() => {});
    await pause(300);
    check(tag, 'B Retour ferme sans quitter le jeu', await page.evaluate(() => document.getElementById('hud-modal').hidden && !!document.getElementById('block')), page.url());
    // ✕ puis coup sur le bloc : le coup passe
    await tap('[data-hud="pickaxe"]');
    await tap('#btn-hud-modal-close');
    const clicks0 = await page.evaluate(() => GameState.seasonStats.manualClicks);
    await tap('#block');
    await pause(150);
    const clicks1 = await page.evaluate(() => GameState.seasonStats.manualClicks);
    check(tag, 'B fermée : le bloc reçoit le coup', clicks1 === clicks0 + 1, `${clicks0}→${clicks1}`);

    // C. Fiche Pièces
    await page.evaluate(() => { GameState.coins = 1234; renderStats(); });
    await tap('[data-hud="coins"]');
    const co = await page.evaluate(() => {
      const r = Upgrades.getRewardBreakdown(Blocks.current.reward, GameState.getCoinBoostMultiplier());
      return { text: document.getElementById('hud-modal-body').innerText, under: r.total, chest: Blocks.current.type.isChest };
    });
    check(tag, 'C solde + sac + total', /1\s?234/.test(co.text) && /Sac \(niv\. 2\)/.test(co.text) && /Multiplicateur total/.test(co.text), co.text.slice(0, 200));
    check(tag, 'C exemple = récompense sous le bloc', co.chest || new RegExp(`→ ${co.under}\\b`).test(co.text), `sous le bloc ${co.under}`);
    check(tag, 'C trophée % + réserve', /Trophées actifs ici : 1/.test(co.text) && /Réserve en attente/.test(co.text));
    await page.screenshot({ path: `${SHOTS}/hud108-${tag}-pieces.png` });

    // D. Une seule fiche à la fois + autres fiches + liens
    await page.evaluate(() => HudSheets.open('gems', document.querySelector('[data-hud="gems"]')));
    const one = await page.evaluate(() => ({ n: [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(d => !d.hidden && d.getClientRects().length).length,
      title: document.getElementById('hud-modal-title').textContent, coinsExp: document.querySelector('[data-hud="coins"]').getAttribute('aria-expanded') }));
    check(tag, 'D une seule fiche ouverte', one.n === 1 && /gemmes/.test(one.title) && one.coinsExp === 'false', JSON.stringify(one));
    for (const k of ['depth', 'frags']) {
      await page.evaluate(k => HudSheets.open(k), k);
      check(tag, `D fiche ${k}`, (await page.evaluate(() => document.getElementById('hud-modal-body').innerText.length)) > 60);
    }
    await tap('[data-hud-go="relics"]');
    await pause(500);
    check(tag, 'D « Voir les reliques » → Collection', await page.evaluate(() => isViewActive('collection') && document.getElementById('hud-modal').hidden));
    await page.click('.nav-btn[data-view="dig"]');
    check(tag, 'D aucune erreur JS', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
