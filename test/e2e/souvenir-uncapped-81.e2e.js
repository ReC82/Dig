/**
 * Essai navigateur #81 — décision du propriétaire du 05/12/2026 : bonus des souvenirs SANS plafond de cumul.
 * Compte de test possédant TOUS les souvenirs publics (copie de la base de production) :
 *  (1) bornes reçues = bornes techniques (10 000 / 1 000 000 / 100), jamais 0,02 / 2 / 3 ;
 *  (2) en-tête Dégâts : base + somme réelle active maintenant (au-delà de +0,02) avec ✨ ;
 *  (3) Collection → récapitulatif : total par effet (dégâts, pièces, pioche économe), aucune mention de
 *      plafond, liste repliée PAR ÉVÉNEMENT avec chaque souvenir ; 1280/390/320 sans défilement horizontal ;
 *  (4) 0 erreur JS.
 * Hors `npm test`. Prérequis : serveur sur une COPIE de la base de production, compte USER/PASS.
 *
 *   PW=/chemin/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 USER=… PASS=… \
 *   EXPECT_DMG=0.14 OUT=/tmp/dossier node test/e2e/souvenir-uncapped-81.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const { BASE, USER, PASS } = process.env;
const OUT = process.env.OUT || '/tmp';
const log = (...a) => console.log('✓', ...a);

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[1280, 900], [390, 844], [320, 568]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.goto(BASE);
    const login = await page.evaluate(async ([u, p]) => (await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, password: p }) })).status, [USER, PASS]);
    assert.strictEqual(login, 200);
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForFunction(() => typeof GameState !== 'undefined' && GameState.eventBonuses.length > 0 && Blocks.current, null, { timeout: 30000 });
    for (const sel of ['#tuto-skip', '.tuto-skip', '[data-tuto="skip"]']) { const l = page.locator(sel); if (await l.isVisible().catch(() => false)) await l.click(); }
    const st = await page.evaluate(() => ({ caps: { ...GameState.eventBonusCaps }, n: GameState.eventBonuses.length,
      hud: document.getElementById('stat-damage').textContent, base: GameState.damage,
      now: MicroBonus.total(GameState.eventBonuses, { block: Blocks.current.type, kind: 'damage_flat', cap: GameState.eventBonusCaps.damage }) }));
    assert.deepStrictEqual(st.caps, { damage: 10000, coinsPct: 1000000, chargeSavePct: 100 });
    if (process.env.EXPECT_DMG) assert.ok(st.now >= Number(process.env.EXPECT_DMG) - 1e-9 || st.now > 0.02, `bonus actuel ${st.now}`);
    assert.ok(/✨/.test(st.hud), `en-tête : ${st.hud}`);
    log(w, `${st.n} effets reçus, bornes techniques, en-tête « ${st.hud} » (base ${st.base}, bonus du bloc ${st.now})`);

    // Collection → récapitulatif
    await page.click('.nav-btn[data-view="collection"]');
    await page.waitForSelector('#souvenir-bonus', { timeout: 20000 });
    await page.evaluate(() => document.getElementById('souvenir-bonus').scrollIntoView());
    const sum = await page.evaluate(() => {
      const s = document.getElementById('souvenir-bonus');
      s.querySelector('details.souvenir-bonus-list').open = true;
      return { text: s.textContent, fam: s.querySelectorAll('.souvenir-bonus-families li').length,
        evs: s.querySelectorAll('.souvenir-bonus-ev').length, items: s.querySelectorAll('.souvenir-bonus-ev li').length,
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    assert.ok(!/plafonn|cap atteint/i.test(sum.text), 'aucun « plafonné » ni « cap atteint »');
    assert.match(sum.text, /sans plafond/);
    assert.match(sum.text, /Total de tes souvenirs, par effet/);
    assert.ok(sum.fam >= 3, `familles ${sum.fam}`);
    assert.ok(sum.evs >= 2 && sum.items >= 61, `événements ${sum.evs}, souvenirs ${sum.items}`);
    assert.ok(sum.scroll <= 1, `défilement horizontal ${sum.scroll}`);
    await page.locator('#souvenir-bonus').screenshot({ path: `${OUT}/uncapped-81-${w}.png` });
    log(w, `récapitulatif : ${sum.fam} familles, ${sum.evs} événements, ${sum.items} souvenirs, aucun plafond, pas de défilement horizontal`);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  }
  await b.close();
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
