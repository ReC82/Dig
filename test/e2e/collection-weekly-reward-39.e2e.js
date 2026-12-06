/**
 * ⚠ Mise en page d'avant le 06/12 : titres, ligne « un seul exemplaire » et pastilles libellées ont été compactés
 * (retour du propriétaire du 06/12). Essai à jour : test/e2e/collection-compact-39.e2e.js.
 * Essai navigateur #39 (décisions du propriétaire du 05/12, soir) — collection de la semaine :
 *  - plus de liens d'ancrage en tête de Collection ; ? d'aide à côté de « Collection de la semaine »
 *    (et de « Souvenirs du mois » si un événement est affiché), bulle fermée par ✕ / Échap / extérieur ;
 *  - ligne « 7 objets différents à découvrir · un seul exemplaire de chacun » ;
 *  - grande case « 🎁 Récompense secrète » AU-DESSUS des 7 cartes, hors compteur (7 cartes, légende
 *    inchangée), 0/7 verrouillée → fiche « règle seule », sans fragment / bonus / chiffre ;
 *  - 7/7 : « Collection complète » ; avec un trophée #100 simulé côté client, son vrai contenu s'affiche ;
 *  - fiche d'un objet trouvé : plus de « Quantité » ; 320/390/1280 px sans débordement ; 0 erreur JS.
 * Catalogue réel (aucune interception), compte invité neuf. Prérequis : serveur sur une COPIE de la
 * base de production (collection de la semaine publiée). Hors `npm test`.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 \
 *   OUT=/tmp/dossier node test/e2e/collection-weekly-reward-39.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];
const LEAK = /fragment|bonus|%|gemme|\d+\s*(pi[eè]ce|coin)/i;

(async () => {
  const cat = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  const cur = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
  const series = cat.series.find(s => s.seasonId === cur);
  assert.ok(series, 'une collection de la semaine pour la saison en cours');
  const SID = series.id;
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[320, 568], [390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, cat.version);
    await page.waitForFunction(sid => GameState.seasonStats && GameState.seasonStats.seasonId === sid, cur, { timeout: 20000 });
    const ids = await page.evaluate(sid => Collection.FINDS.filter(f => Collection.seriesOf(f)?.id === sid && f.active !== false).map(f => f.id), SID);
    assert.strictEqual(ids.length, 7, 'collection de 7 objets');
    await page.click('.nav-btn[data-view="collection"]');
    const sel = `.collection-series[data-series="${SID}"]`;
    await page.waitForSelector(`${sel} .weekly-reward`);

    const state = () => page.evaluate(s => {
      const sec = document.querySelector(s);
      const tile = sec.querySelector('.weekly-reward');
      const grid = sec.querySelector('.collection-series-grid');
      return {
        guide: !!document.getElementById('collection-guide') || document.querySelectorAll('.cg-item').length,
        weekHelp: !!document.querySelector('.collection-week-head .help-tip-btn[data-help="weekly"]'),
        monthHelp: !!document.querySelector('#events-panel .help-tip-btn[data-help="monthly"]'),
        eventsVisible: !document.getElementById('events-panel').hidden,
        unique: sec.querySelector('.collection-week-unique')?.innerText,
        tileBeforeGrid: !!(tile.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING),
        cls: tile.className, text: tile.innerText.replace(/\s+/g, ' ').trim(), aria: tile.getAttribute('aria-label'),
        count: tile.querySelector('.weekly-reward-count').innerText, tileW: tile.getBoundingClientRect().width,
        cardW: grid.querySelector('.find-card').getBoundingClientRect().width,
        cards: grid.querySelectorAll('.find-card').length,
        chips: [...sec.querySelectorAll('.rar-chip')].map(c => c.innerText.replace(/\s+/g, ' ').trim()),
        title: sec.querySelector('.collection-series-title').innerText,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    }, sel);
    const sheet = () => page.evaluate(() => ({ title: document.getElementById('find-modal-title').innerText,
      found: document.getElementById('find-modal-found').innerText, story: document.getElementById('find-modal-story').innerText,
      extra: document.getElementById('find-modal-extra').innerText, art: document.getElementById('find-modal-art').innerText }));

    // 0/7 : verrouillée, au-dessus des cartes, hors compteur
    let st = await state();
    assert.ok(!st.guide, `${w} : plus de liens d'ancrage en tête`);
    assert.ok(st.weekHelp, `${w} : ? à côté de « Collection de la semaine »`);
    if (st.eventsVisible) assert.ok(st.monthHelp, `${w} : ? à côté de « Souvenirs du mois »`);
    assert.strictEqual(st.unique, '7 objets différents à découvrir · un seul exemplaire de chacun');
    assert.ok(st.tileBeforeGrid, `${w} : case au-dessus des cartes`);
    assert.ok(st.cls.includes('locked') && !st.cls.includes('done'), st.cls);
    assert.strictEqual(st.count, '0/7');
    assert.strictEqual(st.cards, 7, `${w} : toujours 7 cartes (la case n'est pas un objet)`);
    assert.match(st.title, /· 0\/7/);
    assert.ok(st.tileW > st.cardW * 1.5, `${w} : case plus grande que les cartes (${st.tileW} vs ${st.cardW})`);
    assert.match(st.text, /Récompense secrète/);
    assert.match(st.text, /Complète les 7 objets pour la débloquer/);
    assert.doesNotMatch(st.text, LEAK);
    assert.ok(!st.overflow, `${w} : débordement`);
    await page.locator(`${sel} .weekly-reward`).screenshot({ path: `${OUT}/reward-${w}-0.png` });
    await page.click(`${sel} .weekly-reward`);
    let sh = await sheet();
    assert.strictEqual(sh.title, '🎁 Récompense secrète');
    assert.match(sh.story, /Trouve les 7 objets différents de cette semaine/);
    assert.match(sh.found, /0\/7 objets trouvés/);
    assert.doesNotMatch(`${sh.story} ${sh.extra} ${sh.found}`.replace(/\d+\/\d+/g, ''), LEAK);
    assert.doesNotMatch(`${sh.story} ${sh.extra}`.replace(/\d+\/\d+|\b7\b/g, ''), /\d/, 'aucun montant');
    await page.screenshot({ path: `${OUT}/reward-sheet-${w}-0.png` });
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#find-modal').isHidden());

    // ? d'aide : bulle, fermeture Échap, puis toucher à l'extérieur
    await page.click('.collection-week-head .help-tip-btn');
    await page.waitForSelector('#help-tip:not([hidden])');
    const tip = await page.evaluate(() => document.getElementById('help-tip').innerText);
    assert.match(tip, /Collection de la semaine/);
    assert.match(tip, /aucun double/);
    await page.screenshot({ path: `${OUT}/help-weekly-${w}.png` });
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#help-tip').isHidden(), 'Échap ferme la bulle');
    await page.click('.collection-week-head .help-tip-btn');
    await page.click(`${sel} .collection-week-unique`);   // toucher neutre à côté de la bulle
    assert.ok(await page.locator('#help-tip').isHidden(), 'toucher extérieur ferme la bulle');
    if (st.monthHelp) {
      await page.click('#events-panel .help-tip-btn[data-help="monthly"]');
      const mt = await page.evaluate(() => document.getElementById('help-tip').innerText);
      assert.match(mt, /Souvenirs du mois/);
      assert.match(mt, /×1, ×2, ×3…/);                                   // texte précisé par #56 (05/12)
      assert.match(mt, /ne disparaît pas à la fin de l'événement/);
      await page.screenshot({ path: `${OUT}/help-monthly-${w}.png` });
      await page.click('#help-tip .help-tip-close');
      assert.ok(await page.locator('#help-tip').isHidden(), '✕ ferme la bulle');
      // Fiche Aide (« En savoir plus ») : précisions + plafond RÉEL (MicroBonus.SOUVENIR_CAPS), ou rien s'il est levé
      await page.click('#events-panel .help-tip-btn[data-help="monthly"]');
      await page.click('#help-tip .help-tip-more');
      await page.waitForSelector('#help-topic-monthly[open]');
      const body = await page.evaluate(() => document.querySelector('#help-topic-monthly').innerText);
      assert.match(body, /trois exemplaires d'un même souvenir/);
      assert.match(body, /pas encore ouverts/);
      const capped = await page.evaluate(() => Object.values(MicroBonus.SOUVENIR_CAPS).every(v => Number.isFinite(v) && v > 0));
      if (capped) assert.match(body, /Pour l'instant, le total de ces bonus est plafonné : \+0,02 dégât par coup/);
      else assert.doesNotMatch(body, /plafonné/);
      await page.screenshot({ path: `${OUT}/help-monthly-sheet-${w}.png` });
      await page.keyboard.press('Escape');
    }

    // 7/7 (simulé côté client uniquement) : complète, toujours aucun détail inventé
    await page.evaluate(list => { for (const id of list) Collection.add(id); renderCollection(); }, ids);
    st = await state();
    assert.ok(st.cls.includes('done'), st.cls);
    assert.strictEqual(st.count, '7/7');
    assert.strictEqual(st.cards, 7);
    assert.match(st.title, /· 7\/7/);
    assert.match(st.text, /Collection complète/);
    assert.doesNotMatch(st.text, LEAK);
    await page.click(`${sel} .weekly-reward`);
    sh = await sheet();
    assert.match(sh.story, /tu as trouvé tous les objets/);
    assert.doesNotMatch(`${sh.story} ${sh.extra}`, LEAK);
    await page.keyboard.press('Escape');
    // Fiche d'un objet trouvé : un seul exemplaire, plus de « Quantité »
    await page.locator(`${sel} .find-card.found`).first().click();
    sh = await sheet();
    assert.doesNotMatch(sh.found, /Quantité/);
    await page.keyboard.press('Escape');
    await page.locator(`${sel} .weekly-reward`).screenshot({ path: `${OUT}/reward-${w}-7.png` });

    // Trophée #100 (contrat GameState.weeklyTrophies) : le vrai contenu s'affiche une fois attribué
    await page.evaluate(sid => { GameState.weeklyTrophies = { [sid]: { icon: '🏆', names: { fr: 'Trophée essai' }, descs: { fr: 'Description essai' }, effect: 'Effet essai', at: '2026-12-06T10:00:00Z' } }; renderCollection(); }, SID);
    st = await state();
    assert.ok(st.cls.includes('unlocked'));
    assert.match(st.text, /Trophée essai/);
    await page.click(`${sel} .weekly-reward`);
    sh = await sheet();
    assert.strictEqual(sh.title, 'Trophée essai');
    assert.match(sh.extra, /Effet essai/);
    assert.match(sh.found, /Trouvé le/);
    await page.keyboard.press('Escape');
    assert.ok(!(await state()).overflow, `${w} : débordement à 7/7`);
    await ctx.close();
  }
  // EN : textes traduits sur la case
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`en: ${e.message}`));
  await page.addInitScript(() => localStorage.setItem('dig_lang', 'en'));
  await page.goto(BASE);
  await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, cat.version);
  await page.waitForFunction(sid => GameState.seasonStats && GameState.seasonStats.seasonId === sid, cur, { timeout: 20000 });
  await page.click('.nav-btn[data-view="collection"]');
  await page.waitForSelector('.weekly-reward');
  const en = await page.evaluate(() => [document.querySelector('.weekly-reward').innerText, document.querySelector('.collection-week-unique').innerText]);
  assert.match(en[0], /Secret reward/);
  assert.strictEqual(en[1], '7 different items to discover · only one copy of each');
  await ctx.close();
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('OK essai case secrète + aide : 0/7 verrouillée sans révélation, 7/7 complète, trophée simulé affiché, ? semaine/mois, 320/390/1280 + EN, 0 erreur JS');
})().catch(e => { console.error(e); process.exit(1); });
