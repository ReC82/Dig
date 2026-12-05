/**
 * Essai navigateur #39 (05/12) — collection de la semaine S49 « Chemin de Saint-Nicolas » publiée pour
 * la durée restante de la saison 49 EN COURS (décision du propriétaire du 05/12).
 *  - catalogue réel du serveur (aucune interception) : série rattachée à la saison active ;
 *  - compte neuf : 7 cartes « À découvrir » dès 0/7 avec jour de référence, 320/390/1280 px, sans débordement ;
 *  - les 5 objets tirés par le jeu sont tirables tout de suite sur des blocs valides (Collection.canDrop),
 *    1/7 après une trouvaille : fiche avec contexte sourcé ; 0 erreur JS.
 * Prérequis : serveur sur une COPIE de la base de production où la décision S49 est appliquée. Hors `npm test`.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 \
 *   OUT=/tmp/dossier node test/e2e/collection-week-s49-39.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const SID = 'chemin_saint_nicolas';
const errors = [];

(async () => {
  const cat = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  const cur = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
  assert.strictEqual(cat.series.find(s => s.id === SID)?.seasonId, cur, 'série S49 rattachée à la saison en cours');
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
    const drops = await page.evaluate(sid => {
      const mine = Collection.FINDS.filter(f => Collection.seriesOf(f)?.id === sid);
      return { all: mine.length, droppable: mine.filter(f => Collection.canDrop(f)).map(f => f.id),
        // bloc de pierre valide à 25 m : objets éligibles (même filtre que Collection.tryDrop)
        onStone25: mine.filter(f => Collection.canDrop(f) && 25 >= f.minDepth && f.dropFrom.includes('pierre')).map(f => f.id) };
    }, SID);
    assert.strictEqual(drops.droppable.length, 5, `${w} : 5 objets tirés par le jeu (rare/légendaire par le serveur) ${JSON.stringify(drops)}`);
    assert.ok(drops.onStone25.length >= 4, `${w} : objets tirables sur pierre à 25 m`);
    for (const owned of [0, 1]) {
      if (owned) await page.evaluate(() => { const f = Collection.FINDS.find(x => x.id === 'lampe_sainte_barbe'); GameState.collection.push(f.id); });
      await page.click('.nav-btn[data-view="collection"]');
      await page.waitForSelector(`.collection-series[data-series="${SID}"]`);
      if (owned) { await page.evaluate(() => renderCollection && renderCollection()).catch(() => {}); }
      const st = await page.evaluate(sid => {
        const sec = document.querySelector(`.collection-series[data-series="${sid}"]`);
        return { title: sec.querySelector('.collection-series-title').innerText,
          cards: [...sec.querySelectorAll('.find-card')].map(c => ({ found: c.classList.contains('found'), name: c.querySelector('.find-name').innerText, day: c.querySelector('.find-day')?.innerText ?? '' })),
          week: document.querySelector('.collection-week-now, #collection-week')?.innerText ?? '',
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
      }, SID);
      assert.strictEqual(st.cards.length, 7, `${w}/${owned} : 7 cartes`);
      assert.match(st.title, new RegExp(`${owned}/7`), `${w}/${owned} : titre ${st.title}`);
      assert.strictEqual(st.cards.filter(c => !c.found && c.name === 'À découvrir').length, 7 - owned);
      assert.ok(st.cards.every(c => c.day), 'jour de référence sur chaque carte');
      assert.deepStrictEqual(st.cards.map(c => c.day.split(' ')[0]), ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'], 'cartes dans l\'ordre des jours');
      assert.ok(!st.overflow, `${w}/${owned} : débordement horizontal`);
      if (owned) {
        await page.locator(`.collection-series[data-series="${SID}"] .find-card.found`).first().click();
        const f = await page.evaluate(() => ({ lore: document.getElementById('find-modal-lore').innerText, href: document.querySelector('#find-modal-lore a')?.href ?? '' }));
        assert.match(f.lore, /Sainte-Barbe|mineurs/);
        assert.match(f.href, /^https:\/\//);
        await page.click('#btn-find-modal-close');
      }
      await page.locator(`.collection-series[data-series="${SID}"]`).screenshot({ path: `${OUT}/s49-${w}-${owned}.png` });
      if (!owned) await page.click('.nav-btn[data-view="mine"]').catch(() => {});
    }
    await ctx.close();
  }
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('OK essai S49 : 7 cartes 0/7 et 1/7 en 320/390/1280 (lundi → dimanche), 5 objets tirables côté jeu, 0 erreur JS');
})().catch(e => { console.error(e); process.exit(1); });
