/**
 * Essai navigateur #39-N (décision du propriétaire du 10/11, signalement bêta du 04/12) : la Collection
 * des origines quitte la partie principale de l'onglet Collection.
 *  - en haut : repères « Collection de la semaine » et « Souvenirs du mois » ;
 *  - sans collection de saison : « Pas de collection cette semaine » ; aucune carte Origines visible ;
 *  - joueur sans objet Origines : aucune archive ; avec un objet : archives repliées, objet conservé ;
 *  - une série de la saison en cours apparaît sous « Collection de la semaine » ;
 *  - un objet Origines trouvé en minant déplie les archives (fiche toujours lisible) ;
 *  - aucun débordement horizontal, 0 erreur JS (320, 390, 430, 1280 px).
 * Catalogue et `/api/events` simulés (aucune donnée réelle). Hors `npm test` (navigateur requis).
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   OUT=/tmp/dossier node test/e2e/collection-origins-archive-39n.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];
const tx = s => ({ fr: s, en: s, nl: s, es: s });

(async () => {
  const season = await (await fetch(`${BASE}/api/seasons/current`)).json();
  const sid = season.season.id;
  const base = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  const originIds = base.items.filter(i => i.seriesId === 'origines').map(i => i.id);
  assert.ok(originIds.length >= 2, 'catalogue de test avec les origines');
  const withWeek = {
    ...base, version: base.version + 100,
    series: [...base.series, { id: 'semaine_test', names: tx('Trésors de la semaine'), seasonId: sid, icon: '🕯️', active: true }],
    seasons: { ...(base.seasons || {}), [sid]: { name: 'Saison test' } },
    items: [...base.items, ...[1, 2, 3].map(n => ({ id: `wk_${n}`, seriesId: 'semaine_test', names: tx(`Objet ${n}`), stories: tx('Histoire'),
      icon: '🕯️', rarity: 'commun', active: true, dropEnabled: false, drop: { from: [], minDepth: 0, chance: 0 } }))],
  };
  const EMPTY_EVENTS = { active: [], upcoming: [], souvenirs: [] };
  const EVENTS = { active: [{ id: 'dec', icon: '🎄', names: tx('Noël sous la mine'), taglines: tx(''), test: false,
    startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-31T22:59:59Z', items: [{ id: 'ev1', found: false, rarity: 'commun' }] }], upcoming: [], souvenirs: [] };

  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [1280, 900]]) {
    for (const scenario of ['origins_only', 'week']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(`${w}/${scenario}: ${e.message}`));
      await page.route('**/api/events', r => r.fulfill({ json: scenario === 'week' ? EVENTS : EMPTY_EVENTS }));
      if (scenario === 'week') await page.route('**/api/collections/catalog', r => r.fulfill({ json: withWeek }));
      await page.goto(BASE);
      const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
      if (await pick.isVisible().catch(() => false)) await pick.click();
      await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, scenario === 'week' ? withWeek.version : base.version);
      await page.evaluate(s => { GameState.seasonStats.seasonId = s; }, sid);
      await page.click('.nav-btn[data-view="collection"]');
      await page.waitForSelector('#collection-guide .cg-item');
      await page.waitForTimeout(400);

      const state = () => page.evaluate(() => {
        const d = document.querySelector('#collection-archives details');
        return {
          guide: [...document.querySelectorAll('#collection-guide .cg-item')].map(x => x.innerText.replace(/\s+/g, ' ').trim()),
          monthDisabled: document.getElementById('cg-souvenirs').disabled,
          weekTitle: document.getElementById('collection-week')?.textContent,
          weekNone: !!document.querySelector('#collection-grid .collection-week-none'),
          mainSeries: [...document.querySelectorAll('#collection-grid .collection-series')].map(s => s.dataset.series),
          originsVisible: [...document.querySelectorAll('.collection-series[data-series="origines"]')].filter(s => s.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })).length,
          archives: d ? { open: d.open, summary: d.querySelector('summary').textContent, series: [...d.querySelectorAll('.collection-series')].map(s => s.dataset.series) } : null,
          order: ['collection-guide', 'collection-grid', 'events-panel', 'collection-archives'].map(id => document.getElementById(id)).every((el, i, a) => !i || (a[i - 1].compareDocumentPosition(el) & 4)),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });

      let s = await state();
      console.log(w, scenario, 'initial', JSON.stringify(s));
      assert.ok(s.order, 'ordre : repères, semaine, souvenirs, archives');
      assert.strictEqual(s.guide.length, 2);
      assert.match(s.guide[0], /Collection de la semaine/);
      assert.match(s.guide[1], /Souvenirs du mois/);
      assert.strictEqual(s.weekTitle, '📅 Collection de la semaine');
      assert.strictEqual(s.originsVisible, 0, 'origines absentes de la partie principale');
      assert.ok(!s.mainSeries.includes('origines'));
      assert.strictEqual(s.archives, null, 'aucune archive sans objet possédé');
      if (scenario === 'origins_only') {
        assert.ok(s.weekNone, 'message « pas de collection cette semaine »');
        assert.match(s.guide[0], /Pas de collection cette semaine/);
        assert.strictEqual(s.monthDisabled, true, 'pas d\'événement : repère inactif');
        assert.match(s.guide[1], /Aucun événement/);
      } else {
        assert.ok(!s.weekNone);
        assert.deepStrictEqual(s.mainSeries, ['semaine_test']);
        assert.match(s.guide[0], /Trésors de la semaine · 0\/3/);
        assert.strictEqual(s.monthDisabled, false);
        // Le repère « Souvenirs du mois » amène au panneau Événements
        await page.click('#cg-souvenirs');
        await page.waitForTimeout(700);
        const top = await page.evaluate(() => document.getElementById('events-panel').getBoundingClientRect().top);
        assert.ok(top >= -2 && top < 200, `panneau événements atteint (${top})`);
      }
      assert.ok(s.overflow <= 0, 'pas de défilement horizontal');
      await page.screenshot({ path: `${OUT}/39n-${w}-${scenario}-empty.png`, fullPage: true });

      // Joueur qui possède un objet Origines : archives repliées, objet conservé
      await page.evaluate(id => { GameState.collection.push(id); renderCollection(); }, originIds[0]);
      s = await state();
      console.log(w, scenario, 'owned', JSON.stringify(s.archives));
      assert.ok(s.archives && !s.archives.open, 'archives présentes et repliées');
      assert.deepStrictEqual(s.archives.series, ['origines']);
      assert.match(s.archives.summary, /Archives — anciennes collections · 1 objet/);
      assert.strictEqual(s.originsVisible, 0, 'repliées : rien d\'encombrant');
      await page.click('#collection-archives summary');
      const card = page.locator(`#collection-archives .find-card[data-item="${originIds[0]}"]`);
      assert.ok(await card.isVisible(), 'objet Origines possédé visible dans les archives');
      await card.click();
      await page.waitForSelector('#find-modal:not([hidden])');
      assert.match(await page.textContent('#find-modal-series'), /Collection des origines/);
      await page.click('#btn-find-modal-close');
      await page.screenshot({ path: `${OUT}/39n-${w}-${scenario}-archives.png`, fullPage: true });

      // Repli ; un nouvel objet Origines trouvé en minant déplie les archives
      await page.click('#collection-archives summary');
      await page.evaluate(id => { Collection.add(id); handleFindDrop(Collection.getById(id)); }, originIds[1]);
      s = await state();
      assert.ok(s.archives.open, 'nouvel objet Origines : archives dépliées');
      assert.match(s.archives.summary, /2 objet/);
      assert.ok(s.overflow <= 0);
      await ctx.close();
    }
  }
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('OK #39-N');
})().catch(e => { console.error(e); process.exit(1); });
