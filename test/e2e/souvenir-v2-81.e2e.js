/**
 * Essai navigateur #81 — demandes du propriétaire du 05/12/2026 (v2 et affichage des décimales).
 * Compte de test possédant TOUS les souvenirs publics (copie de la base de production) :
 *  (1) bonus reçus : pioche économe (`charge_save_pct`) présente, plafond 3 % ;
 *  (2) minage : dégâts affichés avec leurs décimales et ✨ dans l'en-tête, étiquette « -x,02 » ;
 *      coups gratuits comptés (pickaxe.saved), charges consommées en moins ;
 *  (3) pièces : étiquette ✨ unique (réserve / crédit), report GameState.microCarry conservé après F5 ;
 *  (4) Collection → Événements : « Pioche économe » dans le récapitulatif, ligne brut/plafonné, fiche d'un
 *      rare avec son second effet ; 320/390/1280 sans défilement horizontal ; 0 erreur JS.
 * Hors `npm test`. Prérequis : serveur sur une COPIE de la base de production, compte USER/PASS.
 *
 *   PW=/chemin/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 USER=… PASS=… \
 *   OUT=/tmp/dossier node test/e2e/souvenir-v2-81.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const { BASE, USER, PASS } = process.env;
const OUT = process.env.OUT || '/tmp';
const log = (...a) => console.log('✓', ...a);

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  let first = true;
  for (const [w, h] of [[1280, 900], [390, 844], [320, 568]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    // Connexion par l'API (même cookie de session que le jeu)
    await page.goto(BASE);
    const login = await page.evaluate(async ([u, p]) => (await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, password: p }) })).status, [USER, PASS]);
    assert.strictEqual(login, 200);
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForFunction(() => typeof GameState !== 'undefined' && GameState.eventBonuses.length > 0 && Blocks.current && PickaxeCharges.isActive(), null, { timeout: 30000 });
    for (const sel of ['#tuto-skip', '.tuto-skip', '[data-tuto="skip"]']) { const l = page.locator(sel); if (await l.isVisible().catch(() => false)) await l.click(); }
    const st = await page.evaluate(() => ({ kinds: [...new Set(GameState.eventBonuses.map(x => x.kind))].sort(), caps: { ...GameState.eventBonusCaps },
      hud: document.getElementById('stat-damage').textContent, base: GameState.damage }));
    assert.deepStrictEqual(st.kinds, ['charge_save_pct', 'coins_pct', 'damage_flat']);
    assert.strictEqual(st.caps.chargeSavePct, 3);
    assert.match(st.hud, /^\d+,02✨$/, `en-tête : ${st.hud}`);
    log(w, `bonus reçus ${st.kinds.join(', ')}, en-tête dégâts « ${st.hud} » (base ${st.base})`);

    if (first) {
      first = false;
      // (2) minage réel : 100 coups espacés (cadence humaine)
      const before = await page.evaluate(() => ({ charges: GameState.pickaxe.charges, saved: GameState.pickaxe.saved || 0, full: GameState.pickaxe.fullHits || 0, carryPick: GameState.pickaxe.saveCarry || 0,
        coins: GameState.coins, carry: GameState.microCarry.coins }));
      const floats = new Set();
      await page.exposeFunction('_seen', t => floats.add(t));
      await page.evaluate(() => new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('float-text')) window._seen(`${n.className}|${n.textContent}`); })
        .observe(document.body, { childList: true }));
      const box = await page.locator('#block').boundingBox();
      // positions et rythme variés (un clic humain, pas un autoclicker : #91 ne doit pas se déclencher)
      for (let i = 0; i < 100; i++) {
        await page.mouse.click(box.x + box.width * (0.25 + 0.5 * Math.random()), box.y + box.height * (0.25 + 0.5 * Math.random()));
        await page.waitForTimeout(140 + Math.round(Math.random() * 120));
        if (await page.evaluate(() => typeof blockAnimating !== 'undefined' && blockAnimating)) await page.waitForTimeout(450);
        if (await page.evaluate(() => !document.getElementById('chest-modal').hidden)) { await page.click('#chest-modal button'); await page.waitForTimeout(400); }
      }
      await page.waitForTimeout(800);
      const after = await page.evaluate(() => ({ charges: GameState.pickaxe.charges, saved: GameState.pickaxe.saved || 0, full: GameState.pickaxe.fullHits || 0,
        coins: GameState.coins, carry: GameState.microCarry.coins }));
      const hits = after.full - before.full, saved = after.saved - before.saved;
      console.log('diag', JSON.stringify(await page.evaluate(() => ({ manual: GameState.seasonStats.manualClicks, thr: GameState.seasonStats.throttledHits,
        disc: typeof discoveryOpen === 'function' && discoveryOpen(), gate: typeof AntibotGate !== 'undefined' && AntibotGate.blocksManual(), dlg: [...document.querySelectorAll('dialog[open]')].map(d => d.id) }))));
      await page.screenshot({ path: `${OUT}/v2-after-mining-${w}.png` });
      assert.ok(hits >= 70, `coups à pleine puissance : ${hits}`);
      assert.strictEqual(saved, Math.floor(((before.carryPick || 0) * 100 + hits * 3) / 100 + 1e-9), `coups gratuits : ${saved} sur ${hits} (3 %, déterministe)`);
      const list = [...floats];
      const dmg = list.filter(t => /^float-text dmg\|/.test(t));
      assert.ok(dmg.some(t => /,02$/.test(t)), `étiquette de dégâts décimale : ${dmg.slice(0, 3)}`);
      const sv = list.filter(t => /coin coin-souvenir/.test(t));
      assert.ok(list.some(t => /charge-saved\|✨ charge économisée/.test(t)), 'étiquette du coup gratuit');
      assert.ok(sv.length > 0, 'étiquette ✨ des pièces des souvenirs');
      assert.ok(sv.every(t => /\|✨ \+/.test(t)), sv.slice(0, 3).join(' / '));
      assert.ok(!sv.some(t => /\+0,00|\+0 /.test(t)), 'jamais « +0,00 »');
      log(w, `${hits} coups, ${saved} gratuits ; étiquettes : ${dmg[0]} · ${sv.slice(0, 3).join(' · ')}`);
      // (3) report conservé après F5
      await page.evaluate(() => Save.save());
      await page.waitForTimeout(2500);
      const carry = after.carry;
      await page.reload();
      await page.waitForFunction(() => typeof GameState !== 'undefined' && GameState.eventBonuses.length > 0 && Blocks.current, null, { timeout: 30000 });
      const again = await page.evaluate(() => ({ carry: GameState.microCarry.coins, saved: GameState.pickaxe.saved, carryPick: GameState.pickaxe.saveCarry }));
      assert.ok(Math.abs(again.carry - carry) < 1e-9, `réserve après F5 : ${again.carry} contre ${carry}`);
      assert.strictEqual(again.saved, after.saved);
      log(w, `F5 : réserve de pièces ${carry.toFixed(4)} et ${again.saved} coups gratuits conservés`);
    }

    // (4) Collection → Événements
    await page.click('.nav-btn[data-view="collection"]');
    await page.waitForSelector('#souvenir-bonus', { timeout: 20000 });
    const sum = await page.textContent('#souvenir-bonus');
    assert.match(sum, /Pioche économe : 3 % des coups à pleine puissance sans consommer de charge\./);
    assert.match(sum, /Dégâts : \+[\d,]+ au total, plafonnés à \+0,02/);
    assert.match(sum, /Pioche économe : [\d,]+ % au total, plafonnée à 3 %/);
    assert.match(sum, /3 % de coups sans charge/);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(ov <= 0, `défilement horizontal ${ov}`);
    await page.locator('#souvenir-bonus').screenshot({ path: `${OUT}/v2-summary-${w}.png` });
    // fiche d'un rare possédé : second effet décrit
    const card = page.locator('#events-panel .find-card.found.find-rarity-rare').first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.waitForFunction(() => /Pioche économe/.test(document.body.innerText), null, { timeout: 10000 });
    const sheet = await page.evaluate(() => document.getElementById('find-modal').innerText);
    assert.match(sheet, /Pioche économe : 0,5 % des coups à pleine puissance sans consommer de charge/);
    await page.screenshot({ path: `${OUT}/v2-sheet-${w}.png` });
    log(w, 'récapitulatif (brut/plafonné, pioche économe) et fiche d\'un rare OK, sans défilement horizontal');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  }
  await b.close();
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
